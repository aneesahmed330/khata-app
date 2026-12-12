"use client";

import { useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { CircleAlert, Loader2, Lock, Trash2, Check } from "lucide-react";
import clsx from "clsx";
import {
  updateTransactionAction,
  deleteTransactionAction,
  type TxnActionResult,
} from "@/actions/transactions";
import { TagPicker, type TagOption } from "@/components/TagPicker";
import type { TxnType, TxnSource } from "@/lib/types";

export interface TxnEditData {
  id: string;
  type: TxnType;
  amount: number;
  item: string;
  note: string;
  date: string;
  categoryId: string;
  accountId: string;
  rawText: string;
  source: TxnSource;
  financialsLocked: boolean;
  /** Counterparty/context fields the edit form can't change but a loan,
   *  investment, or transfer row still needs to show — otherwise a locked
   *  row's "who"/"which holding"/"to where" is invisible on this page. */
  personName?: string;
  holdingName?: string;
  toAccountName?: string;
  quantityDelta?: number;
  tags: TagOption[];
}

const LOAN_TYPES: ReadonlySet<TxnType> = new Set<TxnType>([
  "loan_given",
  "loan_taken",
  "repayment_in",
  "repayment_out",
]);
const INVESTMENT_TYPES: ReadonlySet<TxnType> = new Set<TxnType>([
  "investment_buy",
  "investment_sell",
  "dividend",
]);

const TYPE_LABEL: Record<TxnType, string> = {
  expense: "Expense",
  income: "Income",
  loan_given: "Loan given",
  loan_taken: "Loan taken",
  repayment_in: "Repayment received",
  repayment_out: "Repayment made",
  transfer: "Transfer",
  adjustment: "Balance adjustment",
  investment_buy: "Invested",
  investment_sell: "Sold",
  dividend: "Dividend",
};

const SOURCE_LABEL: Record<TxnSource, string> = {
  dict: "Layer 1 (dictionary)",
  llm: "Gemini (text)",
  llm_audio: "Gemini (voice)",
  manual: "Manual",
  recurring: "Recurring",
  adjustment: "Adjustment",
};

export function TxnEditForm({
  data,
  accounts,
  categories,
}: {
  data: TxnEditData;
  accounts: { id: string; name: string }[];
  categories: { id: string; label: string; depth: number }[];
}) {
  const [state, formAction] = useFormState<TxnActionResult, FormData>(
    updateTransactionAction,
    {},
  );
  const [deleteState, deleteFormAction] = useFormState<TxnActionResult, FormData>(
    deleteTransactionAction,
    {},
  );
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [tags, setTags] = useState<TagOption[]>(data.tags);

  return (
    <div className="flex flex-col gap-6">
      <form action={formAction} className="flex flex-col gap-4">
        <input type="hidden" name="id" value={data.id} />

        <div className="flex items-center justify-between">
          <span className="t-micro text-fg-faint">{TYPE_LABEL[data.type]}</span>
          <span className="t-micro text-fg-faint">{SOURCE_LABEL[data.source]}</span>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Field label="Amount" htmlFor="amount">
            <input
              id="amount"
              name="amount"
              type="text"
              inputMode="decimal"
              defaultValue={String(Math.round(data.amount * 100) / 100)}
              required
              readOnly={data.financialsLocked}
              className={clsx(
                "tnum w-full rounded-chip border border-rule bg-surface-lift px-4 py-3.5 font-num text-[17px] lg:h-14 text-fg outline-none transition-colors focus:border-accent",
                data.financialsLocked && "cursor-not-allowed opacity-60",
              )}
            />
          </Field>

          <Field label="What was it" htmlFor="item">
            <input
              id="item"
              name="item"
              type="text"
              defaultValue={data.item}
              maxLength={80}
              placeholder="Biryani, Petrol, Flat rent…"
              className="t-body w-full lg:h-14 rounded-chip border border-rule bg-surface-lift px-4 py-3.5 text-fg outline-none transition-colors placeholder:text-fg-faint focus:border-accent"
            />
          </Field>

          <Field label="Category" htmlFor="category_id">
            <select
              id="category_id"
              name="category_id"
              defaultValue={data.categoryId}
              className="t-body w-full appearance-none rounded-chip border border-rule bg-surface-lift px-4 py-3.5 text-fg outline-none transition-colors focus:border-accent"
            >
              <option value="">(none)</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.depth > 0 ? `   › ${c.label}` : c.label}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Account" htmlFor="account_id">
            <select
              id="account_id"
              name="account_id"
              defaultValue={data.accountId}
              disabled={data.financialsLocked}
              className={clsx(
                "t-body w-full appearance-none rounded-chip border border-rule bg-surface-lift px-4 py-3.5 text-fg outline-none transition-colors focus:border-accent",
                data.financialsLocked && "cursor-not-allowed opacity-60",
              )}
            >
              {/* Investment entries can be logged with no funding account
                  (plan.md: the user genuinely didn't note it at the time) —
                  without this, the select would silently show the first real
                  account, implying one that was never actually recorded. */}
              {!data.accountId ? <option value="">Not specified</option> : null}
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            {/* A disabled select submits nothing, so the value still has to reach
                the action — otherwise the edit would look like an account change. */}
            {data.financialsLocked ? (
              <input type="hidden" name="account_id" value={data.accountId} />
            ) : null}
          </Field>

          {/* Read-only context a locked row still needs to show — the "who"
              for a loan, "which holding" for an investment, "to where" for a
              transfer. None of these are editable here (same reason the
              Account field above is locked), so they're plain text, not a
              disabled control pretending to be one. */}
          {data.type === "transfer" ? (
            <ReadOnlyField label="To account" value={data.toAccountName ?? "Not specified"} />
          ) : null}
          {LOAN_TYPES.has(data.type) ? (
            <ReadOnlyField label="Person" value={data.personName ?? "Unknown"} />
          ) : null}
          {INVESTMENT_TYPES.has(data.type) ? (
            <>
              <ReadOnlyField label="Holding" value={data.holdingName ?? "Unknown"} />
              {data.quantityDelta ? (
                <ReadOnlyField label="Quantity" value={String(data.quantityDelta)} />
              ) : null}
            </>
          ) : null}

          {data.financialsLocked ? (
            <p className="t-label flex items-start gap-2 text-fg-muted lg:col-span-2">
              <Lock size={13} strokeWidth={1.75} className="mt-0.5 shrink-0" aria-hidden />
              A loan, transfer, or investment entry&apos;s amount or account can&apos;t be
              edited — the linked balance would also need to change. Delete and
              re-enter instead.
            </p>
          ) : null}

          <Field label="Date" htmlFor="date">
            <input
              id="date"
              name="date"
              type="date"
              defaultValue={data.date}
              className="tnum w-full rounded-chip border border-rule bg-surface-lift px-4 py-3.5 font-num text-[15px] text-fg outline-none transition-colors focus:border-accent"
            />
          </Field>
        </div>

        <Field label="Note" htmlFor="note">
          <textarea
            id="note"
            name="note"
            defaultValue={data.note}
            rows={2}
            maxLength={200}
            placeholder="flat → office"
            className="t-body w-full resize-none rounded-chip border border-rule bg-surface-lift px-4 py-3.5 text-fg outline-none transition-colors placeholder:text-fg-faint focus:border-accent"
          />
        </Field>

        {/* Tags aren't a "financial" — editable even when the rest of the
            form is locked (see actions/transactions.ts's updateTransactionAction). */}
        <div>
          <span className="t-micro mb-1.5 block text-fg-faint">Tags</span>
          <TagPicker selected={tags} onChange={setTags} initialTags={data.tags} />
          <input type="hidden" name="tag_ids" value={tags.map((t) => t.id).join(",")} />
        </div>

        {state.error ? (
          <div className="flex items-start gap-2">
            <CircleAlert size={15} strokeWidth={1.75} className="mt-0.5 shrink-0 text-out" aria-hidden />
            <p className="t-label text-out">{state.error}</p>
          </div>
        ) : null}

        <SaveButton />
      </form>

      {data.rawText ? (
        <div className="border-t border-rule pt-4">
          <p className="t-micro mb-1.5 text-fg-faint">What was said/written</p>
          <p className="t-label text-fg-muted">&ldquo;{data.rawText}&rdquo;</p>
        </div>
      ) : null}

      {/* Set apart by whitespace alone, no divider — a hairline here would put
          it in the same visual rhythm as the sections above, and a delete
          trigger competing with Save for attention is exactly what read as
          off. It only gains real weight (bordered, filled, explained) once
          actually confirmed. */}
      <div className="mt-6 flex justify-center">
        {confirmingDelete ? (
          <form action={deleteFormAction} className="flex w-full flex-col gap-3">
            <p className="t-label text-center text-fg-muted">
              Deleting will also reverse the account balance. The entry stays in
              the record — it isn&apos;t permanently erased.
            </p>
            <input type="hidden" name="id" value={data.id} />
            <div className="flex gap-2">
              <DeleteButton />
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="rounded-chip bg-surface-sunk px-4 py-3 text-[15px] text-fg-muted transition-colors hover:text-fg"
              >
                Keep it
              </button>
            </div>
            {deleteState.error ? (
              <div className="flex items-start justify-center gap-2">
                <CircleAlert size={15} strokeWidth={1.75} className="mt-0.5 shrink-0 text-out" aria-hidden />
                <p className="t-label text-out">{deleteState.error}</p>
              </div>
            ) : null}
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmingDelete(true)}
            className="flex min-h-10 items-center gap-1.5 py-2 text-[14px] text-out/80 transition-colors hover:text-out"
          >
            <Trash2 size={13} strokeWidth={1.75} aria-hidden />
            Delete this entry
          </button>
        )}
      </div>
    </div>
  );
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="t-micro mb-1.5 block text-fg-faint">
        {label}
      </label>
      {children}
    </div>
  );
}

function ReadOnlyField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span className="t-micro mb-1.5 block text-fg-faint">{label}</span>
      <p className="t-body w-full rounded-chip border border-rule bg-surface-lift px-4 py-3.5 text-fg-muted">
        {value}
      </p>
    </div>
  );
}

function SaveButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="mt-1 flex items-center justify-center gap-2 rounded-chip bg-accent py-3.5 lg:min-w-[200px] lg:self-end lg:px-8 text-[16px] font-semibold text-on-accent transition-transform duration-150 active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100"
    >
      {pending ? (
        <>
          <Loader2 size={16} strokeWidth={2} className="animate-spin" aria-hidden />
          Saving…
        </>
      ) : (
        <>
          <Check size={16} strokeWidth={2.5} aria-hidden />
          Save
        </>
      )}
    </button>
  );
}

function DeleteButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="flex flex-1 items-center justify-center gap-2 rounded-chip border border-out bg-out/10 py-3 text-[15px] font-medium text-out transition-transform duration-150 active:scale-[0.98] disabled:opacity-50"
    >
      {pending ? (
        <Loader2 size={16} strokeWidth={2} className="animate-spin" aria-hidden />
      ) : (
        <Trash2 size={16} strokeWidth={1.75} aria-hidden />
      )}
      Yes, delete it
    </button>
  );
}
