import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, ActivityIndicator, ScrollView, PermissionsAndroid, NativeModules, KeyboardAvoidingView, Platform, Animated, Easing } from 'react-native';
import { TextInput } from '../components/ui/AppTextInput';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowRight, ArrowUp, Check, CircleQuestionMark, Mic, PenLine, Plus, X } from 'lucide-react-native';
import AudioRecord from 'react-native-audio-record';
import * as RNFS from 'react-native-fs';
import { AppText as Text } from '../components/ui/AppText';
import { AnimatedPressable } from '../components/AnimatedPressable';
import { AnimatedListItem } from '../components/AnimatedListItem';
import {
  CategoryPicker,
  FillChip,
  type CategoryOption,
} from '../components/CategoryPicker';
import { TagPicker } from '../components/TagPicker';
import { CheckMark, FilterSheet } from '../components/HistoryFilter';
import {
  ReceiptView,
  type ActionReceipt,
  type NeedsConfirmation,
} from '../components/ReceiptView';
import {
  Button,
  CategoryIcon,
  Chip,
  Group,
  GroupLabel,
  IconSquare,
  RowIcon,
  Row,
  accountSpec,
  useIsDark,
} from '../components/ui/Kit';
import { apiFetch, ApiError } from '../lib/api';
import { fill, label, negative, onTint, placeholder, positive, secondary, tint } from '../lib/colors';
import { friendlyDate, rs, useHideAmounts } from '../lib/money';

// input -> thinking -> preview -> receipt/error, plus the voice path
// (react-native-audio-record + react-native-fs).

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
  type?: string;
  balance?: number;
  hideBalance?: boolean;
}

function sameName(a: string, b: string): boolean {
  return a.trim().toLowerCase().replace(/\s+/g, ' ') === b.trim().toLowerCase().replace(/\s+/g, ' ');
}

interface NlContext {
  accounts: Account[];
  categories: CategoryOption[];
}

type ParseSource = 'dict' | 'llm' | 'llm_audio';

interface TagSuggestion {
  /** null = a new tag the AI proposed; only created if kept selected. */
  id: string | null;
  name: string;
  source: 'text' | 'item' | 'context' | 'ai' | 'manual';
  auto: boolean;
}

interface TagPick extends TagSuggestion {
  selected: boolean;
}

const MAX_TAGS = 3;

function picksFrom(suggestions: TagSuggestion[][] | undefined): TagPick[][] {
  return (suggestions ?? []).map(list => list.map(t => ({ ...t, selected: t.auto })));
}

function tagFields(picks: TagPick[] | undefined) {
  const list = picks ?? [];
  const chosen = list.filter(t => t.selected);
  return {
    tag_ids: chosen.flatMap(t => (t.id ? [t.id] : [])),
    new_tags: chosen.filter(t => !t.id).map(t => t.name),
    rejected_tag_ids: list.flatMap(t => (t.auto && !t.selected && t.id ? [t.id] : [])),
  };
}

/** The user's final tag choice, written onto every action just before commit. */
function withChosenTags(parsed: ParsedIntent, picks: TagPick[][] | undefined): ParsedIntent {
  if (parsed.intent === 'multi') {
    return {
      ...parsed,
      actions: (parsed.actions ?? []).map((a, i) => ({ ...a, ...tagFields(picks?.[i]) })),
    };
  }
  return { ...parsed, ...tagFields(picks?.[0]) };
}

type Step =
  | { kind: 'input' }
  | { kind: 'thinking'; rawText: string; fromAudio?: boolean }
  | {
      kind: 'preview';
      rawText: string;
      source: ParseSource;
      parsed: ParsedIntent;
      pending?: NeedsConfirmation;
      tagPicks?: TagPick[][];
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


// A "multi" action carries the same fields as ParsedIntent — this just
// satisfies the type checker so the line helpers can render either.
function subActionToDisplay(action: SubAction): ParsedIntent {
  return { ...action, confidence: 1 };
}

function accountName(accounts: Account[], id?: string): string | undefined {
  return id ? accounts.find(a => a.id === id)?.name : undefined;
}

function titleLine(parsed: ParsedIntent, accounts: Account[]): string {
  switch (parsed.intent) {
    case 'add_expense':
      return parsed.item ?? 'Expense';
    case 'add_income':
      return parsed.item ?? 'Income';
    case 'lend_money':
      return `Lent to ${parsed.person_name ?? 'someone'}`;
    case 'borrow_money':
      return `Borrowed from ${parsed.person_name ?? 'someone'}`;
    case 'transfer': {
      const from = accountName(accounts, parsed.account_id);
      const to = accountName(accounts, parsed.to_account_id);
      return from && to ? `${from} → ${to}` : 'Transfer';
    }
    case 'declare_account':
      return parsed.declared_account?.name ?? 'Account';
    case 'need_clarification':
      return parsed.clarification_question ?? 'Clarification needed';
    default:
      return 'Entry';
  }
}

function summaryLine(
  parsed: ParsedIntent,
  accounts: Account[],
  money: (n: number) => string,
): string {
  const amount =
    parsed.intent === 'declare_account'
      ? parsed.declared_account?.balance ?? 0
      : parsed.amount;
  return `${titleLine(parsed, accounts)} — ${amount ? money(amount) : '?'}`;
}

function metaLine(
  parsed: ParsedIntent,
  accounts: Account[],
  categories: CategoryOption[],
): string {
  const category =
    categories.find(c => c.id === parsed.category_id)?.name ??
    parsed.new_category?.name;
  const account =
    parsed.intent === 'transfer' ? undefined : accountName(accounts, parsed.account_id);
  const date = parsed.date ? friendlyDate(parsed.date) : undefined;
  return [category, account, date].filter(Boolean).join(' · ');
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

    if (Platform.OS === 'ios') {
      // patches/react-native-audio-record adds requestPermission (the lib never asks on iOS)
      const ok: boolean = await NativeModules.RNAudioRecord.requestPermission().catch(() => false);
      if (!ok) {
        setError('Mic ki permission nahi mili. Settings > Khata > Microphone on karo.');
        return;
      }
    } else {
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
  const isDarkHeader = useIsDark();
  const color = tint(isDarkHeader);
  const [text, setText] = useState('');
  const [step, setStep] = useState<Step>({ kind: 'input' });
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  // Ask for the keyboard as the tab opens, so it slides up with the screen
  // instead of waiting for a second tap on the field.
  useEffect(
    () =>
      navigation.addListener('focus', () => {
        requestAnimationFrame(() => inputRef.current?.focus());
      }),
    [navigation],
  );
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
        tagSuggestions?: TagSuggestion[][];
      }>('/api/nl/parse', {
        method: 'POST',
        body: JSON.stringify({ text: rawText }),
      });
      setStep({
        kind: 'preview',
        rawText,
        source: data.source,
        parsed: data.parsed,
        tagPicks: picksFrom(data.tagSuggestions),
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
        tagSuggestions?: TagSuggestion[][];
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
        tagPicks: picksFrom(data.tagSuggestions),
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

  // Ref, not just state: a fast double-tap fires twice before a re-render
  // could disable the button, which used to save the entry twice.
  const [committing, setCommitting] = useState(false);
  const committingRef = useRef(false);

  const commit = useCallback(
    async (current: PreviewStep, overrides: Record<string, unknown> = {}) => {
      if (committingRef.current) return;
      committingRef.current = true;
      setCommitting(true);
      try {
        const data = await apiFetch<ActionReceipt | NeedsConfirmation>(
          '/api/nl/commit',
          {
            method: 'POST',
            body: JSON.stringify({
              parsed: withChosenTags(current.parsed, current.tagPicks),
              tagsReviewed: true,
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
      } finally {
        committingRef.current = false;
        setCommitting(false);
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

  // A finished receipt or error is stale once the user leaves; come back to a fresh composer.
  useEffect(
    () =>
      navigation.addListener('blur', () =>
        setStep(s => (s.kind === 'receipt' || s.kind === 'error' ? { kind: 'input' } : s)),
      ),
    [navigation],
  );

  const editRaw = useCallback((raw: string) => {
    setText(raw);
    setStep({ kind: 'input' });
  }, []);

  const isBusy = step.kind === 'thinking';
  const showComposer = step.kind === 'input' || step.kind === 'thinking';
  const cancelAndLeave = () => {
    if (recorder.recording) recorder.cancel();
    if (step.kind !== 'thinking') setStep({ kind: 'input' });
    navigation.navigate('HomeTab');
  };

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-grouped dark:bg-grouped-dark"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View
        className="flex-row items-center px-4 pb-3"
        style={{ paddingTop: insets.top + 12 }}
      >
        <View className="flex-1 items-start">
          <AnimatedPressable
            onPress={cancelAndLeave}
            accessibilityRole="button"
            accessibilityLabel="Cancel"
            hitSlop={4}
            className="h-11 w-11 items-center justify-center rounded-full bg-fill dark:bg-fill-dark"
          >
            <X size={20} color={label(isDarkHeader)} strokeWidth={1.75} />
          </AnimatedPressable>
        </View>
        <Text className="text-[17px] font-semibold text-label dark:text-label-dark">New entry</Text>
        <View className="flex-1 items-end">
          <AnimatedPressable
            onPress={() => navigation.navigate('ManualEntry')}
            accessibilityRole="button"
            hitSlop={4}
            className="h-11 flex-row items-center gap-2 rounded-full bg-fill px-4 dark:bg-fill-dark"
          >
            <PenLine size={16} color={color} strokeWidth={1.75} />
            <Text className="text-[15px] font-medium" style={{ color }}>
              Manual
            </Text>
          </AnimatedPressable>
        </View>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingTop: 12, paddingBottom: 24, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
      >
        {step.kind === 'input' ? (
          <View className="flex-1 items-center justify-center gap-2 px-10">
            <Text className="text-center text-[22px] font-semibold text-label dark:text-label-dark">
              Bolo ya likho
            </Text>
            <Text className="text-center text-[15px] leading-[20px] text-secondary dark:text-secondary-dark">
              Type what you spent, received, lent or moved, or hold a voice note.
              Roman Urdu, Urdu or English.
            </Text>
          </View>
        ) : null}

        {step.kind === 'thinking' ? (
          <>
            <Bubble text={step.rawText} voice={step.fromAudio} />
            <View className="flex-row items-center gap-2 px-5 pt-5">
              <ActivityIndicator size="small" color={color} />
              <Text className="text-[15px] text-secondary dark:text-secondary-dark">
                Samajh raha hai…
              </Text>
            </View>
          </>
        ) : null}

        {step.kind === 'preview' ? (
          <PreviewSection
            step={step}
            accounts={accounts}
            categories={categories}
            committing={committing}
            onCommit={commit}
            onChange={setStep}
            onReset={reset}
            onEdit={editRaw}
            onManual={() => {
              reset();
              navigation.navigate('ManualEntry');
            }}
          />
        ) : null}

        {step.kind === 'receipt' ? (
          <ReceiptView
            receipt={step.receipt}
            onUndo={() => undo(step.receipt)}
            onDone={reset}
            autoLeaveMs={2600}
            onAutoLeave={() => {
              reset();
              navigation.navigate('HistoryTab', { screen: 'History' });
            }}
          />
        ) : null}

        {step.kind === 'error' ? (
          <>
            <GroupLabel>Something went wrong</GroupLabel>
            <Group>
              <View className="gap-3 p-4">
                <Text className="text-[17px] text-label dark:text-label-dark">
                  {step.message}
                </Text>
                <Button
                  title="Fill in manually"
                  onPress={() => navigation.navigate('ManualEntry')}
                />
                <Button title="OK" variant="plain" onPress={reset} />
              </View>
            </Group>
          </>
        ) : null}

        {contextError ? (
          <Text className="px-5 pt-4 text-[13px] text-negative dark:text-negative-dark">
            {contextError}
          </Text>
        ) : null}
      </ScrollView>

      {recorder.recording ? (
        <RecordingBar
          elapsed={recorder.elapsed}
          maxSeconds={recorder.maxSeconds}
          onStop={recorder.stop}
          onCancel={recorder.cancel}
          bottom={insets.bottom}
        />
      ) : showComposer ? (
        <View
          className="gap-3 border-t border-separator bg-grouped px-4 pt-3 dark:border-separator-dark dark:bg-grouped-dark"
          style={{ borderTopWidth: 0.5, paddingBottom: insets.bottom + 12 }}
        >
          {recorder.error ? (
            <Text className="text-[13px] text-negative dark:text-negative-dark">
              {recorder.error}
            </Text>
          ) : null}
          {step.kind === 'input' && !text ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ gap: 8 }}
            >
              {EXAMPLES.map(example => (
                <Chip key={example} label={example} onPress={() => setText(example)} />
              ))}
            </ScrollView>
          ) : null}
          <View className="flex-row items-end gap-2">
            <TextInput
              ref={inputRef}
              value={text}
              onChangeText={setText}
              placeholder="Type or tap the mic to speak"
              placeholderTextColor={placeholder(isDarkHeader)}
              multiline
              editable={!isBusy}
              className="max-h-[120px] min-h-[40px] flex-1 rounded-[20px] border border-border bg-surface px-4 py-2 text-[17px] text-label dark:border-border-dark dark:bg-surface-dark dark:text-label-dark"
            />
            {text.trim() ? (
              <RoundButton
                onPress={() => submitText(text)}
                disabled={isBusy}
                label="Send"
              >
                <ArrowUp size={20} color={onTint(isDarkHeader)} strokeWidth={1.75} />
              </RoundButton>
            ) : (
              <RoundButton
                onPress={() => recorder.start()}
                disabled={isBusy}
                label="Speak"
              >
                <Mic size={20} color={onTint(isDarkHeader)} strokeWidth={1.75} />
              </RoundButton>
            )}
          </View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

function RoundButton({
  onPress,
  disabled,
  label,
  pulsing,
  children,
}: {
  onPress: () => void;
  disabled?: boolean;
  label: string;
  pulsing?: boolean;
  children: React.ReactNode;
}) {
  const color = tint(useIsDark());
  return (
    <AnimatedPressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      className={`h-11 w-11 items-center justify-center rounded-full ${
        disabled ? 'opacity-40' : ''
      }`}
      style={{ backgroundColor: color }}
    >
      {pulsing ? <PulseRing color={color} /> : null}
      {children}
    </AnimatedPressable>
  );
}

function PulseRing({ color }: { color: string }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(v, {
        toValue: 1,
        duration: 1600,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        borderRadius: 22,
        backgroundColor: color,
        opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
        transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.7] }) }],
      }}
    />
  );
}

// react-native-audio-record has no metering API, so there's no waveform —
// an elapsed timer stands in for it.
function RecordingBar({
  elapsed,
  maxSeconds,
  onStop,
  onCancel,
  bottom,
}: {
  elapsed: number;
  maxSeconds: number;
  onStop: () => void;
  onCancel: () => void;
  bottom: number;
}) {
  const isDark = useIsDark();
  const remaining = Math.max(maxSeconds - elapsed, 0);
  const nearCap = remaining <= 5;
  const minutes = Math.floor(elapsed / 60);
  const seconds = elapsed % 60;

  return (
    <View
      className="flex-row items-center gap-3 border-t border-separator bg-grouped px-4 pt-3 dark:border-separator-dark dark:bg-grouped-dark"
      style={{ borderTopWidth: 0.5, paddingBottom: bottom + 12 }}
    >
      <AnimatedPressable onPress={onCancel} hitSlop={10} className="w-20">
        <Text className="text-[17px]" style={{ color: negative(isDark) }}>
          Discard
        </Text>
      </AnimatedPressable>
      <View className="flex-1 flex-row items-center justify-center gap-3">
        <RoundButton onPress={onStop} label="Done recording" pulsing>
          <Mic size={20} color={onTint(isDark)} strokeWidth={1.75} />
        </RoundButton>
        <View>
          <View className="flex-row items-center gap-2">
            <Text className="text-[15px] font-semibold text-label dark:text-label-dark">
              Listening…
            </Text>
            <Text
              className={`text-[15px] tabular-nums ${
                nearCap ? 'text-warn dark:text-warn-dark' : 'text-secondary dark:text-secondary-dark'
              }`}
            >
              {minutes}:{String(seconds).padStart(2, '0')}
            </Text>
          </View>
          <Text className="text-[12px] text-secondary dark:text-secondary-dark">
            {nearCap ? `Stops in ${remaining}s` : 'Roman Urdu, Urdu or English'}
          </Text>
        </View>
      </View>
      <AnimatedPressable onPress={onStop} hitSlop={10} className="w-20 items-end">
        <Text className="text-[17px] font-semibold" style={{ color: tint(isDark) }}>
          Done
        </Text>
      </AnimatedPressable>
    </View>
  );
}

function Bubble({ text, voice }: { text: string; voice?: boolean }) {
  const isDark = useIsDark();
  const color = tint(isDark);
  const fg = onTint(isDark);
  return (
    <View
      className="mx-4 max-w-[78%] flex-row items-center gap-2 self-end px-4 py-2"
      style={{
        backgroundColor: color,
        borderTopLeftRadius: 18,
        borderTopRightRadius: 18,
        borderBottomLeftRadius: 18,
        borderBottomRightRadius: 4,
      }}
    >
      {voice ? <Mic size={16} color={fg} strokeWidth={1.75} /> : null}
      <Text className="shrink text-[17px] leading-[24px]" style={{ color: fg }}>
        {text || (voice ? 'Voice note' : '…')}
      </Text>
    </View>
  );
}

function PreviewSection({
  step,
  accounts,
  categories,
  committing,
  onCommit,
  onChange,
  onReset,
  onEdit,
  onManual,
}: {
  step: PreviewStep;
  accounts: Account[];
  categories: CategoryOption[];
  committing: boolean;
  onCommit: (step: PreviewStep, overrides?: Record<string, unknown>) => void;
  onChange: (step: PreviewStep) => void;
  onReset: () => void;
  onEdit: (text: string) => void;
  onManual: () => void;
}) {
  const isDark = useIsDark();
  const { show } = useHideAmounts();
  const { parsed, pending, rawText, source } = step;
  const fromAudio = source === 'llm_audio';
  const money = (n: number) => show(rs(n));
  // A single-intent message is rendered as a "list" of exactly one action —
  // multi's N ledger-lines and a normal message's 1 line share this component.
  const previewActions: ParsedIntent[] =
    parsed.intent === 'multi'
      ? (parsed.actions ?? []).map(subActionToDisplay)
      : [parsed];
  const total = previewActions.reduce((sum, a) => sum + (a.amount ?? 0), 0);
  const n = previewActions.length;
  // Nothing parsed into an entry, so there is nothing to save: offer a way to
  // enter it by hand or rephrase instead.
  const unclear = parsed.intent === 'need_clarification';
  const [editing, setEditing] = useState(0);
  const editingAction = previewActions[editing];

  function patchAction(i: number, patch: Partial<SubAction>) {
    if (parsed.intent !== 'multi') {
      onChange({ ...step, parsed: { ...parsed, ...patch } });
      return;
    }
    const actions = [...(parsed.actions ?? [])];
    actions[i] = { ...actions[i]!, ...patch };
    onChange({ ...step, parsed: { ...parsed, actions } });
  }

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
      {/* On the audio path this is the only place a mishearing can be caught
          before it commits, so it stays visible and editable. */}
      <Bubble text={rawText} voice={fromAudio} />
      <View className="flex-row justify-end px-5 pt-2">
        <AnimatedPressable onPress={() => onEdit(rawText)} hitSlop={12}>
          <Text className="text-[13px]" style={{ color: tint(isDark) }}>
            {fromAudio ? 'Heard wrong? Edit' : 'Edit'}
          </Text>
        </AnimatedPressable>
      </View>

      <AnimatedListItem index={2}>
        <GroupLabel>
          {unclear
            ? "Khata couldn't tell"
            : `Khata understood · ${n === 1 ? '1 entry' : `${n} entries`}`}
        </GroupLabel>
        <Group>
          {previewActions.map((action, i) => {
            const meta = metaLine(action, accounts, categories);
            const isPendingAction =
              parsed.intent === 'multi' && pending?.actionIndex === i;
            const income = action.intent === 'add_income';
            return (
              <View
                key={i}
                style={
                  isPendingAction
                    ? { opacity: 0.6 }
                    : n > 1 && !pending && i === editing
                    ? { backgroundColor: fill(isDark) }
                    : undefined
                }
              >
                {action.intent === 'declare_account' ? (
                  <DeclareRow
                    first={i === 0}
                    action={action}
                    accounts={accounts}
                    money={money}
                  />
                ) : (
                <Row
                  first={i === 0}
                  onPress={n > 1 && !pending ? () => setEditing(i) : undefined}
                  left={<ActionIcon action={action} categories={categories} />}
                  title={titleLine(action, accounts)}
                  numberOfLines={action.intent === 'need_clarification' ? 3 : 1}
                  subtitle={
                    meta || action.note ? (
                      <View>
                        {meta ? (
                          <Text
                            className="mt-0.5 text-[13px] text-secondary dark:text-secondary-dark"
                            numberOfLines={1}
                          >
                            {meta}
                          </Text>
                        ) : null}
                        {action.note ? (
                          <Text
                            className="text-[13px] text-secondary dark:text-secondary-dark"
                            numberOfLines={1}
                          >
                            {action.note}
                          </Text>
                        ) : null}
                      </View>
                    ) : undefined
                  }
                  value={
                    action.amount
                      ? income
                        ? show(rs(action.amount, { sign: true }))
                        : money(action.amount)
                      : undefined
                  }
                  valueClassName={
                    income ? 'text-positive dark:text-positive-dark' : undefined
                  }
                />
                )}
              </View>
            );
          })}

          {pending ? (
            <View
              className="gap-3 border-t border-separator px-4 py-3 dark:border-separator-dark"
              style={{ borderTopWidth: 0.5 }}
            >
              <Text className="text-[15px] text-label dark:text-label-dark">
                {pending.actionIndex !== undefined
                  ? `For "${summaryLine(previewActions[pending.actionIndex]!, accounts, money)}": `
                  : ''}
                {pending.reason === 'category'
                  ? pending.proposal
                    ? "This category doesn't exist yet. Create it?"
                    : 'What category is this?'
                  : pending.reason === 'account'
                  ? pending.proposal
                    ? "This account doesn't exist yet. Create it?"
                    : pending.field === 'to_account_id'
                    ? 'Transfer to which account?'
                    : 'Which account?'
                  : 'What is this?'}
              </Text>

              <View className="flex-row flex-wrap gap-2">
                {pending.reason === 'category' && pending.proposal ? (
                  <Chip
                    tone="tint"
                    label={`Create ${pending.proposal.name}${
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
                    tone="tint"
                    label={`Create ${pending.proposal.name} · ${money(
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
                      <FillChip
                        key={a.id}
                        label={a.name}
                        onPress={() => pickAccountFor(a.id)}
                      />
                    ))}
                    {pending.allowNoAccount ? (
                      <FillChip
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
                    <FillChip
                      label="New loan"
                      onPress={() =>
                        onCommit(step, overridesFor({ confirmedLoanAction: 'new' }))
                      }
                    />
                    <FillChip
                      label={`Add to ${money(pending.loanContext.outstanding ?? 0)}`}
                      onPress={() =>
                        onCommit(
                          step,
                          overridesFor({ confirmedLoanAction: 'append' }),
                        )
                      }
                    />
                    <FillChip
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
                <View>
                  {pending.proposal ? (
                    <Text className="mb-2 text-[13px] text-secondary dark:text-secondary-dark">
                      or pick an existing one
                    </Text>
                  ) : null}
                  <View
                    className="overflow-hidden rounded-xl border border-separator dark:border-separator-dark"
                    style={{ borderWidth: 0.5 }}
                  >
                    <CategoryPicker categories={categoryOptions} onPick={pickCategoryFor} />
                  </View>
                </View>
              ) : null}

              {committing ? (
                <View className="flex-row items-center gap-2">
                  <ActivityIndicator size="small" color={tint(isDark)} />
                  <Text className="text-[13px] text-secondary dark:text-secondary-dark">
                    Saving…
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </Group>
      </AnimatedListItem>

      {!pending && editingAction && isEditable(editingAction) ? (
        <ActionEditor
          key={editing}
          action={editingAction}
          accounts={accounts}
          categories={categories}
          label={n > 1 ? `Edit entry ${editing + 1} of ${n}` : 'Details · tap to change'}
          onPatch={patch => patchAction(editing, patch)}
          tagPicks={step.tagPicks?.[editing] ?? []}
          onTagPicks={list => {
            const all = [...(step.tagPicks ?? [])];
            while (all.length <= editing) all.push([]);
            all[editing] = list;
            onChange({ ...step, tagPicks: all });
          }}
        />
      ) : null}

      <View className="gap-1 px-4 pt-5">
        {unclear ? (
          <>
            <Button title="Add manually" onPress={onManual} />
            <Button title="Rephrase" variant="plain" onPress={() => onEdit(rawText)} />
          </>
        ) : pending ? null : (
          <Button
            title={`Save ${n === 1 ? '1 entry' : `${n} entries`}${
              total > 0 ? ` · ${money(total)}` : ''
            }`}
            onPress={() => onCommit(step)}
            busy={committing}
          />
        )}
        <Button title="Discard" variant="plain" onPress={onReset} disabled={committing} />
      </View>
    </View>
  );
}

function DeclareRow({
  first,
  action,
  accounts,
  money,
}: {
  first: boolean;
  action: ParsedIntent;
  accounts: Account[];
  money: (n: number) => string;
}) {
  const isDark = useIsDark();
  const declared = action.declared_account;
  const target = declared?.balance ?? 0;
  const existing = declared ? accounts.find(a => sameName(a.name, declared.name)) : undefined;
  const spec = accountSpec(existing?.type ?? declared?.type, declared?.name);
  const current = existing?.balance;
  const known = existing && current !== undefined && !existing.hideBalance;
  const diff = known ? target - current! : 0;

  return (
    <View className="border-separator px-4 py-3 dark:border-separator-dark" style={first ? undefined : { borderTopWidth: 0.5 }}>
      <View className="flex-row items-center gap-3">
        <IconSquare icon={spec.icon} color={spec.color} />
        <View className="flex-1">
          <Text className="text-[17px] font-semibold text-label dark:text-label-dark">
            {declared?.name ?? 'Account'}
          </Text>
          <Text className="text-[13px] text-secondary dark:text-secondary-dark">
            {existing ? 'Set balance' : 'New account · opening balance'}
          </Text>
        </View>
      </View>
      <View className="mt-3 flex-row items-center rounded-lg bg-fill px-4 py-3 dark:bg-fill-dark">
        <View className="flex-1">
          <Text className="text-[12px] text-secondary dark:text-secondary-dark">Now</Text>
          <Text className="text-[17px] tabular-nums text-label dark:text-label-dark">
            {existing ? (known ? money(current!) : '••••••') : '—'}
          </Text>
        </View>
        <ArrowRight size={18} color={secondary(isDark)} />
        <View className="flex-1 items-end">
          <Text className="text-[12px] text-secondary dark:text-secondary-dark">After save</Text>
          <Text className="text-[17px] font-semibold tabular-nums text-label dark:text-label-dark">
            {money(target)}
          </Text>
        </View>
      </View>
      {known ? (
        <Text
          className="mt-2 text-[13px]"
          style={{ color: diff === 0 ? secondary(isDark) : diff < 0 ? negative(isDark) : positive(isDark) }}
        >
          {diff === 0
            ? 'Already this balance — nothing will change'
            : `${diff < 0 ? 'Decrease' : 'Increase'} of ${money(Math.abs(diff))}, recorded as an adjustment`}
        </Text>
      ) : null}
    </View>
  );
}

const EDITABLE: Intent[] = ['add_expense', 'add_income', 'lend_money', 'borrow_money', 'transfer'];

function isEditable(action: ParsedIntent): boolean {
  return EDITABLE.includes(action.intent);
}

function accountLabel(intent: Intent): string {
  switch (intent) {
    case 'add_income':
      return 'Received in';
    case 'lend_money':
      return 'Paid from';
    case 'borrow_money':
      return 'Received in';
    case 'transfer':
      return 'From';
    default:
      return 'Paid from';
  }
}

function ActionEditor({
  action,
  accounts,
  categories,
  label: heading,
  onPatch,
  tagPicks,
  onTagPicks,
}: {
  action: ParsedIntent;
  accounts: Account[];
  categories: CategoryOption[];
  label: string;
  onPatch: (patch: Partial<SubAction>) => void;
  tagPicks: TagPick[];
  onTagPicks: (picks: TagPick[]) => void;
}) {
  const isDark = useIsDark();
  const [amountText, setAmountText] = useState(action.amount ? String(action.amount) : '');
  const [pickingCategory, setPickingCategory] = useState(false);
  const hasCategory = action.intent === 'add_expense' || action.intent === 'add_income';
  const hasItem = hasCategory;
  const category = categories.find(c => c.id === action.category_id);
  const categoryText = category
    ? category.parentName
      ? `${category.parentName} › ${category.name}`
      : category.name
    : action.new_category
    ? `${action.new_category.name} (new)`
    : 'Choose';
  const categoryOptions = categories.filter(
    c => c.type === (action.intent === 'add_income' ? 'income' : 'expense'),
  );
  const inputStyle = { color: label(isDark), fontSize: 17, padding: 0 };

  return (
    <AnimatedListItem index={3}>
      <GroupLabel>{heading}</GroupLabel>
      <Group>
        {hasItem ? (
          <Row
            first
            title="Item"
            right={
              <TextInput
                defaultValue={action.item ?? ''}
                placeholder="What was it?"
                placeholderTextColor={placeholder(isDark)}
                onEndEditing={e => onPatch({ item: e.nativeEvent.text.trim() || undefined })}
                returnKeyType="done"
                style={[inputStyle, { textAlign: 'right', minWidth: 120, maxWidth: '65%' }]}
              />
            }
          />
        ) : null}
        <Row
          first={!hasItem}
          title="Amount"
          right={
            <View className="flex-row items-center">
              <Text className="mr-1 text-[17px] text-secondary dark:text-secondary-dark">Rs</Text>
              <TextInput
                value={amountText}
                onChangeText={t => {
                  const clean = t.replace(/[^0-9.]/g, '');
                  setAmountText(clean);
                  const n = Number(clean);
                  onPatch({ amount: Number.isFinite(n) && n > 0 ? n : undefined });
                }}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={placeholder(isDark)}
                style={[inputStyle, { textAlign: 'right', minWidth: 36, fontWeight: '600' }]}
              />
            </View>
          }
        />
        <AccountRow
          title={accountLabel(action.intent)}
          accounts={accounts}
          selected={action.account_id}
          onPick={id => onPatch({ account_id: id })}
        />
        {action.intent === 'transfer' ? (
          <AccountRow
            title="To"
            accounts={accounts.filter(a => a.id !== action.account_id)}
            selected={action.to_account_id}
            onPick={id => onPatch({ to_account_id: id })}
          />
        ) : null}
        {hasCategory ? (
          <Row
            title="Category"
            value={
              category ? (
                <View className="flex-row items-center gap-2">
                  <CategoryIcon name={`${category.name} ${category.parentName ?? ''}`} size={22} />
                  <Text className="text-[17px] text-secondary dark:text-secondary-dark" numberOfLines={1}>
                    {category.name}
                  </Text>
                </View>
              ) : (
                categoryText
              )
            }
            valueClassName={
              action.new_category
                ? 'text-secondary dark:text-secondary-dark'
                : 'text-tint dark:text-tint-dark'
            }
            chevron
            onPress={() => setPickingCategory(true)}
          />
        ) : null}
        <TagRow picks={tagPicks} onChange={onTagPicks} />
      </Group>
      {hasCategory ? (
        <FilterSheet
          visible={pickingCategory}
          title="Category"
          onClose={() => setPickingCategory(false)}
        >
          <View className="px-4">
            <CategoryPicker
              categories={categoryOptions}
              onPick={id => {
                onPatch({ category_id: id, new_category: undefined });
                setPickingCategory(false);
              }}
            />
          </View>
        </FilterSheet>
      ) : null}
    </AnimatedListItem>
  );
}

function TagRow({
  picks,
  onChange,
}: {
  picks: TagPick[];
  onChange: (picks: TagPick[]) => void;
}) {
  const isDark = useIsDark();
  const [open, setOpen] = useState(false);
  const chosen = picks.filter(t => t.selected);
  const suggested = picks.length - chosen.length;
  const full = chosen.length >= MAX_TAGS;

  const toggle = (i: number) =>
    onChange(
      picks.map((t, j) =>
        j === i ? { ...t, selected: !t.selected && !full ? true : false } : t,
      ),
    );

  return (
    <>
      <Row
        title="Tags"
        value={
          chosen.length ? (
            <Text className="max-w-[200px] text-[17px] text-secondary dark:text-secondary-dark" numberOfLines={1}>
              {chosen.map(t => `#${t.name}`).join(' ')}
            </Text>
          ) : suggested ? (
            `${suggested} suggested`
          ) : (
            'None'
          )
        }
        valueClassName={suggested ? 'text-tint dark:text-tint-dark' : 'text-secondary dark:text-secondary-dark'}
        chevron
        onPress={() => setOpen(true)}
      />
      <FilterSheet visible={open} title="Tags" onClose={() => setOpen(false)}>
        <View className="px-4">
          {picks.length ? (
            <>
              <Text className="mb-2 text-[13px] font-medium text-secondary dark:text-secondary-dark">
                {picks.some(t => t.auto) ? 'Picked from your history' : 'Suggested'}
              </Text>
              <View className="mb-4 flex-row flex-wrap gap-2">
                {picks.map((t, i) => {
                  const on = t.selected;
                  return (
                    <AnimatedPressable
                      key={`${t.id ?? 'new'}:${t.name}`}
                      onPress={() => toggle(i)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on }}
                      hitSlop={{ top: 6, bottom: 6 }}
                      className="h-8 flex-row items-center gap-1 rounded-full px-3"
                      style={{
                        backgroundColor: on ? tint(isDark) : fill(isDark),
                        opacity: !on && full ? 0.4 : 1,
                      }}
                    >
                      {on ? (
                        <Check size={14} color={onTint(isDark)} strokeWidth={1.75} />
                      ) : (
                        <Plus size={14} color={label(isDark)} strokeWidth={1.75} />
                      )}
                      <Text className="text-[15px] font-medium" style={{ color: on ? onTint(isDark) : label(isDark) }}>
                        #{t.name}
                      </Text>
                      {!t.id ? (
                        <Text className="text-[13px]" style={{ color: on ? onTint(isDark) : secondary(isDark) }}>
                          new
                        </Text>
                      ) : null}
                    </AnimatedPressable>
                  );
                })}
              </View>
            </>
          ) : null}
          <Text className="mb-2 text-[13px] font-medium text-secondary dark:text-secondary-dark">
            All tags · up to {MAX_TAGS}
          </Text>
          <TagPicker
            selected={chosen.filter(t => t.id).map(t => ({ id: t.id!, name: t.name }))}
            onChange={list => {
              const ids = new Set(list.map(t => t.id));
              const kept = picks.map(t => (t.id ? { ...t, selected: ids.has(t.id) } : t));
              const extra = list
                .filter(t => !picks.some(p => p.id === t.id))
                .map(t => ({ ...t, source: 'manual' as const, auto: false, selected: true }));
              const next = [...kept, ...extra];
              if (next.filter(t => t.selected).length > MAX_TAGS) return;
              onChange(next);
            }}
          />
        </View>
      </FilterSheet>
    </>
  );
}

function AccountRow({
  title,
  accounts,
  selected,
  onPick,
}: {
  title: string;
  accounts: Account[];
  selected?: string;
  onPick: (id: string) => void;
}) {
  const isDark = useIsDark();
  const { show } = useHideAmounts();
  const [open, setOpen] = useState(false);
  const current = accounts.find(a => a.id === selected);
  const spec = current ? accountSpec(current.type, current.name) : null;
  return (
    <>
      <Row
        title={title}
        value={
          current && spec ? (
            <View className="flex-row items-center gap-2">
              <IconSquare icon={spec.icon} color={spec.color} size={22} />
              <Text className="text-[17px] text-secondary dark:text-secondary-dark" numberOfLines={1}>
                {current.name}
              </Text>
            </View>
          ) : (
            <Text className="text-[17px]" style={{ color: negative(isDark) }}>
              Pick one
            </Text>
          )
        }
        chevron
        onPress={() => setOpen(true)}
      />
      <FilterSheet visible={open} title={title} onClose={() => setOpen(false)}>
        <ScrollView style={{ maxHeight: 420 }} contentContainerClassName="px-4">
          <Group>
            {accounts.map((a, i) => {
              const s = accountSpec(a.type, a.name);
              return (
                <Row
                  key={a.id}
                  first={i === 0}
                  left={<IconSquare icon={s.icon} color={s.color} />}
                  title={a.name}
                  value={
                    a.balance !== undefined && !a.hideBalance ? (
                      <Text className="text-[15px] tabular-nums text-secondary dark:text-secondary-dark">
                        {show(rs(a.balance))}
                      </Text>
                    ) : undefined
                  }
                  right={<View className="w-5"><CheckMark on={a.id === selected} /></View>}
                  onPress={() => {
                    onPick(a.id);
                    setOpen(false);
                  }}
                />
              );
            })}
          </Group>
        </ScrollView>
      </FilterSheet>
    </>
  );
}

function ActionIcon({
  action,
  categories,
}: {
  action: ParsedIntent;
  categories: CategoryOption[];
}) {
  if (action.intent === 'declare_account') {
    const spec = accountSpec(action.declared_account?.type, action.declared_account?.name);
    return <IconSquare icon={spec.icon} color={spec.color} />;
  }
  if (action.intent === 'need_clarification') {
    return <RowIcon icon={CircleQuestionMark} />;
  }
  const category =
    categories.find(c => c.id === action.category_id)?.name ??
    action.new_category?.name;
  const fallback: Partial<Record<Intent, string>> = {
    add_income: 'income',
    lend_money: 'loan',
    borrow_money: 'loan',
    record_repayment: 'loan',
    transfer: 'transfer',
  };
  return <CategoryIcon name={category ?? fallback[action.intent] ?? action.item} />;
}
