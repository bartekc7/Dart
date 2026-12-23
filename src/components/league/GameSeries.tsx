"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import type { GameSeries } from "@/lib/game/series";

/** Przebieg gry: serie każdego gracza (id gracza → serie). */
export type Series = Record<string, GameSeries[]>;

/** Rozwijanie przebiegu gry (historia i mecze turnieju). Serie pobieramy dopiero po pierwszym dotknięciu. */
export function useGameSeries(gameId: string) {
  const [open, setOpen] = useState(false);
  const [series, setSeries] = useState<Series | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setOpen(!open);
    if (open || series) return;
    setError(null);
    try {
      setSeries((await api<{ series: Series }>(`/api/games/${encodeURIComponent(gameId)}`)).series);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const label = !open ? "Zobacz serie ›" : series || error ? "Zwiń" : "Wczytuję…";
  return { open, shown: open ? series : null, error, label, toggle };
}

/** Objaśnienie oznaczeń, tylko tych, które są w tej grze. */
export function SeriesNote({ series }: { series: Series }) {
  const all = Object.values(series).flat();
  return (
    <p className="mt-2.5 text-xs text-muted empty:hidden">
      {[
        all.length === 0 && "Ta gra nie ma zapisanych serii.",
        all.some((s) => s.bust) && "Przekreślone: za dużo, nie liczy się.",
        all.some((s) => s.playoff) && "Przerywana ramka: dogrywka.",
      ]
        .filter(Boolean)
        .join(" ")}
    </p>
  );
}

/** Serie gracza po kolei. */
export function SeriesLine({ list = [], className = "" }: { list?: GameSeries[]; className?: string }) {
  if (list.length === 0) return null;
  return (
    <ol aria-label="Serie" className={`mt-1 flex flex-wrap gap-1 text-ink ${className}`}>
      {list.map((s, i) => (
        <li
          key={i}
          className={`min-w-9 rounded-lg border px-1.5 text-center font-mono text-sm tabular-nums ${
            s.playoff ? "border-dashed border-muted" : "border-transparent bg-surface-2"
          } ${s.bust ? "text-red line-through" : ""}`}
        >
          {s.scored}
          {(s.bust || s.playoff) && <span className="sr-only">{s.bust ? " za dużo" : " dogrywka"}</span>}
        </li>
      ))}
    </ol>
  );
}
