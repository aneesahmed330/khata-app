import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  TextInput,
  ActivityIndicator,
  ScrollView,
  PermissionsAndroid,
} from 'react-native';
import { AppText as Text } from '../components/ui/AppText';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColorScheme } from 'nativewind';
import { Mic, MicOff } from 'lucide-react-native';
import AudioRecord from 'react-native-audio-record';
import * as RNFS from 'react-native-fs';
import { apiFetch, ApiError } from '../lib/api';
import {
  CategoryPicker,
  type CategoryOption,
} from '../components/CategoryPicker';
import {
  ReceiptView,
  type ActionReceipt,
  type NeedsConfirmation,
} from '../components/ReceiptView';
import { Card } from '../components/ui/Card';
import { iconMuted, placeholder as placeholderColor } from '../lib/colors';
import { useAccent } from '../lib/accent';

// RN port of expense-tracker/components/AddForm.tsx's state machine —
// input -> thinking -> preview -> receipt/error, plus the voice path
// (lib/recorder.ts's useRecorder + RecordingPanel) ported to
// react-native-audio-record/react-native-fs. No live waveform — that library
// has no metering API — so the recording panel shows an elapsed-seconds
// timer instead, same graceful degradation the web app falls back to when
// AudioContext isn't available.

// ── Wire types — plain interfaces mirroring lib/schemas.ts's Zod shapes.
// Not imported from there: that file pulls in zod + server-only siblings. ──
type Intent =
  | 'add_expense'
  | 'add_income'
  | 'lend_money'
  | 'borrow_money'
  | 'record_repayment'
  | 'transfer'
  | 'declare_account'
  | 'query_data'
  | 'need_clarification'
  | 'multi';

type SubActionIntent =
  | 'add_expense'
  | 'add_income'
  | 'lend_money'
  | 'borrow_money'
  | 'transfer'
  | 'declare_account';

type LoanAction = 'new' | 'append' | 'repayment';

interface NewCategory {
  name: string;
  type: 'expense' | 'income';
  parent_id?: string;
  parent_name?: string;
  reason?: string;
}

interface DeclaredAccount {
  name: string;
  type: 'bank' | 'cash' | 'wallet';
  balance: number;
}

interface SubAction {
  intent: SubActionIntent;
  amount?: number;
  item?: string;
  date?: string;
  note?: string;
  category_id?: string;
  account_id?: string;
  to_account_id?: string;
  person_id?: string;
  person_name?: string;
  new_category?: NewCategory;
  declared_account?: DeclaredAccount;
  loan_action?: LoanAction;
}

interface ParsedIntent {
  intent: Intent;
  amount?: number;
  item?: string;
  date?: string;
  note?: string;
  direction?: 'given' | 'taken';
  category_id?: string;
  account_id?: string;
  to_account_id?: string;
  person_id?: string;
  person_name?: string;
  new_category?: NewCategory;
  new_person?: { name: string };
  new_tags?: string[];
  declared_account?: DeclaredAccount;
  loan_action?: LoanAction;
  missing?: string[];
  confidence: number;
  clarification_question?: string;
  transcript?: string;
  actions?: SubAction[];
}

interface Account {
  id: string;
  name: string;
}

interface NlContext {
  accounts: Account[];
  categories: CategoryOption[];
}

type ParseSource = 'dict' | 'llm' | 'llm_audio';

type Step =
  | { kind: 'input' }
  | { kind: 'thinking'; rawText: string; fromAudio?: boolean }
  | {
      kind: 'preview';
      rawText: string;
      source: ParseSource;
      parsed: ParsedIntent;
      pending?: NeedsConfirmation;
    }
  | { kind: 'receipt'; receipt: ActionReceipt }
  | { kind: 'error'; message: string };

type PreviewStep = Extract<Step, { kind: 'preview' }>;

const EXAMPLES = [
  'Petrol 200 today',
  'Paid 350 for lunch',
  'Lent Bilal 5000',
  'Salary received 300000',
];

// Hard stop so a forgotten recording can't grow unbounded (and can't burn
// the day's Gemini quota in one request) — same cap as the web's MAX_MS.
const MAX_RECORD_SECONDS = 20;

// react-native-audio-record records raw WAV by default — mimeType posted to
// the server must match this exactly (see ALLOWED_MIME in parse-audio/route.ts).
const RECORD_OPTIONS = {
  sampleRate: 16000,
  channels: 1,
  bitsPerSample: 16,
  audioSource: 6, // VOICE_RECOGNITION
  wavFile: 'khata_recording.wav',
};
const AUDIO_MIME_TYPE = 'audio/wav';

// Ported from lib/format.ts (web app) — same copy as HomeScreen.tsx's local one.
function groupIndian(digits: string): string {
  if (digits.length <= 3) return digits;
  const last3 = digits.slice(-3);
  let rest = digits.slice(0, -3);
  const groups: string[] = [];
  while (rest.length > 2) {
    groups.unshift(rest.slice(-2));
    rest = rest.slice(0, -2);
  }
  if (rest.length > 0) groups.unshift(rest);
  return `${groups.join(',')},${last3}`;
}

function formatPKR(amount: number): string {
  const negative = amount < 0;
  const [wholePart, decimalPart] = Math.abs(amount).toFixed(2).split('.');
  const grouped = groupIndian(wholePart!);
  const result = `${grouped}.${decimalPart}`;
  return negative ? `-${result}` : result;
}

function relativeDateLabel(date: Date, now = new Date()): string {
  const startOfDay = (d: Date) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round(
    (startOfDay(now).getTime() - startOfDay(date).getTime()) / 86_400_000,
  );
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

// A "multi" action carries the same fields as ParsedIntent (SubAction is its
// fields minus the multi-only/parse-only ones) — this just satisfies the type
// checker so summaryLine/metaLine can render either without a second copy.
function subActionToDisplay(action: SubAction): ParsedIntent {
  return { ...action, confidence: 1 };
}

function summaryLine(parsed: ParsedIntent): string {
  const amount = parsed.amount ? formatPKR(parsed.amount) : '?';
  switch (parsed.intent) {
    case 'add_expense':
      return `${parsed.item ?? 'Expense'} — ${amount}`;
    case 'add_income':
      return `Income — ${amount}`;
    case 'lend_money':
      return `Lent to ${parsed.person_name ?? 'someone'} — ${amount}`;
    case 'borrow_money':
      return `Borrowed from ${parsed.person_name ?? 'someone'} — ${amount}`;
    case 'transfer':
      return `Transfer — ${amount}`;
    case 'declare_account':
      return `${parsed.declared_account?.name ?? 'Account'} — ${formatPKR(
        parsed.declared_account?.balance ?? 0,
      )}`;
    case 'need_clarification':
      return parsed.clarification_question ?? 'Clarification needed';
    default:
      return 'Entry';
  }
}

function metaLine(parsed: ParsedIntent, accounts: Account[]): string {
  const account = parsed.account_id
    ? accounts.find(a => a.id === parsed.account_id)?.name
    : undefined;
  const date = parsed.date
    ? relativeDateLabel(new Date(`${parsed.date}T00:00:00`))
    : undefined;
  return [parsed.new_category?.name, account, date, parsed.new_tags?.join(' ')]
    .filter(Boolean)
    .join(' · ');
}

interface UseRecorderResult {
  recording: boolean;
  /** Seconds elapsed, for the live timer. */
  elapsed: number;
  /** Hard cap in seconds, so the UI can show how much room is left. */
  maxSeconds: number;
  error: string | null;
  start: () => Promise<void>;
  stop: () => Promise<void>;
  cancel: () => void;
}

// RN port of expense-tracker/lib/recorder.ts's useRecorder — same state
// machine (idle -> recording -> stop/cancel), swapping MediaRecorder +
// getUserMedia for react-native-audio-record + PermissionsAndroid. No
// analyser/level metering: react-native-audio-record has no metering API,
// so the UI degrades to an elapsed-seconds timer (see RecordingPanel below).
function useRecorder(onComplete: (base64: string) => void): UseRecorderResult {
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const cancelledRef = useRef(false);
  const recordingRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const capRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    recordingRef.current = recording;
  }, [recording]);

  const clearTimers = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (capRef.current) clearTimeout(capRef.current);
    timerRef.current = null;
    capRef.current = null;
  }, []);

  const stop = useCallback(async () => {
    clearTimers();
    setRecording(false);
    setElapsed(0);

    let path: string | null = null;
    try {
      path = await AudioRecord.stop();
    } catch {
      path = null;
    }
    if (cancelledRef.current) return;
    if (!path) {
      setError('Kuch record nahi hua. Dobara try karo.');
      return;
    }

    try {
      const base64 = await RNFS.readFile(path, 'base64');
      // A near-empty WAV (just the header) means nothing was actually said.
      if (base64.length < 1000) {
        setError('Kuch sunai nahi diya. Dobara bolo.');
        return;
      }
      onCompleteRef.current(base64);
    } catch {
      setError('Recording process nahi hui. Dobara try karo.');
    }
  }, [clearTimers]);

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    stop();
  }, [stop]);

  const start = useCallback(async () => {
    setError(null);
    cancelledRef.current = false;

    let granted: string;
    try {
      granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      );
    } catch {
      setError('Mic ki permission nahi mili. Settings mein allow karo.');
      return;
    }
    if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
      setError('Mic ki permission nahi mili. Settings mein allow karo.');
      return;
    }

    try {
      AudioRecord.init(RECORD_OPTIONS);
      AudioRecord.start();
    } catch {
      setError('Recording start nahi hui. Dobara try karo.');
      return;
    }

    setRecording(true);
    setElapsed(0);
    timerRef.current = setInterval(() => setElapsed(s => s + 1), 1000);
    capRef.current = setTimeout(() => {
      stop();
    }, MAX_RECORD_SECONDS * 1000);
  }, [stop]);

  // Never leave the mic open if the screen unmounts mid-recording.
  useEffect(() => {
    return () => {
      clearTimers();
      if (recordingRef.current) {
        cancelledRef.current = true;
        AudioRecord.stop().catch(() => {});
      }
    };
  }, [clearTimers]);

  return {
    recording,
    elapsed,
    maxSeconds: MAX_RECORD_SECONDS,
    error,
    start,
    stop,
    cancel,
  };
}

export function AddScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';
  const { color } = useAccent();
  const [text, setText] = useState('');
  const [step, setStep] = useState<Step>({ kind: 'input' });
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [contextError, setContextError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const data = await apiFetch<NlContext>('/api/nl/context');
        setAccounts(data.accounts);
        setCategories(data.categories);
      } catch (err) {
        setContextError(
          err instanceof ApiError
            ? err.message
            : "Couldn't load accounts/categories.",
        );
      }
    })();
  }, []);

  const submitText = useCallback(async (raw: string) => {
    const rawText = raw.trim();
    if (!rawText) return;
    setStep({ kind: 'thinking', rawText });
    try {
      const data = await apiFetch<{
        source: ParseSource;
        parsed: ParsedIntent;
      }>('/api/nl/parse', {
        method: 'POST',
        body: JSON.stringify({ text: rawText }),
      });
      setStep({
        kind: 'preview',
        rawText,
        source: data.source,
        parsed: data.parsed,
      });
    } catch (err) {
      setStep({
        kind: 'error',
        message:
          err instanceof ApiError
            ? err.message
            : "Couldn't reach the server. Try again.",
      });
    }
  }, []);

  // Audio goes to the same Gemini-backed endpoint, which transcribes and
  // parses in one call — the client never attempts transcription itself.
  const submitAudio = useCallback(async (base64: string) => {
    setStep({ kind: 'thinking', rawText: '', fromAudio: true });
    try {
      const data = await apiFetch<{
        source: ParseSource;
        parsed: ParsedIntent;
        transcript?: string;
      }>('/api/nl/parse-audio', {
        method: 'POST',
        body: JSON.stringify({ audio: base64, mimeType: AUDIO_MIME_TYPE }),
      });
      const heard = data.source === 'llm_audio' ? data.transcript ?? '' : '';
      setText(heard);
      setStep({
        kind: 'preview',
        rawText: heard,
        source: data.source,
        parsed: data.parsed,
      });
    } catch (err) {
      setStep({
        kind: 'error',
        message:
          err instanceof ApiError
            ? err.message
            : "Couldn't send the recording. Try again.",
      });
    }
  }, []);

  const recorder = useRecorder(submitAudio);

  const commit = useCallback(
    async (current: PreviewStep, overrides: Record<string, unknown> = {}) => {
      try {
        const data = await apiFetch<ActionReceipt | NeedsConfirmation>(
          '/api/nl/commit',
          {
            method: 'POST',
            body: JSON.stringify({
              parsed: current.parsed,
              rawText: current.rawText,
              inputMode: current.source === 'llm_audio' ? 'voice' : 'text',
              source: current.source,
              ...overrides,
            }),
          },
        );
        if ('needsConfirmation' in data) {
          setStep({ ...current, pending: data });
          return;
        }
        setStep({ kind: 'receipt', receipt: data });
        setText('');
      } catch (err) {
        setStep({
          kind: 'error',
          message:
            err instanceof ApiError ? err.message : 'Save failed. Try again.',
        });
      }
    },
    [],
  );

  const undo = useCallback(async (receipt: ActionReceipt) => {
    try {
      await apiFetch('/api/nl/undo', {
        method: 'POST',
        body: JSON.stringify({ undoToken: receipt.undoToken }),
      });
    } catch {
      // Best-effort — the receipt screen is leaving either way.
    }
    setStep({ kind: 'input' });
    setText('');
  }, []);

  const reset = useCallback(() => setStep({ kind: 'input' }), []);

  const editRaw = useCallback((raw: string) => {
    setText(raw);
    setStep({ kind: 'input' });
  }, []);

  const isBusy = step.kind === 'thinking';
  const showComposer = step.kind === 'input' || step.kind === 'thinking';

  return (
    <ScrollView
      className="flex-1 bg-white dark:bg-zinc-950"
      contentContainerStyle={{
        paddingTop: insets.top + 16,
        paddingHorizontal: 24,
        paddingBottom: 40,
      }}
      keyboardShouldPersistTaps="handled"
    >
      <Text className="mb-4 text-2xl font-bold text-neutral-900 dark:text-neutral-50">
        Add
      </Text>

      {recorder.recording ? (
        <RecordingPanel
          elapsed={recorder.elapsed}
          maxSeconds={recorder.maxSeconds}
          onStop={recorder.stop}
          onCancel={recorder.cancel}
        />
      ) : showComposer ? (
        <>
          <View className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3.5 dark:border-zinc-800 dark:bg-zinc-900">
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Speak or type…"
              placeholderTextColor={placeholderColor(isDark)}
              multiline
              numberOfLines={3}
              editable={!isBusy}
              textAlignVertical="top"
              className="min-h-[72px] text-base text-neutral-900 dark:text-neutral-50"
            />
          </View>

          <View className="mt-3 flex-row gap-2">
            <AnimatedPressable
              onPress={() => submitText(text)}
              disabled={!text.trim() || isBusy}
              className="flex-1 flex-row items-center justify-center gap-2 rounded-xl py-3.5 active:opacity-80 disabled:opacity-40"
              style={{ backgroundColor: color }}
            >
              {isBusy ? (
                <>
                  <ActivityIndicator color="#fff" size="small" />
                  <Text className="text-[17px] font-medium text-white">
                    {step.kind === 'thinking' && step.fromAudio
                      ? 'Listening…'
                      : 'Thinking…'}
                  </Text>
                </>
              ) : (
                <Text className="text-[17px] font-medium text-white">Next</Text>
              )}
            </AnimatedPressable>

            <AnimatedPressable
              onPress={() => recorder.start()}
              disabled={isBusy}
              accessibilityLabel="Speak"
              className="h-[52px] w-[52px] items-center justify-center rounded-xl border border-neutral-200 bg-neutral-50 active:opacity-80 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <Mic size={19} color={iconMuted(isDark)} />
            </AnimatedPressable>
          </View>

          {recorder.error ? (
            <Text className="mt-2 text-xs text-red-600 dark:text-red-400">
              {recorder.error}
            </Text>
          ) : null}

          {step.kind === 'input' && !text ? (
            <View className="mt-5">
              <Text className="mb-2 text-xs text-neutral-400 dark:text-neutral-500">
                Try saying
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {EXAMPLES.map(example => (
                  <AnimatedPressable
                    key={example}
                    onPress={() => setText(example)}
                    className="rounded-full border border-neutral-200 bg-neutral-50 px-3 py-2 active:opacity-80 dark:border-zinc-800 dark:bg-zinc-900"
                  >
                    <Text className="text-[15px] text-neutral-600 dark:text-neutral-400">
                      {example}
                    </Text>
                  </AnimatedPressable>
                ))}
              </View>
            </View>
          ) : null}

          <AnimatedPressable
            onPress={() => navigation.navigate('ManualEntry')}
            className="mt-5 items-center py-2 active:opacity-80"
          >
            <Text className="text-xs text-neutral-400 underline dark:text-neutral-500">
              Fill in manually instead
            </Text>
          </AnimatedPressable>
        </>
      ) : null}

      {step.kind === 'preview' ? (
        <PreviewSection
          step={step}
          accounts={accounts}
          categories={categories}
          onCommit={commit}
          onReset={reset}
          onEdit={editRaw}
        />
      ) : null}

      {step.kind === 'receipt' ? (
        <ReceiptView
          receipt={step.receipt}
          onUndo={() => undo(step.receipt)}
          onDone={reset}
        />
      ) : null}

      {step.kind === 'error' ? (
        <Card className="px-4 py-3.5">
          <Text className="text-[17px] text-red-600 dark:text-red-400">
            {step.message}
          </Text>
          <AnimatedPressable
            onPress={() => navigation.navigate('ManualEntry')}
            className="mt-3 items-center rounded-xl py-3 active:opacity-80"
            style={{ backgroundColor: color }}
          >
            <Text className="text-[16px] font-medium text-white">
              Fill in manually
            </Text>
          </AnimatedPressable>
          <AnimatedPressable
            onPress={reset}
            className="mt-2 items-center py-2 active:opacity-80"
          >
            <Text className="text-xs text-neutral-400 dark:text-neutral-500">
              OK
            </Text>
          </AnimatedPressable>
        </Card>
      ) : null}

      {contextError ? (
        <Text className="mt-4 text-xs text-red-600 dark:text-red-400">
          {contextError}
        </Text>
      ) : null}
    </ScrollView>
  );
}

// RN port of expense-tracker/components/RecordingPanel.tsx — same elapsed
// timer + Done/Discard controls, minus the live waveform (no metering API in
// react-native-audio-record) and minus the used-time progress rule (the
// elapsed digits plus the "stops in Ns" copy below already carry that).
function RecordingPanel({
  elapsed,
  maxSeconds,
  onStop,
  onCancel,
}: {
  elapsed: number;
  maxSeconds: number;
  onStop: () => void;
  onCancel: () => void;
}) {
  const { color } = useAccent();
  const remaining = Math.max(maxSeconds - elapsed, 0);
  const nearCap = remaining <= 5;
  const minutes = Math.floor(elapsed / 60);
  const seconds = elapsed % 60;

  return (
    <Card className="px-4 py-4">
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
          <View className="h-1.5 w-1.5 rounded-full bg-red-500" />
          <Text className="text-xs text-neutral-500 dark:text-neutral-400">
            Recording
          </Text>
        </View>
        <Text
          className={`text-[15px] font-medium ${
            nearCap
              ? 'text-red-600 dark:text-red-400'
              : 'text-neutral-500 dark:text-neutral-400'
          }`}
        >
          {minutes}:{String(seconds).padStart(2, '0')}
        </Text>
      </View>

      <Text className="mt-3 text-center text-xs text-neutral-400 dark:text-neutral-500">
        {nearCap
          ? `Stops in ${remaining}s`
          : 'Speak naturally — Roman Urdu, Urdu or English'}
      </Text>

      <AnimatedPressable
        onPress={onStop}
        className="mt-4 flex-row items-center justify-center gap-2 rounded-xl py-3.5 active:opacity-80"
        style={{ backgroundColor: color }}
      >
        <MicOff size={16} color="#fff" />
        <Text className="text-[17px] font-medium text-white">Done</Text>
      </AnimatedPressable>
      <AnimatedPressable
        onPress={onCancel}
        className="mt-2 items-center py-2 active:opacity-80"
      >
        <Text className="text-xs text-neutral-400 underline dark:text-neutral-500">
          Discard
        </Text>
      </AnimatedPressable>
    </Card>
  );
}

function Chip({
  label,
  onPress,
  primary,
}: {
  label: string;
  onPress: () => void;
  primary?: boolean;
}) {
  const { color } = useAccent();
  return (
    <AnimatedPressable
      onPress={onPress}
      className={`rounded-full border px-3 py-2 active:opacity-80 ${
        primary
          ? ''
          : 'border-neutral-200 bg-neutral-50 dark:border-zinc-800 dark:bg-zinc-900'
      }`}
      style={
        primary ? { backgroundColor: color, borderColor: color } : undefined
      }
    >
      <Text
        className={`text-[15px] ${
          primary
            ? 'font-medium text-white'
            : 'text-neutral-800 dark:text-neutral-200'
        }`}
      >
        {label}
      </Text>
    </AnimatedPressable>
  );
}

function PreviewSection({
  step,
  accounts,
  categories,
  onCommit,
  onReset,
  onEdit,
}: {
  step: PreviewStep;
  accounts: Account[];
  categories: CategoryOption[];
  onCommit: (step: PreviewStep, overrides?: Record<string, unknown>) => void;
  onReset: () => void;
  onEdit: (text: string) => void;
}) {
  const { color } = useAccent();
  const { parsed, pending, rawText, source } = step;
  const fromAudio = source === 'llm_audio';
  // A single-intent message is rendered as a "list" of exactly one action —
  // multi's N ledger-lines and a normal message's 1 line share this component.
  const previewActions: ParsedIntent[] =
    parsed.intent === 'multi'
      ? (parsed.actions ?? []).map(subActionToDisplay)
      : [parsed];

  // For multi, an override applies to ONE action (actionOverrides keyed by
  // index); for a single-intent message it applies to the whole thing.
  function overridesFor(
    fields: Record<string, unknown>,
  ): Record<string, unknown> {
    if (pending?.actionIndex === undefined) return fields;
    return { actionOverrides: { [pending.actionIndex]: fields } };
  }

  function pickAccountFor(accountId: string) {
    const field = pending?.field ?? 'account_id';
    if (pending?.actionIndex === undefined) {
      onCommit({
        ...step,
        parsed: { ...parsed, [field]: accountId },
        pending: undefined,
      });
      return;
    }
    const actions = [...(parsed.actions ?? [])];
    actions[pending.actionIndex] = {
      ...actions[pending.actionIndex]!,
      [field]: accountId,
    };
    onCommit({ ...step, parsed: { ...parsed, actions }, pending: undefined });
  }

  function pickCategoryFor(categoryId: string) {
    if (pending?.actionIndex === undefined) {
      onCommit({
        ...step,
        parsed: { ...parsed, category_id: categoryId },
        pending: undefined,
      });
      return;
    }
    const actions = [...(parsed.actions ?? [])];
    actions[pending.actionIndex] = {
      ...actions[pending.actionIndex]!,
      category_id: categoryId,
    };
    onCommit({ ...step, parsed: { ...parsed, actions }, pending: undefined });
  }

  // Which categories to offer for the pending action's own intent — an
  // add_income entry has no business being offered expense categories.
  const pendingIntent =
    pending?.actionIndex !== undefined
      ? previewActions[pending.actionIndex]?.intent
      : parsed.intent;
  const categoryOptions = categories.filter(
    c => c.type === (pendingIntent === 'add_income' ? 'income' : 'expense'),
  );

  return (
    <View>
      {/* What was heard/typed, kept visible and editable. On the audio path
          this is the only place a mishearing can be caught before it commits. */}
      <View className="mb-4 flex-row items-start gap-2">
        <Text className="flex-1 text-xs text-neutral-400 dark:text-neutral-500">
          {fromAudio ? (
            <Text className="text-neutral-500 dark:text-neutral-400">
              Heard:{' '}
            </Text>
          ) : null}
          &ldquo;{rawText || '…'}&rdquo;
        </Text>
        <AnimatedPressable
          onPress={() => onEdit(rawText)}
          hitSlop={12}
          className="shrink-0 px-3 py-2.5 active:opacity-80"
        >
          <Text className="text-xs text-neutral-400 dark:text-neutral-500">
            Edit
          </Text>
        </AnimatedPressable>
      </View>

      <View className="border-t border-neutral-200 dark:border-zinc-800">
        {previewActions.map((action, i) => {
          const meta = metaLine(action, accounts);
          const isPendingAction =
            parsed.intent === 'multi' && pending?.actionIndex === i;
          return (
            <View
              key={i}
              className="flex-row items-center gap-3 border-b border-neutral-200 py-3.5 dark:border-zinc-800"
              style={isPendingAction ? { opacity: 0.6 } : undefined}
            >
              <View className="min-w-0 flex-1">
                <Text
                  className="text-[17px] text-neutral-900 dark:text-neutral-50"
                  numberOfLines={1}
                >
                  {summaryLine(action)}
                </Text>
                {meta ? (
                  <Text
                    className="text-xs text-neutral-500 dark:text-neutral-400"
                    numberOfLines={1}
                  >
                    {meta}
                  </Text>
                ) : null}
                {action.note ? (
                  <Text
                    className="text-xs italic text-neutral-400 dark:text-neutral-500"
                    numberOfLines={1}
                  >
                    {action.note}
                  </Text>
                ) : null}
              </View>
              {action.amount ? (
                <Text className="shrink-0 text-[19px] font-semibold text-neutral-900 dark:text-neutral-50">
                  {formatPKR(action.amount)}
                </Text>
              ) : null}
            </View>
          );
        })}
      </View>

      {pending ? (
        <View className="mt-5">
          <Text className="mb-2.5 text-xs text-neutral-500 dark:text-neutral-400">
            {pending.actionIndex !== undefined
              ? `For "${summaryLine(previewActions[pending.actionIndex]!)}": `
              : ''}
            {pending.reason === 'category'
              ? pending.proposal
                ? "This category doesn't exist — create it?"
                : 'What category is this?'
              : pending.reason === 'account'
              ? pending.proposal
                ? "This account doesn't exist — create it?"
                : pending.field === 'to_account_id'
                ? 'Transfer to which account?'
                : 'Which account?'
              : 'What is this?'}
          </Text>

          <View className="flex-row flex-wrap gap-2">
            {pending.reason === 'category' && pending.proposal ? (
              <Chip
                primary
                label={`+ ${pending.proposal.name}${
                  pending.proposal.parentName
                    ? ` (${pending.proposal.parentName})`
                    : ''
                }`}
                onPress={() =>
                  onCommit(step, overridesFor({ confirmCreateCategory: true }))
                }
              />
            ) : null}
            {pending.reason === 'account' && pending.proposal ? (
              <Chip
                primary
                label={`+ ${pending.proposal.name} · ${formatPKR(
                  pending.proposal.balance ?? 0,
                )}`}
                onPress={() =>
                  onCommit(step, overridesFor({ confirmCreateAccount: true }))
                }
              />
            ) : null}
            {pending.reason === 'account' && !pending.proposal ? (
              <>
                {accounts.map(a => (
                  <Chip
                    key={a.id}
                    label={a.name}
                    onPress={() => pickAccountFor(a.id)}
                  />
                ))}
                {pending.allowNoAccount ? (
                  <Chip
                    label="Don't remember"
                    onPress={() =>
                      onCommit(step, overridesFor({ confirmNoAccount: true }))
                    }
                  />
                ) : null}
              </>
            ) : null}
            {pending.reason === 'loan_action' && pending.loanContext ? (
              <>
                <Chip
                  label="New loan"
                  onPress={() =>
                    onCommit(step, overridesFor({ confirmedLoanAction: 'new' }))
                  }
                />
                <Chip
                  label={`Add to ${formatPKR(
                    pending.loanContext.outstanding ?? 0,
                  )}`}
                  onPress={() =>
                    onCommit(
                      step,
                      overridesFor({ confirmedLoanAction: 'append' }),
                    )
                  }
                />
                <Chip
                  label={`${pending.loanContext.person} is paying back`}
                  onPress={() =>
                    onCommit(
                      step,
                      overridesFor({ confirmedLoanAction: 'repayment' }),
                    )
                  }
                />
              </>
            ) : null}
          </View>

          {pending.reason === 'category' ? (
            <View className="mt-3">
              {pending.proposal ? (
                <Text className="mb-2 text-xs text-neutral-400 dark:text-neutral-500">
                  or pick an existing one
                </Text>
              ) : null}
              <CategoryPicker
                categories={categoryOptions}
                onPick={pickCategoryFor}
              />
            </View>
          ) : null}

          <AnimatedPressable
            onPress={onReset}
            className="mt-4 active:opacity-80"
          >
            <Text className="text-xs text-neutral-400 underline dark:text-neutral-500">
              Cancel
            </Text>
          </AnimatedPressable>
        </View>
      ) : (
        <View className="mt-5 flex-row gap-2">
          <AnimatedPressable
            onPress={() => onCommit(step)}
            className="flex-1 items-center justify-center rounded-xl py-3.5 active:opacity-80"
            style={{ backgroundColor: color }}
          >
            <Text className="text-[17px] font-medium text-white">Save</Text>
          </AnimatedPressable>
          <AnimatedPressable
            onPress={onReset}
            accessibilityLabel="Cancel"
            className="h-[52px] w-[52px] items-center justify-center rounded-xl border border-neutral-200 active:opacity-80 dark:border-zinc-800"
          >
            <Text className="text-neutral-500 dark:text-neutral-400">✕</Text>
          </AnimatedPressable>
        </View>
      )}
    </View>
  );
}
