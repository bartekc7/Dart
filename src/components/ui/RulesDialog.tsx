"use client";

import { Button } from "@/components/ui/Button";

/** Okno z zasadami (treningi i podgląd gry); zamyka je przycisk albo dotknięcie tła. */
export function RulesDialog({
  icon,
  title,
  rules,
  button = "Rozumiem",
  onClose,
}: {
  icon: string;
  title: string;
  rules: string[];
  button?: string;
  onClose: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rules-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center"
      onClick={onClose}
    >
      <div
        className="ach-toast max-h-full w-full max-w-md overflow-y-auto rounded-3xl bg-surface p-5 shadow-2xl ring-1 ring-line"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-4xl">{icon}</p>
        <h2 id="rules-title" className="mt-2 text-2xl font-bold">
          {title}
        </h2>
        <div className="mt-3 flex flex-col gap-3 text-[1.05rem] leading-relaxed">
          {rules.map((r) => (
            <p key={r}>{r}</p>
          ))}
        </div>
        <Button className="mt-5" onClick={onClose}>
          {button}
        </Button>
      </div>
    </div>
  );
}
