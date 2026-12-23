"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { MEDALS } from "@/components/game/FinalStandings";
import { useOrderRows, usePlayerColors, usePlayerIcons } from "@/components/league/LeagueProvider";
import { Button, ButtonLink } from "@/components/ui/Button";
import { FormError } from "@/components/ui/Field";
import { PlayerDot } from "@/components/ui/PlayerDot";
import { api, type ApiError } from "@/lib/api";
import { bracketPlaces, isReady, nextMatch, type Bracket, type BracketMatch, type Slot } from "@/lib/game/bracket";
import { createMatch, isGameOver } from "@/lib/game/engine";
import { orderPlayers } from "@/lib/game/order";
import { useStoredGame } from "@/lib/game/storage";
import { publishLobby } from "@/lib/live/publish";
import type { Tournament } from "@/lib/server/tournaments";

/** Drabinka runda po rundzie. Mecz liczy telefon, na którym ktoś dotknie „Rozegraj mecz”. */
export function BracketView({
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
        <Button variant={mine ? "primary" : "secondary"} className="min-h-12 flex-1 text-base" disabled={starting || playing} onClick={() => void start(m)}>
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

  return (
    <>
      <p className="-mt-2 text-center text-sm text-muted">
        {t.players.length} graczy · mecze do {t.target} · poza rankingiem
      </p>
      {bracket.champion && <Podium t={t} bracket={bracket} myId={myId} />}
      {playing && !t.live.some((l) => l.gameId === game.id) && <p className="text-center text-sm text-muted">Najpierw dokończ grę, którą liczy ten telefon.</p>}
      <FormError message={error} />
      {bracket.rounds.map((r) => (
        <section key={r.name}>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted">{r.name}</h2>
          <ol className="flex flex-col gap-2">
            {r.matches.map((m) => (
              <li key={m.no} className="flex flex-col gap-2 rounded-2xl bg-surface p-3 ring-1 ring-line">
                <p className="-mb-1 text-xs text-muted">Mecz {m.no}</p>
                <div className="flex flex-col gap-1">
                  <Side slot={m.a} match={m} nameOf={nameOf} myId={myId} />
                  <Side slot={m.b} match={m} nameOf={nameOf} myId={myId} />
                </div>
                {actions(m)}
              </li>
            ))}
            {r.bye && (
              <li className="rounded-2xl border border-dashed border-line p-3">
                <Side slot={r.bye} nameOf={nameOf} myId={myId} />
                <p className="mt-1 text-sm text-muted">🃏 Dzika Karta, przechodzi bez meczu</p>
              </li>
            )}
          </ol>
        </section>
      ))}
    </>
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

/** Koniec turnieju: miejsca wszystkich graczy. */
function Podium({ t, bracket, myId }: { t: Tournament; bracket: Bracket; myId: string }) {
  const places = bracketPlaces(bracket);
  const champion = t.players.find((p) => p.id === bracket.champion)?.name;
  return (
    <section className="rounded-3xl bg-surface-2 px-4 py-4 ring-1 ring-cream">
      <h2 className="text-center text-2xl font-bold">🏆 {bracket.champion === myId ? "Wygrywasz turniej!" : `Turniej wygrywa ${champion}!`}</h2>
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
    </section>
  );
}
