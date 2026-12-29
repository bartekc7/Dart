"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useLeague, usePlayerColors } from "@/components/league/LeagueProvider";
import { accentBackground } from "@/lib/colors";
import { currentPlayer, remainingFor, winnerName } from "@/lib/game/engine";
import { eliminationOf, isElimination } from "@/lib/game/elimination";
import { gameTitle, MODES } from "@/lib/game/modes";
import { isSniper, sniperFieldName, sniperOf } from "@/lib/game/sniper";
import { useSeenFinished, useStoredGame } from "@/lib/game/storage";
import { isTurkish, turkishOf, type TurkishGame } from "@/lib/game/turkish";
import { useLiveGames } from "@/components/duel/DuelProvider";
import type { LiveGame } from "@/lib/server/league";
import { isCollecting, lobbyStatus } from "@/lib/live/lobby";

/** Baner „Trwa gra” / „Twoja kolej” / „Koniec gry” na ekranie startowym. */
export function LiveBanners({ myId }: { myId: string }) {
  // Szybko, gdy ktoś właśnie gra; w przeciwnym razie rzadziej (zob. DuelProvider).
  const loaded = useLiveGames();
  const [localGame] = useStoredGame();
  const [seen] = useSeenFinished();
  const { state, refresh } = useLeague();
  const inTournament = state.status === "ready" && !!state.data.tournament;
  const games = loaded ?? [];

  // Gdy czyjaś gra się skończy, odśwież ranking.
  const finished = games
    .filter((g) => g.finished)
    .map((g) => g.id)
    .join(",");
  const known = useRef<string | null>(null);
  useEffect(() => {
    if (loaded === null) return;
    if (known.current !== null && known.current !== finished) refresh();
    known.current = finished;
  }, [finished, loaded, refresh]);

  // Jeden baner: trwająca gra, a gdy żadnej nie ma, tylko ostatnia zakończona
  // (starsze są w „Twoje ostatnie gry”).
  // Wynik meczu trwającego turnieju widać w banerze turnieju i w drabince.
  // Gry liczone na tym telefonie pomijamy, bo ich wyniki widać na ekranie gry.
  const mine = (g: LiveGame) => g.id === localGame?.id;
  const playing = games.filter((g) => !g.finished && !mine(g));
  const lastFinished = games.find((g) => g.finished && !(inTournament && g.state.tournament));
  const showFinished = lastFinished && !mine(lastFinished) && !seen.includes(lastFinished.id);
  const visible = playing.length > 0 ? playing : showFinished ? [lastFinished] : [];
  if (visible.length === 0) return null;

  return (
    <div className="flex flex-col gap-2">
      {visible.map((g) => (
        <Banner key={g.id} game={g} myId={myId} />
      ))}
    </div>
  );
}

/** „numer 7, ♥ 8” rzucającego. */
function turkishPart(state: TurkishGame): string | null {
  const t = turkishOf(state);
  return t.current ? `numer ${t.numbers.get(t.current)}, ♥ ${t.lives.get(t.current)}` : null;
}

function Banner({ game, myId }: { game: LiveGame; myId: string }) {
  const colorOf = usePlayerColors();
  const href = `/na-zywo/${encodeURIComponent(game.id)}`;
  const { state } = game;
  const title = gameTitle(state.mode, state.settings.target);
  const elim = isElimination(state) ? eliminationOf(state) : null;
  const part = elim
    ? elim.playoff ? "dogrywka" : `runda ${elim.round}`
    : isSniper(state) ? `celuje: ${sniperFieldName(sniperOf(state).field)}`
    : isTurkish(state) ? turkishPart(state) : null;

  if (game.finished) {
    const winner = winnerName(state);
    return (
      <Link href={href} className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-3 ring-1 ring-cream">
        <span className="text-2xl" aria-hidden>
          🏁
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Koniec gry</span>
          <span className="block truncate text-sm text-muted">Wygrywa {winner}</span>
        </span>
        <span className="text-sm font-semibold text-muted">Wyniki ›</span>
      </Link>
    );
  }

  const ids = state.players.map((p) => p.id);
  if (isCollecting(game.lobby, ids, state.turns.length)) {
    const waiting = state.players.filter((p) => lobbyStatus(game.lobby, p.id) === "waiting");
    const invited = waiting.some((p) => p.id === myId);
    return (
      <Link
        href={href}
        className={`flex items-center gap-3 rounded-2xl px-4 py-3 ${invited ? "bg-green text-white" : "bg-surface ring-1 ring-line active:bg-surface-2"}`}
      >
        <span className="text-2xl" aria-hidden>
          {invited ? "✋" : "⏳"}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{invited ? "Zaproszenie do gry" : state.mode ? `Zbieramy graczy: ${title}` : `Zbieramy graczy do ${state.settings.target}`}</span>
          <span className={`block truncate text-sm ${invited ? "opacity-90" : "text-muted"}`}>
            {invited
              ? `${title} – potwierdź udział`
              : waiting.length
                ? `Czekamy na: ${waiting.map((p) => p.name).join(", ")}`
                : "Zaraz start"}
          </span>
        </span>
        <span className={`text-sm font-semibold ${invited ? "opacity-90" : "text-muted"}`}>{invited ? "Odpowiedz ›" : "Podgląd ›"}</span>
      </Link>
    );
  }

  const player = currentPlayer(state);
  if (player?.id === myId) {
    return (
      <Link
        href={href}
        className="flex items-center gap-3 rounded-2xl px-4 py-3 text-white"
        style={accentBackground(colorOf(myId))}
      >
        <span className="text-3xl" aria-hidden>
          🎯
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xl font-bold">Twoja kolej!</span>
          <span className="block text-sm opacity-90">
            {state.mode && part ? `${MODES[state.mode].name}, ${part}` : <>Zostało <strong className="text-base">{remainingFor(state, myId)}</strong></>}
          </span>
        </span>
        <span className="text-sm font-semibold opacity-90">Podgląd ›</span>
      </Link>
    );
  }

  return (
    <Link
      href={href}
      className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-3 ring-1 ring-line active:bg-surface-2"
    >
      <span className="relative flex size-3 shrink-0" aria-hidden>
        <span
          className="absolute inline-flex size-full animate-ping rounded-full opacity-60"
          style={{ backgroundColor: colorOf(player?.id) }}
        />
        <span className="relative inline-flex size-3 rounded-full" style={{ backgroundColor: colorOf(player?.id) }} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{state.mode ? `Trwa ${MODES[state.mode].name}` : `Trwa gra do ${state.settings.target}`}</span>
        <span className="block truncate text-sm text-muted">
          {player ? `Rzuca ${player.name}, ${part ?? `zostało ${remainingFor(state, player.id)}`}` : "Gra się kończy"}
        </span>
      </span>
      <span className="text-sm font-semibold text-muted">Podgląd ›</span>
    </Link>
  );
}
