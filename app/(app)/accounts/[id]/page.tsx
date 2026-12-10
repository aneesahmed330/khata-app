import { notFound, redirect } from "next/navigation";
import { TopBar } from "@/components/TopBar";
import { ObjectId } from "mongodb";
import { getSession } from "@/lib/auth";
import { forUser } from "@/lib/scope";
import { AccountDetail, type AccountDetailData } from "@/components/AccountDetail";

export const dynamic = "force-dynamic";

const BLOCKED: Record<string, string> = {
  "has-transactions":
    "This account still has entries pointing at it, so it can't be deleted. Archive it instead.",
};

export default async function AccountPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { e?: string };
}) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!ObjectId.isValid(params.id)) notFound();

  const scope = await forUser(session.userId);
  const accountId = new ObjectId(params.id);
  const account = await scope.accounts.findOne({ _id: accountId });
  if (!account) notFound();

  const transactionCount = await scope.transactions.countDocuments({
    $or: [{ account_id: accountId }, { to_account_id: accountId }],
    deleted_at: { $exists: false },
  } as never);

  const data: AccountDetailData = {
    id: account._id.toHexString(),
    name: account.name,
    type: account.type,
    balance: account.balance,
    archived: account.archived,
    hideBalance: account.hide_balance ?? false,
    excludeFromTotal: account.exclude_from_total ?? false,
    transactionCount,
    createdOn: account.created_at.toLocaleDateString("en-GB", {
      month: "short",
      year: "numeric",
    }),
  };

  return (
    <>
      <TopBar className="mx-auto max-w-2xl" back={{ href: "/", label: "Home" }} title={account.name} />

      <main className="mx-auto max-w-2xl pb-6">
        <AccountDetail
          account={data}
          blockedReason={searchParams.e ? BLOCKED[searchParams.e] : undefined}
        />
      </main>
    </>
  );
}
