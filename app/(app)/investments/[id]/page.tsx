import { notFound, redirect } from "next/navigation";
import { TopBar } from "@/components/TopBar";
import { ObjectId } from "mongodb";
import { getSession } from "@/lib/auth";
import { forUser } from "@/lib/scope";
import { HoldingDetail, type HoldingDetailData, type HoldingTxnRow } from "@/components/HoldingDetail";
import type { InvestmentType } from "@/lib/types";

export const dynamic = "force-dynamic";

const TYPE_LABEL: Record<InvestmentType, string> = {
  stock: "Stock",
  mutual_fund: "Mutual fund",
  gold: "Gold",
  crypto: "Crypto",
  real_estate: "Real estate",
  other: "Other",
};

export default async function HoldingPage({ params }: { params: { id: string } }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!ObjectId.isValid(params.id)) notFound();

  const scope = await forUser(session.userId);
  const holding = await scope.holdings.findOne({ _id: new ObjectId(params.id) });
  if (!holding) notFound();

  const [accounts, txns] = await Promise.all([
    scope.accounts.find({ archived: { $ne: true } }).toArray(),
    scope.transactions
      .find({ holding_id: holding._id, deleted_at: { $exists: false } }, { sort: { date: -1 } })
      .toArray(),
  ]);

  const accountsById = new Map(accounts.map((a) => [a._id.toHexString(), a] as const));

  const data: HoldingDetailData = {
    id: holding._id.toHexString(),
    name: holding.name,
    symbol: holding.symbol,
    type: holding.type,
    typeLabel: TYPE_LABEL[holding.type],
    quantity: holding.quantity,
    quantityUnit: holding.quantity_unit,
    investedTotal: holding.invested_total,
    currentValue: holding.current_value,
    currentValueUpdatedAt: holding.current_value_updated_at?.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
    }),
    dividendsReceived: holding.dividends_received,
    hideValue: holding.hide_value ?? false,
    excludeFromTotal: holding.exclude_from_total ?? false,
    status: holding.status,
  };

  const rows: HoldingTxnRow[] = txns
    .filter((t) => t.type === "investment_buy" || t.type === "investment_sell" || t.type === "dividend")
    .map((t) => ({
      id: t._id.toHexString(),
      kind: t.type as HoldingTxnRow["kind"],
      amount: t.amount,
      quantityDelta: t.quantity_delta,
      accountName: t.account_id ? accountsById.get(t.account_id.toHexString())?.name : undefined,
      date: t.date.toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
    }));

  return (
    <>
      <TopBar className="mx-auto max-w-2xl" back={{ href: "/investments", label: "Investments" }} title={holding.name} />

      <main className="mx-auto max-w-2xl pb-6">
        <HoldingDetail
          holding={data}
          accounts={accounts.map((a) => ({ id: a._id.toHexString(), name: a.name }))}
          transactions={rows}
        />
      </main>
    </>
  );
}
