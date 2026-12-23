"use client";

import { useEffect, useRef, useState } from "react";
import { PlayerDot } from "@/components/ui/PlayerDot";
import { seriesDarts, seriesLog, type SeriesEntry } from "@/lib/game/series";
import type { GameState } from "@/lib/game/types";

/** Ile serii widać od razu; resztę rozwija „Pokaż wcześniejsze”. */
const FIRST = 5;
/** Jak długo świeżo wpisana seria świeci na zielono. */
const FRESH_MS = 10_000;

/**
 * Wpisane serie w podglądzie gry: gracz sprawdza, czy telefon liczący dobrze
 * wpisał jego rzuty. Domyślnie „Twoje”, przełącznik „Wszystkie” pokazuje serie
 * wszystkich graczy. Kto nie gra, widzi od razu wszystkie, bez przełącznika.
 */
export function SeriesList({
  state,
  myId,
  colorOf,
  iconOf,
}: {
  state: GameState;
  myId: string;
  colorOf: (id: string) => string;
  iconOf: (id: string) => string | null;
}) {
  const playing = state.players.some((p) => p.id === myId);
  const [tab, setTab] = useState<"mine" | "all">(playing ? "mine" : "all");
  const [expanded, setExpanded] = useState(false);
  const log = seriesLog(state);
  const fresh = useFreshSeries(log.find((e) => e.playerId === myId));

  if (log.length === 0) return null;
  const mine = playing && tab === "mine";
  const list = mine ? log.filter((e) => e.playerId === myId) : log;
  const shown = expanded ? list : list.slice(0, FIRST);

  return (
    <section aria-label="Wpisane serie" className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">
          {mine ? "Twoje serie" : "Serie w grze"}
        </h2>
        {playing && (
          <div role="tablist" className="flex gap-0.5 rounded-full bg-surface-2 p-0.5 ring-1 ring-line">
            {(
              [
                ["mine", "Twoje"],
                ["all", "Wszystkie"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => {
                  setTab(key);
                  setExpanded(false);
                }}
                className={`rounded-full px-3 py-1 text-sm font-semibold ${tab === key ? "bg-ink text-board" : "text-muted"}`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {list.length === 0 ? (
        <p className="rounded-xl bg-surface px-3 py-3 text-center text-muted ring-1 ring-line">
          Nie masz jeszcze wpisanej serii.
        </p>
      ) : (
        <ol className="flex flex-col gap-1.5">
          {shown.map((e) => (
            <SeriesRow
              key={e.index}
              entry={e}
              lead={
                mine ? (
                  <span className="w-6 shrink-0 text-sm font-bold text-muted">{e.nr}.</span>
                ) : (
                  <PlayerDot color={colorOf(e.playerId)} icon={iconOf(e.playerId)} big />
                )
              }
              who={mine ? null : state.players.find((p) => p.id === e.playerId)?.name ?? ""}
              me={!mine && e.playerId === myId}
              fresh={mine && fresh === e.index}
            />
          ))}
        </ol>
      )}

      {!expanded && list.length > FIRST && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="w-full rounded-xl border border-dashed border-line py-2 text-sm font-semibold text-muted active:bg-surface-2"
        >
          Pokaż wcześniejsze ({list.length - FIRST})
        </button>
      )}
    </section>
  );
}

function SeriesRow({
  entry,
  lead,
  who,
  me,
  fresh,
}: {
  entry: SeriesEntry;
  lead: React.ReactNode;
  who: string | null;
  me: boolean;
  fresh: boolean;
}) {
  const { turn, left, place, part } = entry;
  const darts = seriesDarts(turn);
  const label = who ? `${who}: ` : `Seria ${entry.nr}: `;
  return (
    <li
      aria-label={`${label}${darts ? darts.join(", ") + ", " : ""}${turn.scored} pkt${turn.bust ? ", za dużo" : `, ${part ?? `zostało ${left}`}`}`}
      className={`flex min-h-12 items-center gap-2.5 rounded-xl px-3 py-1.5 ring-1 transition-colors duration-700 ${
        fresh ? "bg-green/15 ring-2 ring-green" : "bg-surface ring-line"
      } ${me ? "shadow-[inset_3px_0_0_var(--c-cream)]" : ""}`}
    >
      {lead}
      <span className="flex min-w-0 flex-1 flex-wrap gap-1">
        {darts ? (
          darts.map((d, i) => (
            <span
              key={i}
              className={`min-w-10 rounded-lg bg-surface-2 px-2 py-0.5 text-center font-mono text-base font-bold ${d === "✕" ? "text-muted" : ""}`}
            >
              {d}
            </span>
          ))
        ) : (
          <span className="text-sm text-muted">suma serii</span>
        )}
      </span>
      <span className="shrink-0 text-right leading-tight">
        <b className={`block font-mono text-lg tabular-nums ${turn.bust ? "text-red line-through" : ""}`}>
          {turn.bust || part || turn.scored === 0 ? turn.scored : `−${turn.scored}`}
        </b>
        <small className={`text-xs ${turn.bust ? "text-red" : "text-muted"}`}>
          {turn.bust ? "za dużo – nie liczy się" : place ? `🎯 kończy – ${place}. miejsce` : (part ?? `zostało ${left}`)}
          {fresh && <span className="ml-1 rounded bg-green px-1.5 text-[11px] font-bold text-white">nowa</span>}
          {me && <span className="ml-1 rounded bg-green px-1.5 text-[11px] font-bold text-white">Ty</span>}
        </small>
      </span>
    </li>
  );
}

/**
 * Indeks mojej serii wpisanej przed chwilą (świeci ok. 10 s) albo null.
 * Serie zastane przy otwarciu podglądu nie świecą.
 */
function useFreshSeries(latest: SeriesEntry | undefined): number | null {
  const sig = latest ? `${latest.index}:${latest.turn.scored}:${latest.turn.fields?.join(",") ?? ""}` : "";
  const seen = useRef<{ sig: string; index: number } | null>(null);
  const [fresh, setFresh] = useState<number | null>(null);
  useEffect(() => {
    const prev = seen.current;
    seen.current = { sig, index: latest?.index ?? -1 };
    // Nowa albo poprawiona seria – ale nie ta, która wróciła po cofnięciu.
    const show = prev !== null && prev.sig !== sig && latest !== undefined && latest.index >= prev.index;
    const t = setTimeout(() => setFresh(show ? latest.index : null), 0);
    const off = show ? setTimeout(() => setFresh(null), FRESH_MS) : undefined;
    return () => {
      clearTimeout(t);
      clearTimeout(off);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  return fresh;
}
