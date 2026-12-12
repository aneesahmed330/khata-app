import Link from "next/link";
import { LogOut, Wallet, FolderTree, HandCoins, TrendingUp, Moon, ChevronRight } from "lucide-react";
import { IconTile, NEUTRAL } from "@/components/IconTile";
import { Avatar } from "@/components/BottomNav";
import { getSession } from "@/lib/auth";
import { forUser } from "@/lib/scope";
import { getDb } from "@/lib/db";
import { logoutAction } from "@/actions/auth";
import { TopBar } from "@/components/TopBar";
import { ThemeToggle, ThemeStateLabel } from "@/components/ThemeToggle";
import { HideBalancesToggle } from "@/components/HideBalancesToggle";
import { NetWorthPrefsToggle } from "@/components/NetWorthPrefsToggle";
import { AccentPicker } from "@/components/AccentPicker";
import { TextSizePicker } from "@/components/TextSizePicker";
import { Sensitive } from "@/components/Sensitive";
import { formatPKRWhole } from "@/lib/format";
import type { UserDoc } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await getSession();
  if (!session) return null;

  const scope = await forUser(session.userId);
  const db = await getDb();
  const [accounts, categoryCount, people, user] = await Promise.all([
    scope.accounts.find({ archived: { $ne: true } }).toArray(),
    scope.categories.countDocuments({}),
    scope.people.countDocuments({}),
    db.collection<UserDoc>("users").findOne({ _id: scope.userId }),
  ]);

  // Same rule as the dashboard's net worth — an account the user has taken out
  // of their total must not quietly reappear in a different total.
  const counted = accounts.filter((a) => !a.exclude_from_total);
  const totalBalance = counted.reduce((sum, a) => sum + a.balance, 0);
  const excludedCount = accounts.length - counted.length;

  return (
    <>
      <TopBar title="Settings" />
      <main className="grid items-start gap-6 pb-6 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-6">
          <section>
            <h2 className="px-4 pb-1.5 text-[13px] text-fg-muted">Account</h2>
            <div className="flex items-center gap-3.5 rounded-chip bg-surface-lift px-4 py-3.5">
              <Avatar name={user?.name || session.email} avatar={user?.avatar} size={56} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[20px] font-semibold">{user?.name || session.email.split("@")[0]}</div>
                <div className="truncate text-[15px] text-fg-muted">{session.email}</div>
              </div>
            </div>
          </section>

          <section>
            <div className="overflow-hidden rounded-chip bg-surface-lift [&>*+*_[data-sep]]:border-t">
              <StatRow
                tile={{ icon: Wallet, color: NEUTRAL }}
                label="Accounts"
                value={
                  <>
                    {accounts.length} · <Sensitive>Rs {formatPKRWhole(totalBalance)}</Sensitive>
                  </>
                }
                note={excludedCount > 0 ? `${excludedCount} not counted toward net worth` : undefined}
              />
              <NavRow href="/loans" tile={{ icon: HandCoins, color: NEUTRAL }} label="Loans" value={`${people} ${people === 1 ? "person" : "people"}`} />
              <NavRow href="/investments" tile={{ icon: TrendingUp, color: NEUTRAL }} label="Investments" />
              <StatRow tile={{ icon: FolderTree, color: NEUTRAL }} label="Categories" value={String(categoryCount)} />
            </div>
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          {/* One list, one visual language — Theme, privacy and the net-worth
              switches used to each sit in their own separate bordered box under
              their own header, which read as three disconnected settings pages
              stacked together rather than one. A single divide-y container
              (matching Overview's own rows) reads as one coherent screen; a
              <Fragment> from NetWorthPrefsToggle still lines up in the same
              divide-y sequence since it adds no DOM wrapper of its own. */}
          <section>
            <h2 className="px-4 pb-1.5 text-[13px] text-fg-muted">Preferences</h2>
            <div className="divide-y divide-rule overflow-hidden rounded-chip bg-surface-lift">
              <div className="flex min-h-[52px] items-center gap-3 px-4 py-2.5">
                <IconTile spec={{ icon: Moon, color: NEUTRAL }} size={32} />
                <div className="min-w-0 flex-1">
                  <div className="t-body">Appearance</div>
                  <div className="t-label text-fg-muted">
                    <ThemeStateLabel />
                  </div>
                </div>
                <ThemeToggle />
              </div>
              <AccentPicker />
              <TextSizePicker />
              <HideBalancesToggle />
              <NetWorthPrefsToggle
                loansInitial={user?.count_loans_in_net_worth ?? true}
                investmentsInitial={user?.count_investments_in_net_worth ?? true}
              />
            </div>
          </section>

          <section>
            <form action={logoutAction}>
              <button
                type="submit"
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-chip bg-surface-lift px-4 text-[16px] text-out transition-colors duration-200 hover:bg-surface-sunk/40 active:scale-[0.99]"
              >
                <LogOut size={17} strokeWidth={2} aria-hidden />
                Log out
              </button>
            </form>
          </section>
        </div>
      </main>
    </>
  );
}

type Tile = { icon: typeof Wallet; color: string };

function StatRow({
  tile,
  label,
  value,
  note,
}: {
  tile: Tile;
  label: string;
  value: React.ReactNode;
  /** Full-width second line, e.g. "N not counted toward net worth". */
  note?: string;
}) {
  return (
    <div className="flex items-stretch gap-3 pl-4">
      <span className="flex items-center">
        <IconTile spec={tile} size={32} />
      </span>
      <div data-sep className="flex min-h-[52px] min-w-0 flex-1 flex-col justify-center border-rule py-2 pr-4">
        <div className="flex items-center gap-3">
          <span className="t-body flex-1 truncate">{label}</span>
          <span className="tnum shrink-0 whitespace-nowrap text-[16px] text-fg-muted">{value}</span>
        </div>
        {note ? <div className="text-[13px] text-fg-muted">{note}</div> : null}
      </div>
    </div>
  );
}

function NavRow({ href, tile, label, value }: { href: string; tile: Tile; label: string; value?: string }) {
  return (
    <Link href={href} className="flex items-stretch gap-3 pl-4 transition-colors hover:bg-surface-sunk/40">
      <span className="flex items-center">
        <IconTile spec={tile} size={32} />
      </span>
      <span data-sep className="flex min-h-[52px] min-w-0 flex-1 items-center gap-2 border-rule pr-3">
        <span className="t-body flex-1 truncate">{label}</span>
        {value ? <span className="tnum text-[16px] text-fg-muted">{value}</span> : null}
        <ChevronRight size={16} strokeWidth={2.5} className="shrink-0 text-chevron" aria-hidden />
      </span>
    </Link>
  );
}
