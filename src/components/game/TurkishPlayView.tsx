"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { usePlayerColors, usePlayerIcons } from "@/components/league/LeagueProvider";
import { PlayerDot } from "@/components/ui/PlayerDot";
import { accentBackground, activeRowStyle } from "@/lib/colors";
import { gameStart } from "@/lib/game/engine";
import { useVoice } from "@/lib/game/storage";
import { canHit, turkishHit, turkishNext, turkishOf, turkishUndo, type TurkishGame } from "@/lib/game/turkish";
import type { GameState, PlayerId } from "@/lib/game/types";
import { removeLive } from "@/lib/live/publish";
import { say } from "@/lib/speech";
import { useWakeLock } from "@/lib/useWakeLock";
import { GameClock } from "./GameClock";
import { MEDALS } from "./FinalStandings";
import { NumberBadge, TurkishHeadline } from "./TurkishParts";

/** Ekran liczącego w Turkish Tournament: przy każdym graczu −1, −2, −3, na dole leczenie i następny gracz. */
export function TurkishPlayView({ game, onChange }: { game: TurkishGame; onChange: (g: GameState | null) => void }) {
  const [confirmCancel, setConfirmCancel] = useState(false);
  const router = useRouter();
  const colorOf = usePlayerColors();
  const iconOf = usePlayerIcons();
  const [voice] = useVoice();
  useWakeLock();
  const t = turkishOf(game);
  const player = game.players.find((p) => p.id === t.current)!;
  const activeRow = useRef<HTMLLIElement>(null);
  // Przy wielu graczach lista się przewija – rzucający ma być widoczny.
  useEffect(() => {
    activeRow.current?.scrollIntoView({ block: "nearest" });
  }, [t.current]);

  function apply(next: TurkishGame) {
    const after = turkishOf(next);
    const out = game.players.filter((p) => after.lives.get(p.id) === 0 && t.lives.get(p.id) !== 0);
    navigator.vibrate?.(out.length ? [30, 40, 120] : 15);
    if (voice) {
      const nextPlayer = after.current !== t.current ? game.players.find((p) => p.id === after.current) : null;
      const said = [
        ...out.map((p) => `${p.name} odpada.`),
        nextPlayer ? `Teraz rzuca ${nextPlayer.name}, numer ${after.numbers.get(nextPlayer.id)}.` : after.current ? "" : "Koniec gry.",
      ].join(" ");
      if (said.trim()) say(said);
    }
    onChange(next);
  }

  const hit = (to: PlayerId, by: number) => apply(turkishHit(game, to, by));

  function cancelGame() {
    removeLive(game.id);
    onChange(null);
    router.push("/");
  }

  return (
    <main className="screen-fit mx-auto flex w-full max-w-xl flex-col gap-2">
      <section className="shrink-0 rounded-3xl px-3 pt-2 pb-2 text-center text-white" style={accentBackground(colorOf(player.id))}>
        <div className="flex items-center justify-between">
          <Link href="/" aria-label="Wróć na start" className="flex size-10 items-center justify-center rounded-full bg-black/20 text-2xl">
            ‹
          </Link>
          <div className="flex min-w-0 flex-col items-center px-2 leading-tight">
            <p className="max-w-full truncate text-lg">
              Rzuca <span className="font-bold">{player.name}</span>
            </p>
            <GameClock start={gameStart(game)} className="text-xl leading-none" />
          </div>
          <button
            type="button"
            onClick={() => onChange(turkishUndo(game))}
            disabled={!game.turns.length}
            aria-label="Cofnij ostatnie dotknięcie"
            className="h-11 shrink-0 whitespace-nowrap rounded-full bg-white/25 px-4 text-base font-bold ring-1 ring-white/40 transition active:scale-95 disabled:opacity-40 max-[380px]:px-3"
          >
            ↶ Cofnij
          </button>
        </div>
        <TurkishHeadline game={game} t={t} />
      </section>

      <ol aria-label="Gracze" className="-mx-0.5 flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-0.5">
        {game.players.map((p) => {
          const active = p.id === t.current;
          const place = t.places.get(p.id);
          return (
            <li
              key={p.id}
              ref={active ? activeRow : undefined}
              aria-current={active || undefined}
              className={`flex min-h-14 shrink-0 items-center gap-2 rounded-xl py-1 pr-1.5 pl-2 ${
                active ? "" : place ? "opacity-45 grayscale" : "bg-surface ring-1 ring-line"
              }`}
              style={active ? activeRowStyle(colorOf(p.id)) : undefined}
            >
              <NumberBadge n={t.numbers.get(p.id)!} out={t.lives.get(p.id) === 0} />
              <span className="flex min-w-0 flex-1 flex-col leading-tight">
                <span className="flex min-w-0 items-center gap-1.5">
                  <PlayerDot color={colorOf(p.id)} icon={iconOf(p.id)} />
                  <span className={`truncate font-medium ${place ? "text-muted line-through decoration-2" : ""}`}>{p.name}</span>
                </span>
                {!place && (
                  <span className="text-lg font-bold tabular-nums" aria-label={`Życia: ${t.lives.get(p.id)}`}>
                    <span className="text-red">♥</span> {t.lives.get(p.id)}
                  </span>
                )}
              </span>
              {place ? (
                <span className="pr-2 text-lg font-bold" aria-label={`${place}. miejsce`}>
                  {MEDALS[place - 1] ?? `${place}.`}
                </span>
              ) : (
                <span className="flex shrink-0 gap-1.5">
                  {[-1, -2, -3].map((by) => (
                    <button
                      key={by}
                      type="button"
                      onClick={() => hit(p.id, by)}
                      aria-label={`${p.name}: ${by}`}
                      className="h-12 w-12 rounded-xl bg-surface-2 text-lg font-bold ring-1 ring-line transition active:scale-95 active:bg-line max-[380px]:w-11"
                    >
                      −{-by}
                    </button>
                  ))}
                </span>
              )}
            </li>
          );
        })}
        <li className="shrink-0 pt-1">
          <button
            type="button"
            onClick={() => setConfirmCancel(true)}
            className="w-full rounded-xl border border-dashed border-line py-2 text-sm font-semibold text-muted active:bg-surface-2"
          >
            ✕ Anuluj grę
          </button>
        </li>
      </ol>

      {confirmCancel ? (
        <div className="flex shrink-0 flex-col gap-3 rounded-2xl bg-surface-2 p-4 ring-1 ring-line">
          <p className="text-lg font-semibold">Anulować grę?</p>
          <p className="text-muted">Wszystkie serie przepadną. Tego nie da się cofnąć.</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setConfirmCancel(false)} className="min-h-14 rounded-2xl bg-surface text-lg font-semibold ring-1 ring-line">
              Gramy dalej
            </button>
            <button type="button" onClick={cancelGame} className="min-h-14 rounded-2xl bg-red text-lg font-semibold text-white">
              Anuluj grę
            </button>
          </div>
        </div>
      ) : (
        <div className="grid shrink-0 grid-cols-[1fr_1fr_2fr] gap-2">
          {[1, 2].map((by) => (
            <button
              key={by}
              type="button"
              onClick={() => hit(player.id, by)}
              disabled={!canHit(t, player.id, by)}
              aria-label={`Leczenie +${by}`}
              className="min-h-14 rounded-2xl bg-surface-2 text-xl font-bold ring-1 ring-line transition active:scale-95 disabled:opacity-40"
            >
              +{by} <span className="text-red">♥</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => apply(turkishNext(game))}
            className="min-h-14 rounded-2xl bg-green text-lg font-bold text-white transition active:scale-95"
          >
            Następny gracz ›
          </button>
        </div>
      )}
    </main>
  );
}
