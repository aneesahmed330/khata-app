import { redirect } from "next/navigation";
import { TopBar } from "@/components/TopBar";
import { getSession } from "@/lib/auth";
import { forUser } from "@/lib/scope";
import { NewInvestmentForm } from "@/components/NewInvestmentForm";

export const dynamic = "force-dynamic";

export default async function NewInvestmentPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const scope = await forUser(session.userId);
  const accounts = await scope.accounts.find({ archived: { $ne: true } }).toArray();

  return (
    <>
      <TopBar className="mx-auto max-w-2xl" back={{ href: "/investments", label: "Investments" }} title={"Add investment"} />

      <main className="mx-auto max-w-2xl pb-6">
        {accounts.length === 0 ? (
          <p className="t-body text-fg-muted">Add an account first — investing needs a funding account.</p>
        ) : (
          <NewInvestmentForm accounts={accounts.map((a) => ({ id: a._id.toHexString(), name: a.name }))} />
        )}
      </main>
    </>
  );
}
