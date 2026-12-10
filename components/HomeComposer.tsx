"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Mic, Plus } from "lucide-react";

/** Home's always-visible entry bar. It doesn't parse anything itself — it hands
 *  the text (or a voice request) to /add, which runs the normal parse/confirm flow. */
export function HomeComposer() {
  const router = useRouter();
  const [text, setText] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const t = text.trim();
        router.push(t ? `/add?text=${encodeURIComponent(t)}` : "/add");
      }}
      className="flex h-[52px] items-center gap-2.5 rounded-chip bg-surface-lift pl-4 pr-1.5 ring-1 ring-rule transition-shadow focus-within:ring-2 focus-within:ring-accent"
    >
      <Plus
        size={18}
        strokeWidth={2.4}
        className="shrink-0 text-accent-text"
        aria-hidden
      />
      <input
        ref={inputRef}
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label="New entry"
        placeholder="Petrol 2000 meezan card se… type an entry"
        className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-fg outline-none placeholder:text-fg-faint"
      />
      <kbd className="hidden shrink-0 rounded-md px-1.5 py-0.5 font-sans text-[12px] text-fg-muted ring-1 ring-rule lg:inline">
        Ctrl K
      </kbd>
      <button
        type="button"
        aria-label="Speak an entry"
        onClick={() => router.push("/add?voice=1")}
        className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent transition-transform active:scale-95"
      >
        <Mic size={16} strokeWidth={2.4} aria-hidden />
      </button>
    </form>
  );
}
