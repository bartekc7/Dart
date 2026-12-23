"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { MEDALS } from "@/components/game/FinalStandings";
import { useOrderRows, usePlayerColors, usePlayerIcons } from "@/components/league/LeagueProvider";
import { SeriesLine, SeriesNote, useGameSeries } from "@/components/league/GameSeries";
import { Button, ButtonLink } from "@/components/ui/Button";
import { FormError } from "@/components/ui/Field";
import { PlayerDot } from "@/components/ui/PlayerDot";
import { api, type ApiError } from "@/lib/api";
import { isReady, nextMatch, type Bracket, type BracketMatch, type BracketRound, type Slot } from "@/lib/game/bracket";
import { createMatch, isGameOver } from "@/lib/game/engine";
import { roundRobinTable } from "@/lib/game/roundRobin";
import { finalPlaces, TOURNAMENT_KINDS } from "@/lib/game/tournament";
import { orderPlayers } from "@/lib/game/order";
import { useStoredGame } from "@/lib/game/storage";
import { publishLobby } from "@/lib/live/publish";
import type { Tournament } from "@/lib/server/tournaments";

/** Mecze turnieju runda po rundzie, a w „Każdy z każdym” także tabela. Mecz liczy telefon, na którym ktoś dotknie „Rozegraj mecz”. */
export function MatchesView({
  t,
  bracket,
  myId,
  canManage,
  isOrganizer,
  busy,
  onWalkover,
  onChanged,
}: {
  t: Tournament;
  bracket: Bracket;
  myId: string;
  canManage: boolean;
  isOrganizer: boolean;
  busy: boolean;
  onWalkover: (match: number, winner: string) => Promise<boolean>;
  onChanged: () => void;
}) {
  const router = useRouter();
  const rows = useOrderRows();
  const [game, setGame] = useStoredGame();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [walkoverOf, setWalkoverOf] = useState<number | null>(null);
  const [undoOf, setUndoOf] = useState<number | null>(null);
  const nameOf = (id: string) => t.players.find((p) => p.id === id)?.name ?? "";
  // Ten telefon liczy już inną grę – mecz by ją nadpisał.
  const playing = !!game && !isGameOver(game);

  async function start(m: BracketMatch) {
    setStarting(true);
    setError(null);
    // Zaczyna osoba niżej w rankingu.
    const order = orderPlayers([m.a.player!, m.b.player!], rows, "reverse");
    const match = createMatch(order.map((id) => ({ id, name: nameOf(id) })), t.target, { id: t.id, no: m.no });
    try {
      await publishLobby(match);
      setGame(match);
      router.push("/gra");
    } catch (e) {
      setError((e as ApiError).message);
      onChanged();
    }
    // Next trzyma ten ekran w pamięci, więc po powrocie z meczu przycisk ma znów działać.
    setStarting(false);
  }

  /** Cofnięty wynik: mecz wraca do rozegrania. */
  async function undoResult(gameId: string) {
    setUndoOf(null);
    setError(null);
    try {
      await api(`/api/games/${encodeURIComponent(gameId)}`, { method: "DELETE" });
    } catch (e) {
      setError((e as ApiError).message);
    }
    onChanged();
  }

  function actions(m: BracketMatch) {
    const live = t.live.find((l) => l.no === m.no);
    if (live && !m.winner)
      return (
        <ButtonLink href={live.gameId === game?.id ? "/gra" : `/na-zywo/${encodeURIComponent(live.gameId)}`} variant="secondary" className="min-h-12 text-base">
          {live.gameId === game?.id ? "Wróć do meczu" : "Mecz trwa, podgląd ›"}
        </ButtonLink>
      );
    const result = t.results.find((r) => r.no === m.no);
    if (result) {
      const next = nextMatch(bracket, m.no);
      const locked = next && (next.winner || t.live.some((l) => l.no === next.no));
      const canUndo = !locked && (isOrganizer || (result.walkover && canManage));
      if (!result.walkover && !canUndo) return null;
      if (undoOf === m.no)
        return (
          <div className="flex flex-col gap-2 rounded-xl bg-surface-2 p-3">
            <p className="text-sm">Cofnąć wynik? Mecz wróci do rozegrania.</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" className="min-h-12 text-base" onClick={() => setUndoOf(null)}>
                Nie
              </Button>
              <Button className="min-h-12 text-base" onClick={() => void undoResult(result.gameId)}>
                Cofnij
              </Button>
            </div>
          </div>
        );
      return (
        <p className="-mt-2 -mb-2 flex min-h-8 items-center justify-between px-1 text-sm text-muted">
          {result.walkover && "Walkower"}
          {canUndo && (
            <button type="button" onClick={() => setUndoOf(m.no)} className="ml-auto min-h-11 px-2">
              ↶ Cofnij wynik
            </button>
          )}
        </p>
      );
    }
    if (!isReady(m)) return null;
    if (walkoverOf === m.no)
      return (
        <div className="flex flex-col gap-2 rounded-xl bg-surface-2 p-3">
          <p className="text-sm">Kto przechodzi dalej bez meczu?</p>
          <div className="grid grid-cols-2 gap-2">
            {[m.a, m.b].map((s) => (
              <Button
                key={s.player}
                variant="secondary"
                className="min-h-12 text-base"
                disabled={busy}
                onClick={async () => {
                  if (await onWalkover(m.no, s.player!)) setWalkoverOf(null);
                }}
              >
                <span className="truncate">{nameOf(s.player!)}</span>
              </Button>
            ))}
          </div>
          <button type="button" onClick={() => setWalkoverOf(null)} className="min-h-11 text-sm text-muted">
            Anuluj
          </button>
        </div>
      );
    const mine = m.a.player === myId || m.b.player === myId;
    return (
      <div className="flex gap-2">
        <Button variant={mine ? "primary" : "secondary"} className="min-h-12 flex-1 px-2! text-base whitespace-nowrap" disabled={starting || playing} onClick={() => void start(m)}>
          🎯 Rozegraj mecz
        </Button>
        {canManage && (
          <button type="button" onClick={() => setWalkoverOf(m.no)} className="min-h-12 shrink-0 px-2 text-sm text-muted underline-offset-2 hover:underline">
            Walkower
          </button>
        )}
      </div>
    );
  }

  const rounds = (list: BracketRound[]) =>
    list.map((r) => (
      <section key={r.name}>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted">{r.name}</h2>
        <ol className="flex flex-col gap-2">
          {r.matches.map((m) => {
            const result = t.results.find((x) => x.no === m.no);
            if (result && !result.walkover)
              return (
                <PlayedMatch key={result.gameId} m={m} gameId={result.gameId} title={t.kind === "bracket" ? `Mecz ${m.no}` : null} nameOf={nameOf} myId={myId} confirming={undoOf === m.no}>
                  {actions(m)}
                </PlayedMatch>
              );
            return (
              <li key={m.no} className="flex flex-col gap-2 rounded-2xl bg-surface p-3 ring-1 ring-line">
                {t.kind === "bracket" && <p className="-mb-1 text-xs text-muted">Mecz {m.no}</p>}
                <div className="flex flex-col gap-1">
                  <Side slot={m.a} match={m} nameOf={nameOf} myId={myId} />
                  <Side slot={m.b} match={m} nameOf={nameOf} myId={myId} />
                </div>
                {actions(m)}
              </li>
            );
          })}
          {r.bye && (
            <li className="rounded-2xl border border-dashed border-line p-3">
              <Side slot={r.bye} nameOf={nameOf} myId={myId} />
              <p className="mt-1 text-sm text-muted">🃏 Dzika Karta, przechodzi bez meczu</p>
            </li>
          )}
        </ol>
      </section>
    ));

  return (
    <>
      <p className="-mt-2 text-center text-sm text-muted">
        {TOURNAMENT_KINDS[t.kind].name} · mecze do {t.target} · poza rankingiem
      </p>
      {t.status === "finished" && <Podium t={t} myId={myId} />}
      {t.kind === "roundrobin" && <Table t={t} schedule={bracket} />}
      {playing && !t.live.some((l) => l.gameId === game.id) && <p className="text-center text-sm text-muted">Najpierw dokończ grę, którą liczy ten telefon.</p>}
      <FormError message={error} />
      {t.kind === "bracket" ? rounds(bracket.rounds) : <RoundRobinRounds rounds={bracket.rounds} render={rounds} />}
    </>
  );
}

/** Rozegrany mecz: po dotknięciu serie obu graczy. `children` – cofanie wyniku. */
function PlayedMatch({
  m,
  gameId,
  title,
  nameOf,
  myId,
  confirming,
  children,
}: {
  m: BracketMatch;
  gameId: string;
  title: string | null;
  nameOf: (id: string) => string;
  myId: string;
  confirming: boolean;
  children: ReactNode;
}) {
  const { open, shown, error, label, toggle } = useGameSeries(gameId);
  return (
    // Jak w historii gier: dotknąć można całej karty.
    <li onClick={toggle} className="cursor-pointer rounded-2xl bg-surface p-3 pb-1 ring-1 ring-line">
      {title && <p className="mb-1 text-xs text-muted">{title}</p>}
      <div className="flex flex-col gap-1">
        {[m.a, m.b].map((slot) => (
          <div key={slot.player}>
            <Side slot={slot} match={m} nameOf={nameOf} myId={myId} />
            {shown && <SeriesLine list={shown[slot.player!]} className="pl-7" />}
          </div>
        ))}
      </div>
      {shown && <SeriesNote series={shown} />}
      {open && error && <p className="mt-2 text-sm text-red">{error}</p>}
      <div className="flex flex-wrap items-center justify-between text-sm text-muted">
        <button type="button" aria-expanded={open} className="min-h-11 pr-4">
          {label}
        </button>
        <div onClick={(e) => e.stopPropagation()} className={`cursor-default ${confirming ? "mb-2 basis-full text-ink" : ""}`}>
          {children}
        </div>
      </div>
    </li>
  );
}

/** Jedna strona meczu: gracz albo „Zwycięzca pary …”, dopóki mecz się nie skończył. */
function Side({ slot, match, nameOf, myId }: { slot: Slot; match?: BracketMatch; nameOf: (id: string) => string; myId: string }) {
  const colorOf = usePlayerColors();
  const iconOf = usePlayerIcons();
  if (!slot.player) return <p className="flex min-h-8 items-center text-muted">Zwycięzca meczu {slot.from}</p>;
  const lost = match?.winner && match.winner !== slot.player;
  const won = match?.winner === slot.player;
  return (
    <p className={`flex min-h-8 items-center gap-2 text-lg ${lost ? "text-muted line-through decoration-1" : won ? "font-bold" : "font-medium"}`}>
      <PlayerDot color={colorOf(slot.player)} icon={iconOf(slot.player)} />
      <span className="min-w-0 flex-1 truncate">
        {nameOf(slot.player)}
        {slot.player === myId && <span className="font-normal text-muted"> (Ty)</span>}
      </span>
      {won && (
        <span className="text-green" aria-label="wygrywa">
          ✓
        </span>
      )}
    </p>
  );
}

/** „Każdy z każdym”: najpierw mecze do rozegrania, a rozegrane zwinięte pod nimi. */
function RoundRobinRounds({ rounds, render }: { rounds: BracketRound[]; render: (list: BracketRound[]) => ReactNode }) {
  const pick = (done: boolean) => rounds.map((r) => ({ ...r, matches: r.matches.filter((m) => (m.winner !== null) === done) })).filter((r) => r.matches.length > 0);
  const played = pick(true);
  const count = played.reduce((n, r) => n + r.matches.length, 0);
  return (
    <>
      {render(pick(false))}
      {count > 0 && (
        <details>
          <summary className="flex min-h-12 cursor-pointer items-center justify-center rounded-2xl border border-line font-semibold text-muted">Rozegrane mecze ({count})</summary>
          <div className="mt-4 flex flex-col gap-4">{render(played)}</div>
        </details>
      )}
    </>
  );
}

const decimal = new Intl.NumberFormat("pl-PL", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Tabela „Każdy z każdym”, po każdym meczu aktualna. */
function Table({ t, schedule }: { t: Tournament; schedule: Bracket }) {
  const colorOf = usePlayerColors();
  const iconOf = usePlayerIcons();
  const rows = roundRobinTable(t.players.map((p) => p.id), schedule, t.results.flatMap((r) => r.scores));
  return (
    <table className="w-full overflow-hidden rounded-2xl bg-surface ring-1 ring-line">
      <thead className="text-xs text-muted">
        <tr>
          <th className="w-9" aria-label="Miejsce" />
          <th className="py-2 text-left font-medium">Gracz</th>
          <th className="px-2 text-right font-medium">Wygrane</th>
          <th className="px-2 text-right font-medium">Mecze</th>
          <th className="pr-3 pl-2 text-right font-medium">Śr.</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id} className="h-11 border-t border-line">
            <td className="pl-2 text-center font-mono text-sm text-muted">{r.place}.</td>
            <td className="w-full max-w-0">
              <span className="flex items-center gap-2">
                <PlayerDot color={colorOf(r.id)} icon={iconOf(r.id)} />
                <span className="truncate font-medium">{t.players.find((p) => p.id === r.id)?.name}</span>
              </span>
            </td>
            <td className="px-2 text-right font-mono text-lg font-bold">{r.wins}</td>
            <td className="px-2 text-right font-mono text-muted">{r.wins + r.losses}</td>
            <td className="pr-3 pl-2 text-right font-mono text-muted">{r.average === null ? "–" : decimal.format(r.average)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Koniec turnieju: zwycięzca, a w drabince także miejsca wszystkich (w „Każdy z każdym” są w tabeli). */
function Podium({ t, myId }: { t: Tournament; myId: string }) {
  const places = finalPlaces(t.kind, t.players.map((p) => p.id), t.results);
  const winners = t.players.filter((p) => places.get(p.id) === 1);
  const title =
    winners.length > 1 ? `Remis: ${winners.map((p) => p.name).join(", ")}` : winners[0]?.id === myId ? "Wygrywasz turniej!" : `Turniej wygrywa ${winners[0]?.name}!`;
  return (
    <section className="rounded-3xl bg-surface-2 px-4 py-4 ring-1 ring-cream">
      <h2 className="text-center text-2xl font-bold">🏆 {title}</h2>
      {t.kind === "bracket" && (
        <ol className="mt-3 flex flex-col gap-1">
          {[...t.players]
            .sort((a, b) => places.get(a.id)! - places.get(b.id)!)
            .map((p) => {
              const place = places.get(p.id)!;
              return (
                <li key={p.id} className="flex items-center gap-2">
                  <span className="w-7 text-center">{MEDALS[place - 1] ?? <span className="font-mono text-sm text-muted">{place}.</span>}</span>
                  <span className="truncate">{p.name}</span>
                </li>
              );
            })}
        </ol>
      )}
    </section>
  );
}
