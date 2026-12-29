"use client";

import { useLeague, useMemberName } from "@/components/league/LeagueProvider";
import { LoadError, Loading } from "@/components/league/StatusScreens";
import { ButtonLink } from "@/components/ui/Button";
import { isGameOver } from "@/lib/game/engine";
import { useStoredGame } from "@/lib/game/storage";
import { isTurkish } from "@/lib/game/turkish";
import { publishLive } from "@/lib/live/publish";
import { endingSeason } from "@/lib/game/gala";
import { useEffect } from "react";
import { AchievementToasts } from "@/components/achievements/AchievementToasts";
import { useGameAchievements, useGameRecords } from "@/components/achievements/useAchievements";
import { LobbyView } from "./LobbyView";
import { PlayView } from "./PlayView";
import { ResultsView } from "./ResultsView";
import { SeasonLocked } from "./SeasonLocked";
import { SetupView } from "./SetupView";
import { TurkishPlayView } from "./TurkishPlayView";

export function GameScreen() {
  const [game, setGame] = useStoredGame();
  const { state } = useLeague();
  // Osiągnięcia zdobyte w tej grze: dymek w trakcie i licznik przy graczu.
  const earned = useGameAchievements(game);
  const records = useGameRecords(game);
  const memberName = useMemberName();

  // Każda zmiana (seria, cofnięcie, koniec) trafia do podglądu u pozostałych graczy.
  // Gra czekająca na potwierdzenia wysyła skład sama (LobbyView), z obsługą błędów.
  useEffect(() => {
    if (game && !game.waiting) publishLive(game);
  }, [game]);

  // Po rozstrzygnięciu sezonu (ostatni dzień od 16:00) nie zaczynamy nowej gry (trwającą można dokończyć).
  const notStarted = !game || game.waiting || (!!game.tournament && game.turns.length === 0);
  if (game !== undefined && notStarted && endingSeason(new Date())) return <SeasonLocked game={game} onChange={setGame} />;

  // Najpierw wybrani gracze potwierdzają udział na swoich telefonach.
  if (game?.waiting) return <LobbyView game={game} onChange={setGame} />;

  // Trwająca gra działa też bez sieci – liga potrzebna dopiero przy zapisie wyniku.
  if (game && !isGameOver(game))
    return (
      <>
        {isTurkish(game) ? <TurkishPlayView game={game} onChange={setGame} /> : <PlayView game={game} onChange={setGame} earned={earned} />}
        <AchievementToasts
          earned={earned}
          records={records}
          nameOf={(id) => game.players.find((p) => p.id === id)?.name ?? ""}
          holderName={memberName}
        />
      </>
    );
  if (game === undefined || state.status === "loading") return <Loading />;
  if (state.status === "error") return <LoadError {...state} />;
  if (!state.data.me) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <p className="text-muted">Najpierw załóż ligę albo dołącz do niej.</p>
        <ButtonLink href="/" className="max-w-xs">
          Wróć na start
        </ButtonLink>
      </div>
    );
  }
  if (!game) return <SetupView members={state.data.members} inactive={state.data.inactive} myId={state.data.me.member.id} onStart={setGame} />;
  return <ResultsView game={game} onChange={setGame} />;
}
