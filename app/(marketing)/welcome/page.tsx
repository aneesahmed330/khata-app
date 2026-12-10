import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  HandCoins,
  Monitor,
  Receipt,
  Smartphone,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import { AppIcon } from "@/components/AppIcon";
import { ThemeToggle } from "@/components/ThemeToggle";
import { HeroStage } from "@/components/marketing/HeroStage";
import { HomePreview } from "@/components/marketing/HomePreview";
import { AccountsGrid } from "@/components/marketing/AccountsGrid";
import {
  ComposeFragment,
  ReviewFragment,
  SavedFragment,
} from "@/components/marketing/StepFragments";

export const metadata: Metadata = {
  title: "Khata · a khata you can talk to",
  description:
    "Say or type what you spent, earned, lent or moved in Roman Urdu, Urdu or English. Khata writes it to the right account and category, and saves when you confirm.",
};

const wrap = "mx-auto w-full max-w-[1200px] px-5 sm:px-8";
const h2 =
  "text-[28px] font-medium leading-[1.15] tracking-[-0.02em] sm:text-[36px]";
const lead =
  "mt-4 max-w-[34rem] text-[16px] leading-[1.6] text-(--mk-fg2) sm:text-[17px]";
const primaryBtn =
  "inline-flex items-center justify-center rounded-[10px] bg-(--mk-accent) font-medium text-(--mk-on-accent) transition-[background-color,transform] duration-150 hover:bg-(--mk-accent-hover) active:scale-[0.98]";
const secondaryBtn =
  "inline-flex items-center justify-center rounded-[10px] border border-(--mk-line) bg-(--mk-card) font-medium transition-[background-color,transform] duration-150 hover:bg-(--mk-raised) active:scale-[0.98]";

const STEPS = [
  {
    title: "Say it or type it",
    body: "Hold the mic for a voice note or type one line, the way you would tell a friend. Roman Urdu, Urdu or English, or all three in one sentence.",
    fragment: <ComposeFragment />,
  },
  {
    title: "Check what it understood",
    body: "Khata shows the amount, account, category and date it picked. Change any of them before saving. When it cannot tell which account, it asks instead of guessing.",
    fragment: <ReviewFragment />,
  },
  {
    title: "It goes in the ledger",
    body: "The entry is saved under today and the account balance moves with it. Tags it has learned from your past entries are added on their own.",
    fragment: <SavedFragment />,
  },
];

const TRACKS: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: Receipt,
    title: "Expenses",
    body: "By category and sub-category, with your own icons",
  },
  {
    icon: ArrowDownLeft,
    title: "Income",
    body: "Salary, freelance work, anything that comes in",
  },
  {
    icon: ArrowLeftRight,
    title: "Transfers",
    body: "Between your own accounts, so both balances stay right",
  },
  {
    icon: HandCoins,
    title: "Loans",
    body: "Given and taken, with repayments kept per person",
  },
  {
    icon: TrendingUp,
    title: "Investments",
    body: "Stocks, and whether they count in your net worth",
  },
];

const APPS: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: Monitor,
    title: "Web",
    body: "In the browser, on a laptop or a phone",
  },
  {
    icon: Smartphone,
    title: "Android",
    body: "The full app, voice notes included",
  },
  { icon: Smartphone, title: "iPhone", body: "The same app, the same khata" },
];

export default function WelcomePage() {
  return (
    <>
      <header className={`${wrap} flex h-16 items-center gap-6`}>
        <Link
          href="/welcome"
          className="flex h-10 items-center gap-2.5 rounded-[10px]"
        >
          <AppIcon size={28} />
          <span className="text-[17px] font-semibold">Khata</span>
        </Link>
        <nav
          className="hidden flex-1 items-center gap-1 text-[14px] text-(--mk-fg2) md:flex"
          aria-label="Sections"
        >
          {[
            ["#how", "How it works"],
            ["#tracks", "What it tracks"],
            ["#apps", "Apps"],
          ].map(([href, label]) => (
            <a
              key={href}
              href={href}
              className="flex h-10 items-center rounded-[8px] px-3 transition-colors duration-150 hover:text-(--mk-fg)"
            >
              {label}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <ThemeToggle />
          <Link
            href="/login"
            className="hidden h-10 items-center rounded-[8px] px-3 text-[14px] text-(--mk-fg2) transition-colors duration-150 hover:text-(--mk-fg) sm:flex"
          >
            Sign in
          </Link>
          <Link href="/login" className={`${primaryBtn} h-10 px-4 text-[14px]`}>
            Get started
          </Link>
        </div>
      </header>

      <main>
        <section
          className={`${wrap} grid items-center gap-12 pb-16 pt-10 sm:pt-16 lg:min-h-[calc(100svh-64px)] lg:grid-cols-[minmax(0,1fr)_minmax(0,560px)] lg:gap-16 lg:py-12`}
        >
          <div className="mk-rise">
            <h1 className="max-w-[12ch] text-[40px] font-medium leading-[1.05] tracking-[-0.025em] sm:text-[56px] lg:text-[64px] lg:tracking-[-0.03em]">
              A khata you can talk to
            </h1>
            <p className="mt-5 max-w-[34rem] text-[17px] leading-[1.6] text-(--mk-fg2) sm:text-[19px]">
              Bolo ya likho. Say what you spent, earned, lent or moved, in Roman
              Urdu, Urdu or English. Khata writes it to the right account and
              category, and saves it when you say so.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/login"
                className={`${primaryBtn} h-12 px-5 text-[15px]`}
              >
                Get started
              </Link>
              <a
                href="#how"
                className={`${secondaryBtn} h-12 px-5 text-[15px]`}
              >
                How it works
              </a>
            </div>
          </div>
          <div
            className="mk-rise mx-auto w-full max-w-[560px]"
            style={{ "--i": 2 } as React.CSSProperties}
          >
            <HeroStage />
          </div>
        </section>

        <section
          id="how"
          className="border-t border-(--mk-line) py-20 sm:py-28"
        >
          <div className={wrap}>
            <h2 className={h2}>From one sentence to a saved entry</h2>
            <p className={lead}>
              Nothing is written to your khata until you have seen it. Every
              entry passes through the same three steps.
            </p>
            <ol className="mt-12 border-t border-(--mk-line)">
              {STEPS.map((s, i) => (
                <li
                  key={s.title}
                  className="grid gap-6 border-b border-(--mk-line) py-8 last:border-b-0 last:pb-0 md:grid-cols-[48px_minmax(0,1fr)_minmax(0,420px)] md:gap-10 md:py-10"
                >
                  <span className="hidden pt-0.5 text-[15px] text-(--mk-fg3) tnum md:block">
                    {i + 1}
                  </span>
                  <div>
                    <h3 className="text-[20px] font-medium leading-tight">
                      <span className="mr-3 text-(--mk-fg3) tnum md:hidden">
                        {i + 1}
                      </span>
                      {s.title}
                    </h3>
                    <p className="mt-2 max-w-[30rem] text-[15px] leading-[1.6] text-(--mk-fg2)">
                      {s.body}
                    </p>
                  </div>
                  {s.fragment}
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section
          id="tracks"
          className="border-t border-(--mk-line) py-20 sm:py-28"
        >
          <div
            className={`${wrap} grid items-start gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,560px)] lg:gap-16`}
          >
            <div>
              <h2 className={h2}>
                Kharcha, aamdani, udhaar. One khata for all of it
              </h2>
              <ul className="mt-8 border-t border-(--mk-line)">
                {TRACKS.map((t) => (
                  <li
                    key={t.title}
                    className="flex gap-3 border-b border-(--mk-line) py-4"
                  >
                    <t.icon
                      size={18}
                      strokeWidth={1.5}
                      className="mt-0.5 shrink-0 text-(--mk-fg3)"
                      aria-hidden
                    />
                    <div className="min-w-0">
                      <div className="text-[15px] font-medium">{t.title}</div>
                      <div className="mt-0.5 text-[15px] leading-[1.5] text-(--mk-fg2)">
                        {t.body}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="mt-6 max-w-[34rem] text-[15px] leading-[1.6] text-(--mk-fg2)">
                Home shows your pace against last month, your top categories and
                the biggest expense. Insights covers any range, and budgets can
                be set per category.
              </p>
            </div>
            <HomePreview />
          </div>
        </section>

        <section
          id="accounts"
          className="border-t border-(--mk-line) py-20 sm:py-28"
        >
          <div className={wrap}>
            <h2 className={h2}>Knows your banks and wallets</h2>
            <p className={lead}>
              Say &ldquo;meezan card se&rdquo;, &ldquo;jazzcash se bheja&rdquo;
              or &ldquo;cash diya&rdquo; and the entry lands on that account.
              When the bank and the khata disagree, a balance adjustment sets it
              right.
            </p>
            <div className="mt-10">
              <AccountsGrid />
            </div>
          </div>
        </section>

        <section
          id="apps"
          className="border-t border-(--mk-line) py-20 sm:py-28"
        >
          <div
            className={`${wrap} grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,560px)] lg:gap-16`}
          >
            <div>
              <h2 className={h2}>On the web, Android and iPhone</h2>
              <p className={lead}>
                One khata on all three, in light or dark. Sign in with Google or
                email, and hide every balance with one tap when someone is
                looking over your shoulder.
              </p>
            </div>
            <ul className="grid content-start gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-1">
              {APPS.map((a) => (
                <li
                  key={a.title}
                  className="flex items-center gap-3 rounded-[12px] border border-(--mk-line) bg-(--mk-card) p-4"
                >
                  <a.icon
                    size={18}
                    strokeWidth={1.5}
                    className="shrink-0 text-(--mk-fg3)"
                    aria-hidden
                  />
                  <div className="min-w-0">
                    <div className="text-[15px] font-medium">{a.title}</div>
                    <div className="text-[13px] text-(--mk-fg2)">{a.body}</div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="border-t border-(--mk-line) py-20 sm:py-28">
          <div className={`${wrap} flex flex-col items-center text-center`}>
            <h2 className={h2}>Aaj ka hisaab, aaj hi</h2>
            <p className="mt-4 max-w-[30rem] text-[16px] leading-[1.6] text-(--mk-fg2) sm:text-[17px]">
              Sign in with Google or email and say your first entry.
            </p>
            <Link
              href="/login"
              className={`${primaryBtn} mt-8 h-12 px-6 text-[15px]`}
            >
              Get started
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-(--mk-line)">
        <div
          className={`${wrap} flex flex-col gap-4 py-8 sm:flex-row sm:items-center sm:justify-between`}
        >
          <div className="flex items-center gap-2.5">
            <AppIcon size={22} />
            <span className="text-[15px] font-semibold">Khata</span>
            <span className="text-[13px] text-(--mk-fg3)">
              Bolo ya likho. Hisaab khud ban jata hai
            </span>
          </div>
          <Link
            href="/login"
            className="-ml-3 flex h-10 w-fit items-center rounded-[8px] px-3 text-[14px] text-(--mk-fg2) transition-colors duration-150 hover:text-(--mk-fg) sm:ml-0"
          >
            Sign in
          </Link>
        </div>
      </footer>
    </>
  );
}
