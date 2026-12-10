"use client";

import { useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import Link from "next/link";
import clsx from "clsx";
import { Trash2, Check, X, Loader2 } from "lucide-react";
import { Sensitive } from "./Sensitive";
import { CategoryTile, txnIconName } from "./IconTile";
import { formatRsSigned } from "@/lib/format";
import { deleteTransactionAction, type TxnActionResult } from "@/actions/transactions";
import type { TxnType } from "@/lib/types";

// Money direction → colour, same as KhataMobile's HistoryScreen: money in is
// green with a "+", spending stays label-coloured, transfers/adjustments grey.
type Tone = "in" | "out" | "neutral";
const TONE: Record<TxnType, Tone> = {
  expense: "out",
  income: "in",
  loan_given: "out",
  loan_taken: "in",
  repayment_in: "in",
  repayment_out: "out",
  transfer: "neutral",
  adjustment: "neutral",
  investment_buy: "out",
  investment_sell: "in",
  dividend: "in",
};

// Fallback title per type, used when a row has no `item`. Without this every
// such row rendered the literal word "Entry" — which is what made restored
// opening-balance adjustments read as meaningless rows in the ledger.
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

export interface LedgerRowData {
  id: string;
  type: TxnType;
  item?: string;
  amount: number;
  categoryPath?: string;
  accountName?: string;
  toAccountName?: string;
  personName?: string;
  holdingName?: string;
  note?: string;
  tagNames?: string[];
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

export function LedgerRow({
  row,
  redirectTo,
}: {
  row: LedgerRowData;
  /** Where the delete action lands afterward — the page this row is rendered
   *  on, so deleting from Home doesn't unexpectedly jump to History. */
  redirectTo: "/" | "/history";
}) {
  const [confirming, setConfirming] = useState(false);
  const [deleteState, deleteFormAction] = useFormState<TxnActionResult, FormData>(
    deleteTransactionAction,
    {},
  );
  const tone = TONE[row.type];
  const hasItem = Boolean(row.item);
  const isLoan = LOAN_TYPES.has(row.type);
  const isInvestment = INVESTMENT_TYPES.has(row.type);
  // Loans key off WHO, investments key off WHICH holding — either way it's
  // the specific thing this row is about, not the generic verb.
  const subject = isLoan ? row.personName : isInvestment ? row.holdingName : undefined;

  // "Loan given" or "Invested" alone told you nothing about which loan/holding
  // it was. The subject becomes the headline; the verb moves down next to the
  // account.
  const label = subject || row.item || row.categoryPath || TYPE_LABEL[row.type];
  // When there's no item the title already IS the category path, so repeating it
  // in the meta line printed "Home › Rent" twice and made the root read like a
  // mis-categorisation rather than the parent bucket it is.
  const meta =
    isLoan || isInvestment
      ? [subject ? TYPE_LABEL[row.type] : undefined, row.accountName].filter(Boolean).join(" · ")
      : row.type === "transfer" && row.toAccountName
        ? `${row.accountName} → ${row.toAccountName}`
        : [hasItem ? row.categoryPath : undefined, row.accountName].filter(Boolean).join(" · ");

  return (
    <div className="group flex items-stretch pl-4 transition-colors hover:bg-surface-sunk/40 [&:first-child>[data-sep]]:border-t-0">
      <Link href={`/txn/${row.id}`} tabIndex={-1} aria-hidden className="flex items-center pr-3">
        <CategoryTile name={txnIconName(row.type, row.categoryPath, row.item)} />
      </Link>

      <div data-sep className="flex min-w-0 flex-1 items-center gap-1 border-t border-rule pr-4 md:pr-2">
        <Link href={`/txn/${row.id}`} className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3 py-2">
          <div className="min-w-0 flex-1">
            <div className="truncate text-[16px] leading-snug">{label}</div>
            {meta ? <div className="truncate text-[13px] leading-snug text-fg-muted">{meta}</div> : null}
            {row.note ? (
              <div className="truncate text-[13px] italic leading-snug text-fg-muted">{row.note}</div>
            ) : null}
            {row.tagNames && row.tagNames.length > 0 ? (
              <div className="mt-1 flex flex-wrap gap-1">
                {row.tagNames.map((name) => (
                  <span
                    key={name}
                    className="rounded-full bg-surface-sunk px-2 py-0.5 text-[11px] leading-none text-fg-muted"
                  >
                    #{name}
                  </span>
                ))}
              </div>
            ) : null}
          </div>

          <span
            className={clsx(
              "tnum shrink-0 whitespace-nowrap text-right text-[16px]",
              tone === "in" && "text-in",
              tone === "neutral" && "text-fg-muted",
            )}
          >
            <Sensitive>
              {formatRsSigned(row.amount, tone === "in")}
            </Sensitive>
          </span>
        </Link>

        {/* Desktop only: on phones the row is too narrow, delete lives on the entry page. */}
        {confirming ? (
          <div className="hidden shrink-0 flex-col items-end gap-1 md:flex">
            <div className="flex items-center gap-1">
              <form action={deleteFormAction}>
                <input type="hidden" name="id" value={row.id} />
                <input type="hidden" name="redirectTo" value={redirectTo} />
                <DeleteConfirmSubmit />
              </form>
              <button
                type="button"
                aria-label="Cancel delete"
                onClick={() => setConfirming(false)}
                className="flex size-10 items-center justify-center rounded-full text-fg-faint transition-colors hover:bg-surface-sunk hover:text-fg"
              >
                <X size={15} strokeWidth={2} aria-hidden />
              </button>
            </div>
            {deleteState.error ? (
              <p className="t-label max-w-40 text-right text-out">{deleteState.error}</p>
            ) : null}
          </div>
        ) : (
          <button
            type="button"
            aria-label="Delete entry"
            onClick={() => setConfirming(true)}
            className="hidden size-10 shrink-0 items-center justify-center rounded-full text-fg-faint/70 md:flex transition-colors hover:bg-out/10 hover:text-out"
          >
            <Trash2 size={15} strokeWidth={1.75} aria-hidden />
          </button>
        )}
      </div>
    </div>
  );
}

function DeleteConfirmSubmit() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-label="Confirm delete"
      className="flex size-10 items-center justify-center rounded-full bg-out text-white transition-opacity hover:opacity-90 disabled:opacity-50"
    >
      {pending ? (
        <Loader2 size={14} strokeWidth={2} className="animate-spin" aria-hidden />
      ) : (
        <Check size={14} strokeWidth={2.5} aria-hidden />
      )}
    </button>
  );
}
