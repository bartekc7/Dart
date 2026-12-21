"use client";

import { seasonLabel, seasonMonths } from "@/lib/game/seasons";

export type Scope = "season" | "all";

/** Przełącznik Sezon / Wszystkie nad statystykami (domyślnie bieżący sezon). */
export function ScopeToggle({
  scope,
  onChange,
  season,
}: {
  scope: Scope;
  onChange: (s: Scope) => void;
  season: { key: string; name?: string };
}) {
  const options: { value: Scope; label: string }[] = [
    { value: "season", label: "Sezon" },
    { value: "all", label: "Wszystkie" },
  ];
  return (
    <div className="flex flex-col gap-1.5">
      <div role="group" aria-label="Zakres statystyk" className="grid grid-cols-2 gap-1 rounded-2xl bg-surface p-1 ring-1 ring-line">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={scope === o.value}
            onClick={() => onChange(o.value)}
            className={`rounded-xl py-2 text-sm font-semibold ${scope === o.value ? "bg-ink text-board" : "text-muted"}`}
          >
            {o.label}
          </button>
        ))}
      </div>
      <p className="text-center text-xs text-muted">
        {scope === "season"
          ? `${seasonLabel(season.key, season.name)} · ${seasonMonths(season.key)}`
          : "Wszystkie gry ligowe od początku"}
      </p>
    </div>
  );
}

/** Pusty sezon (np. tuż po 1 stycznia): komunikat z przejściem do „Wszystkie”. */
export function EmptySeason({ onAll }: { onAll: () => void }) {
  return (
    <div className="rounded-2xl border border-dashed border-line p-4 text-center text-sm text-muted">
      <p>Brak gier w tym sezonie.</p>
      <button type="button" onClick={onAll} className="mt-2 font-semibold text-ink underline underline-offset-4">
        Pokaż wszystkie gry ›
      </button>
    </div>
  );
}
