"use client";

import Link from "next/link";
import { useFormState, useFormStatus } from "react-dom";
import { CircleAlert, Loader2 } from "lucide-react";
import { loginAction, type LoginResult } from "@/actions/auth";
import { ThemeToggle } from "@/components/ThemeToggle";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import { AppIcon } from "@/components/AppIcon";

export default function LoginPage() {
  const [state, formAction] = useFormState<LoginResult, FormData>(loginAction, {});

  return (
    <main className="flex min-h-screen flex-col bg-surface-lift px-4">
      <div
        className="flex justify-end"
        style={{ paddingTop: "calc(env(safe-area-inset-top) + 12px)" }}
      >
        <ThemeToggle />
      </div>

      <div className="flex flex-1 flex-col justify-center pb-16">
        <div className="mx-auto w-full max-w-sm">
          <div className="anim-rise mb-10 flex flex-col items-center text-center">
            <AppIcon size={88} />
            <h1 className="mt-5 text-[30px] font-semibold">Khata</h1>
            <p className="mt-1.5 max-w-[340px] text-[17px] leading-snug text-fg-muted">
              Bolo ya likho. Hisaab khud ban jata hai.
            </p>
          </div>

          <form action={formAction} className="flex flex-col gap-4">
            <div className="overflow-hidden rounded-chip bg-surface">
              <Field id="email" label="Email" type="email" autoComplete="email" placeholder="you@example.com" />
              <Field
                id="password"
                label="Password"
                type="password"
                autoComplete="current-password"
                placeholder="Required"
                divider
              />
            </div>

            {state.error ? (
              <div className="flex items-start gap-2 px-1">
                <CircleAlert size={15} strokeWidth={2} className="mt-0.5 shrink-0 text-out" aria-hidden />
                <p className="t-label text-out">{state.error}</p>
              </div>
            ) : null}

            <SubmitButton />
          </form>

          <div className="my-6 flex items-center gap-3 px-4 text-[13px] text-fg-muted">
            <div className="h-px flex-1 bg-rule" />
            or
            <div className="h-px flex-1 bg-rule" />
          </div>

          <GoogleSignInButton />

          <Link
            href="/welcome"
            className="mx-auto mt-6 flex h-10 w-fit items-center px-3 text-[13px] text-fg-muted transition-colors duration-150 hover:text-fg"
          >
            About Khata
          </Link>
        </div>
      </div>
    </main>
  );
}

function Field({
  id,
  label,
  type,
  autoComplete,
  placeholder,
  divider,
}: {
  id: string;
  label: string;
  type: string;
  autoComplete: string;
  placeholder: string;
  divider?: boolean;
}) {
  return (
    <div className="pl-4">
      <div className={`flex min-h-[50px] items-center ${divider ? "border-t border-rule" : ""}`}>
      <label htmlFor={id} className="w-[92px] shrink-0 text-[17px]">
        {label}
      </label>
      <input
        id={id}
        name={id}
        type={type}
        required
        autoComplete={autoComplete}
        placeholder={placeholder}
        className="h-[50px] min-w-0 flex-1 bg-transparent pr-4 text-[17px] text-fg outline-none placeholder:text-chevron"
      />
      </div>
    </div>
  );
}

function SubmitButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="flex h-[50px] items-center justify-center gap-2 rounded-chip bg-accent text-[17px] font-semibold text-on-accent transition-transform duration-150 active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100"
    >
      {pending ? (
        <>
          <Loader2 size={17} strokeWidth={2} className="animate-spin" aria-hidden />
          Signing in…
        </>
      ) : (
        "Sign in"
      )}
    </button>
  );
}
