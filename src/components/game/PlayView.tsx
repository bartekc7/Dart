"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  applyTurn,
  canEndEarly,
  checkout,
  currentPlayer,
  gameStart,
  DARTS_PER_TURN,
  dartName,
  endGame,
  finishedAt,
  finishOrder,
  formatCheckout,
  formatTurnDarts,
  isValidDart,
  lastTurnOf,
  placeOf,
  playerStats,
  remainingFor,
  undoLastTurn,
} from "@/lib/game/engine";
import type { GameState } from "@/lib/game/types";
import type { Achievement } from "@/lib/game/achievements";
import { AchCount } from "@/components/achievements/AchBadge";
import { useEntryMode, usePlayerColors, usePlayerIcons } from "@/components/league/LeagueProvider";
import { PlayerDot } from "@/components/ui/PlayerDot";
import { accentBackground, activeRowStyle } from "@/lib/colors";
import { useWakeLock } from "@/lib/useWakeLock";
import { useVoice, useVoiceInput, useVoiceOffGame } from "@/lib/game/storage";
import { useSpeechSupported } from "@/lib/voice/listen";
import type { VoiceDart } from "@/lib/game/voice";
import { say } from "@/lib/speech";
import { removeLive } from "@/lib/live/publish";
import { DartPad, NO_DARTS, type PendingDarts, type SavedSeries } from "./DartPad";
import { Keypad } from "./Keypad";
import { VoiceEntry } from "./VoiceEntry";
import { SinceFinish } from "./SinceFinish";
import { GameClock } from "./GameClock";
import { useNow } from "@/lib/useNow";

const MEDALS = ["🥇", "🥈", "🥉"];
/** Do komunikatu głosowego: „kończy na drugim miejscu”. */
const ORDINALS = ["pierwszym", "drugim", "trzecim", "czwartym", "piątym", "szóstym", "siódmym", "ósmym", "dziewiątym", "dziesiątym"];

type Feedback = { text: string; bust: boolean } | null;

export function PlayView({
  game,
  onChange,
  earned,
}: {
  game: GameState;
  onChange: (g: GameState | null) => void;
  /** Osiągnięcia zdobyte w tej grze (licznik 🏆 przy graczu). */
  earned?: Record<string, Achievement[]> | null;
}) {
  const [input, setInput] = useState("");
  const [feedback, setFeedback] = useState<Feedback>(null);
  const mode = useEntryMode();
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const router = useRouter();
  const colorOf = usePlayerColors();
  const iconOf = usePlayerIcons();
  // Telefon leży przy tablicy: ekran nie gaśnie między seriami.
  useWakeLock();
  const [voice] = useVoice();
  // Wpisywanie głosem (Opcje); „⌨️ Ręcznie” wyłącza je do końca tej gry.
  const [voiceInput] = useVoiceInput();
  const [voiceOffGame, setVoiceOffGame] = useVoiceOffGame();
  const canListen = useSpeechSupported();
  const gameKey = game.id ?? "gra";
  const voiceOn = voiceInput && canListen && voiceOffGame !== gameKey;
  // Rzutki wpisane w bieżącej serii (tryb „każda rzutka osobno”).
  const [pending, setPending] = useState<PendingDarts>(NO_DARTS);
  // Seria zapisana przed chwilą – widoczna w okienkach rzutek do pierwszej rzutki następnego gracza.
  const [saved, setSaved] = useState<SavedSeries | null>(null);
  // Zmiana klucza czyści pole wpisywania rzutki po „Cofnij”.
  const [padKey, setPadKey] = useState(0);
  // Pierwsza rzutka gry w trybie rzutek (wcześniejsza niż zapis pierwszej serii).
  const [firstDartAt, setFirstDartAt] = useState<number | null>(null);
  // Licznik przy graczach, którzy skończyli, tyka tylko wtedy, gdy ktoś już skończył.
  const now = useNow(finishOrder(game).length > 0);

  const player = currentPlayer(game)!;
  const remaining = remainingFor(game, player.id);
  const darts = mode === "darts" ? pending.darts : [];
  // Podpowiedź, jak skończyć równo rzutkami, które zostały w tej serii.
  const hint = checkout(remaining - darts.reduce((a, b) => a + b, 0), DARTS_PER_TURN - darts.length);
  const canUndo = game.turns.length > 0 || darts.length > 0;

  function submit(score: number, darts?: number[], fields?: string[]) {
    const next = applyTurn(game, score, darts, fields, { startedAt: firstDartAt ?? undefined });
    const turn = next.turns.at(-1)!;
    const place = placeOf(next, player.id);
    const shown = darts && darts.length > 1 ? `${formatTurnDarts(darts, fields)} = ${score}` : String(score);
    setFeedback(
      turn.bust
        ? { text: `${player.name}: ${shown} – za dużo, nie liczy się`, bust: true }
        : place
          ? { text: `${player.name} kończy na ${place}. miejscu! 🎯`, bust: false }
          : { text: `${player.name}: ${darts && darts.length > 1 ? shown : `+${shown}`}, zostało ${remainingFor(next, player.id)}`, bust: false },
    );
    if (voice) {
      const nextPlayer = currentPlayer(next);
      const first = turn.bust
        ? `${player.name}, za dużo.`
        : place
          ? `${player.name} kończy na ${ORDINALS[place - 1] ?? `${place}.`} miejscu!`
          : `${player.name}, zostało ${remainingFor(next, player.id)}.`;
      say(nextPlayer ? `${first} Teraz rzuca ${nextPlayer.name}.` : `${first} Koniec gry.`);
    }
    // Krótkie potwierdzenie dotykiem (Android; iPhone nie obsługuje wibracji w przeglądarce).
    vibrate(turn.bust ? [70, 50, 70] : place ? [30, 40, 120] : 15);
    setInput("");
    setPending(NO_DARTS);
    setSaved(darts?.length ? { darts, labels: fields?.length === darts.length ? fields : darts.map(dartName), total: score, bust: turn.bust } : null);
    onChange(next);
  }

  /** Rzutki z głosu (już potwierdzone): dopisane do wpisanych ręcznie; pełna seria od razu się zapisuje. */
  function voiceDarts(said: VoiceDart[]) {
    const all = [...pending.darts, ...said.map((d) => d.value)];
    const labels = [...pending.labels, ...said.map((d) => d.field)];
    const sum = all.reduce((a, b) => a + b, 0);
    setSaved(null);
    if (all.length >= DARTS_PER_TURN || sum >= remaining) submit(sum, all, labels);
    else setPending({ darts: all, labels });
  }

  /** Anuluje grę całkiem: nie trafia do rankingu, znika z podglądu u innych. */
  function cancelGame() {
    removeLive(game.id);
    onChange(null);
    router.push("/");
  }

  function finishNow() {
    setConfirmEnd(false);
    if (!canEndEarly(game)) return;
    vibrate([30, 40, 120]);
    onChange(endGame(game));
  }

  /**
   * Jedno dotknięcie cofa ostatnią rzecz: w trybie rzutek ostatnią rzutkę
   * (także z poprzedniej serii – wraca ona z pozostałymi rzutkami),
   * w trybie sumy ostatnią serię.
   */
  function undo() {
    setInput("");
    setPadKey((k) => k + 1);
    setSaved(null);
    vibrate(15);
    if (darts.length) {
      setFeedback({ text: `Cofnięto rzutkę ${pending.labels.at(-1)}`, bust: false });
      setPending({ darts: darts.slice(0, -1), labels: pending.labels.slice(0, -1) });
      return;
    }
    const last = game.turns.at(-1);
    if (!last) return;
    const who = game.players.find((p) => p.id === last.playerId)?.name;
    if (mode === "darts" && last.darts && last.darts.length > 1) {
      // Cofnięta pierwsza seria wraca z rzutkami – początek gry zostaje ten sam.
      if (game.turns.length === 1) setFirstDartAt(game.startedAt ?? null);
      const labels = last.fields?.length === last.darts.length ? last.fields : last.darts.map(dartName);
      setPending({ darts: last.darts.slice(0, -1), labels: labels.slice(0, -1) });
      setFeedback({ text: `Cofnięto rzutkę ${labels.at(-1)} (${who})`, bust: false });
    } else {
      setPending(NO_DARTS);
      setFeedback({ text: `Cofnięto serię: ${who} ${last.scored}`, bust: false });
    }
    onChange(undoLastTurn(game));
  }

  return (
    <main className="screen-fit wide mx-auto flex w-full max-w-xl flex-col gap-3 land:max-w-none land:grid land:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] land:grid-rows-[auto_minmax(0,1fr)] land:gap-x-8 land:gap-y-4">
      {/* Najważniejsze: kto rzuca i ile mu zostało. */}
      <section
        className="shrink-0 rounded-3xl px-3 pt-2 pb-2.5 text-center text-white transition-[background-image] duration-300"
        style={accentBackground(colorOf(player.id))}
      >
        <div className="flex items-center justify-between">
          <Link
            href="/"
            aria-label="Wróć na start"
            className="flex size-10 items-center justify-center rounded-full bg-black/20 text-2xl"
          >
            ‹
          </Link>
          <div className="flex min-w-0 flex-col items-center px-2 leading-tight">
            <p className="max-w-full truncate text-lg">
              Rzuca <span className="font-bold">{player.name}</span>
            </p>
            <GameClock start={gameStart(game) ?? firstDartAt} className="text-2xl leading-none max-[380px]:text-xl land:text-3xl" />
          </div>
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            aria-label={darts.length || (mode === "darts" && game.turns.at(-1)?.darts) ? "Cofnij ostatnią rzutkę" : "Cofnij ostatnią serię"}
            className="h-11 shrink-0 whitespace-nowrap rounded-full bg-white/25 px-4 text-base font-bold ring-1 ring-white/40 transition active:scale-95 disabled:opacity-40 max-[380px]:px-3"
          >
            ↶ Cofnij
          </button>
        </div>
        <p className="text-6xl leading-tight font-bold tabular-nums max-[380px]:text-5xl [@media(min-width:48rem)_and_(min-height:36rem)]:text-8xl">{remaining}</p>
        {/* Podpowiedź zakończenia zastępuje podpis „zostało”, żeby nie zabierać miejsca. */}
        {hint ? (
          <p className="mx-auto w-fit rounded-full bg-white/20 px-3 font-mono text-lg leading-snug font-bold land:text-2xl">
            <span className="font-sans text-sm font-semibold opacity-90">🎯 kończ: </span>
            {formatCheckout(hint)}
          </p>
        ) : (
          !feedback && (
            <p className="mt-1 text-sm uppercase tracking-wider opacity-90">
              zostało · gra do {game.settings.target}
            </p>
          )
        )}
        {feedback && (
          <p role="status" className="mx-auto mt-1 w-fit rounded-full bg-black/25 px-3 py-0.5 text-sm font-medium">
            {feedback.bust ? "✋ " : feedback.text.endsWith("🎯") ? "" : feedback.text.startsWith("Cofnięto") ? "↶ " : "✓ "}
            {feedback.text}
          </p>
        )}
      </section>

      <ol
        aria-label="Wyniki"
        className={`-mx-0.5 grid min-h-0 flex-1 content-start gap-1.5 overflow-y-auto p-0.5 land:col-start-1 land:gap-2 ${game.players.length > 3 ? "grid-cols-2" : "grid-cols-1"}`}
      >
        {game.players.map((p) => {
          const active = p.id === player.id;
          const place = placeOf(game, p.id);
          const last = lastTurnOf(game, p.id);
          const left = remainingFor(game, p.id);
          const stats = playerStats(game, p.id);
          // Blisko końca: brakuje tyle, ile da się trafić jedną rzutką.
          const close = !place && left > 0 && isValidDart(left);
          return (
            <li
              key={p.id}
              aria-current={active || undefined}
              className={`flex min-w-0 items-center gap-2 rounded-xl px-3 py-1 land:py-2 ${
                active ? "" : place ? "bg-surface/50 ring-1 ring-line/50" : close ? "bg-surface ring-2 ring-green/60" : "bg-surface ring-1 ring-line"
              }`}
              style={active ? activeRowStyle(colorOf(p.id)) : undefined}
            >
              <PlayerDot color={colorOf(p.id)} icon={iconOf(p.id)} big={active} />
              <span className="flex min-w-0 flex-1 flex-col leading-tight">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className={`truncate land:text-xl ${active ? "font-bold" : "font-medium"} ${place ? "text-muted" : ""}`}>{p.name}</span>
                  <AchCount n={earned?.[p.id]?.length} />
                </span>
                {place && <SinceFinish at={finishedAt(game, p.id)} now={now} />}
                {!place && last && (
                  <span className="truncate text-xs text-muted land:text-sm">
                    <span className={last.bust ? "text-red line-through" : ""}>
                      {last.darts && last.darts.length > 1 ? formatTurnDarts(last.darts, last.fields) : last.bust ? last.scored : `+${last.scored}`}
                    </span>
                    {" · śr. "}
                    {Math.round(stats.average)}
                  </span>
                )}
              </span>
              {place ? (
                <span className="text-lg font-bold" aria-label={`${place}. miejsce`}>
                  {MEDALS[place - 1] ?? `${place}.`}
                </span>
              ) : (
                <span className="flex items-center gap-1.5">
                  {close && (
                    <span className="rounded-full bg-green/15 px-1.5 text-xs font-bold text-green" title="Może skończyć jedną rzutką">
                      🎯
                    </span>
                  )}
                  <span className="text-right font-mono text-xl font-bold tabular-nums land:text-3xl">{left}</span>
                </span>
              )}
            </li>
          );
        })}
        <li className={`col-span-full grid gap-2 pt-1 ${canEndEarly(game) ? "grid-cols-2" : "grid-cols-1"}`}>
          {canEndEarly(game) && (
            <button
              type="button"
              onClick={() => {
                setConfirmEnd(!confirmEnd);
                setConfirmCancel(false);
              }}
              aria-expanded={confirmEnd}
              className="w-full rounded-xl border border-dashed border-line py-2 text-sm font-semibold text-muted active:bg-surface-2"
            >
              🏁 Zakończ grę teraz
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setConfirmCancel(!confirmCancel);
              setConfirmEnd(false);
            }}
            aria-expanded={confirmCancel}
            className="w-full rounded-xl border border-dashed border-line py-2 text-sm font-semibold text-muted active:bg-surface-2"
          >
            ✕ Anuluj grę
          </button>
        </li>
      </ol>

      {/* Na tablecie i komputerze klawiatura zajmuje prawą kolumnę na całą wysokość. */}
      <div className="shrink-0 land:col-start-2 land:row-span-2 land:row-start-1 land:flex land:min-h-0 land:flex-col">
        {confirmCancel ? (
          <div className="flex flex-col gap-3 rounded-2xl bg-surface-2 p-4 ring-1 ring-line">
            <p className="text-lg font-semibold">Anulować grę?</p>
            <p className="text-muted">Wszystkie serie przepadną, a gra nie trafi do rankingu. Tego nie da się cofnąć.</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmCancel(false)}
                className="min-h-14 rounded-2xl bg-surface text-lg font-semibold ring-1 ring-line"
              >
                Gramy dalej
              </button>
              <button type="button" onClick={cancelGame} className="min-h-14 rounded-2xl bg-red text-lg font-semibold text-white">
                Anuluj grę
              </button>
            </div>
          </div>
        ) : confirmEnd && canEndEarly(game) ? (
          // Potwierdzenie w miejscu klawiatury, żeby zawsze było widać przyciski.
          <div className="flex flex-col gap-3 rounded-2xl bg-surface-2 p-4 ring-1 ring-line">
            <p className="text-lg font-semibold">Zakończyć grę teraz?</p>
            <p className="text-muted">
              Pozostali gracze dostaną miejsca według tego, ile im zostało. Gra trafi do rankingu.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmEnd(false)}
                className="min-h-14 rounded-2xl bg-surface text-lg font-semibold ring-1 ring-line"
              >
                Gramy dalej
              </button>
              <button type="button" onClick={finishNow} className="min-h-14 rounded-2xl bg-green text-lg font-semibold text-white">
                Zakończ
              </button>
            </div>
          </div>
        ) : (
          <>
            {voiceOn ? (
              <VoiceEntry
                key={`${player.id}-${game.turns.length}`}
                mode={mode}
                player={player.name}
                remaining={remaining}
                pending={darts}
                onDarts={(said) => {
                  if (game.turns.length === 0 && firstDartAt === null) setFirstDartAt(Date.now());
                  voiceDarts(said);
                }}
                onScore={(n) => submit(n)}
                onManual={() => setVoiceOffGame(gameKey)}
              />
            ) : (
              voiceInput &&
              canListen &&
              voiceOffGame === gameKey && (
                <button
                  type="button"
                  onClick={() => setVoiceOffGame(null)}
                  className="mb-2 w-full rounded-xl border border-dashed border-line py-1.5 text-sm font-semibold text-muted active:bg-surface-2"
                >
                  🎤 Wróć do wpisywania głosem
                </button>
              )
            )}
            {mode === "darts" ? (
          // key: nowa seria (także po cofnięciu) zaczyna od pustych rzutek.
          <DartPad
            key={`${game.turns.length}-${padKey}`}
            remaining={remaining}
            pending={pending}
            saved={saved}
            onPendingChange={(p) => {
              if (game.turns.length === 0 && p.darts.length > 0 && firstDartAt === null) setFirstDartAt(Date.now());
              setSaved(null);
              setPending(p);
            }}
            onSubmit={submit}
          />
        ) : (
          <Keypad value={input} onChange={setInput} onSubmit={() => submit(Number(input))} remaining={remaining} />
            )}
          </>
        )}
      </div>
    </main>
  );
}

function vibrate(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {}
}
