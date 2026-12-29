"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useLeague, useOrderMode, useOrderRows } from "@/components/league/LeagueProvider";
import { Button, ButtonLink } from "@/components/ui/Button";
import { api } from "@/lib/api";
import { enoughPlayers, formatDuration, gameDuration, rematch, undoLastTurn, winnerName } from "@/lib/game/engine";
import { endingSeason } from "@/lib/game/gala";
import { orderPlayers } from "@/lib/game/order";
import { pendingGames, type SaveState } from "@/lib/game/pending";
import { gameTitle } from "@/lib/game/modes";
import type { GameState } from "@/lib/game/types";
import { FinalStandings, GameStats } from "./FinalStandings";
import { GameAchievements } from "@/components/achievements/GameAchievements";
import { Snowfall } from "@/components/ui/Snowfall";

const SAVING: SaveState = { status: "saving" };

export function ResultsView({
  game,
  onChange,
}: {
  game: GameState;
  onChange: (g: GameState | null) => void;
}) {
  const { refresh } = useLeague();
  const router = useRouter();
  const id = game.id ?? "";
  const save = useSyncExternalStore(pendingGames.subscribe, () => pendingGames.stateOf(id), () => undefined) ?? SAVING;
  const [undoing, setUndoing] = useState(false);
  const [undoError, setUndoError] = useState<string | null>(null);

  // Zapis do rankingu ligi. Wynik najpierw zostaje w telefonie, więc bez zasięgu
  // można spokojnie zacząć następną grę – wyśle się sam.
  useEffect(() => {
    void pendingGames.add(game);
  }, [game]);

  async function undo() {
    setUndoError(null);
    setUndoing(true);
    try {
      await pendingGames.remove(id);
      if (game.id) await api(`/api/games/${encodeURIComponent(game.id)}`, { method: "DELETE" });
      refresh();
      onChange(undoLastTurn(game));
    } catch (e) {
      // Gra zostaje zakończona, więc jej wynik dalej ma trafić do rankingu.
      void pendingGames.add(game);
      setUndoError((e as Error).message);
      setUndoing(false);
    }
  }

  const duration = gameDuration(game);
  const canRematch = enoughPlayers(game.players.length);
  const orderMode = useOrderMode();
  const orderRows = useOrderRows();

  // Rewanż: w kolejności „dowolnej” zaczyna następny gracz; wg rankingu – kolejność z rankingu po tej grze.
  function startRematch() {
    const next = rematch(game);
    if (orderMode !== "manual" && !next.teams && next.mode !== "turkish") {
      const order = orderPlayers(next.players.map((p) => p.id), orderRows, orderMode);
      next.players = order.map((id) => next.players.find((p) => p.id === id)!);
    }
    onChange({ ...next, waiting: true });
  }

  return (
    <main className="flex flex-1 flex-col gap-4">
      <Snowfall />
      <section className="flex flex-col items-center pt-2 text-center">
        <h1 className="text-3xl font-bold">🏆 {game.teams ? `Wygrywa: ${winnerName(game)}` : `${winnerName(game)} wygrywa!`}</h1>
        <p className="mt-1 text-muted">
          {gameTitle(game.mode, game.settings.target)}
          {duration !== null && <> · ⏱ czas gry {formatDuration(duration)}</>}
        </p>
        <SaveStatus save={save} onRetry={() => void pendingGames.retry(id)} solo={game.players.length === 1} place={!game.mode ? "w rankingu ligi" : game.tournament ? "w turnieju" : "w historii gier"} />
      </section>

      <FinalStandings game={game} />
      <GameStats game={game} />
      <GameAchievements game={game} />

      <div className="mt-auto flex flex-col gap-2 pt-2">
        {game.tournament ? (
          <Button
            onClick={() => {
              router.push(`/turniej/${encodeURIComponent(game.tournament!.id)}`);
              onChange(null);
            }}
          >
            🏆 Wróć do turnieju
          </Button>
        ) : (
          <>
            {/* Rewanż tylko w składzie, który może zagrać (stare gry 1–2 osobowe: od nowa). */}
            <div className={`grid gap-2 ${canRematch ? "grid-cols-2" : "grid-cols-1"}`}>
              {canRematch && (game.mode || !endingSeason(new Date())) && <Button onClick={startRematch}>Rewanż</Button>}
              <Button variant={canRematch ? "secondary" : "primary"} onClick={() => onChange(null)}>
                Nowa gra
              </Button>
            </div>
            <ButtonLink href="/" variant="secondary">
              Wróć do rankingu
            </ButtonLink>
          </>
        )}
        <button type="button" onClick={undo} disabled={undoing} className="py-2 text-sm text-muted disabled:opacity-50">
          {game.endedEarly ? "↶ Pomyłka? Wróć do gry" : game.mode === "turkish" ? "↶ Pomyłka? Cofnij ostatnie trafienie" : "↶ Pomyłka? Cofnij ostatnią serię"}
        </button>
        {undoError && <p className="text-center text-sm text-red">{undoError}</p>}
      </div>
    </main>
  );
}

function SaveStatus({ save, onRetry, solo, place }: { save: SaveState; onRetry: () => void; solo: boolean; place: string }) {
  if (save.status === "saving") {
    return <p className="mt-2 text-sm text-muted">Zapisuję wynik w lidze…</p>;
  }
  if (save.status === "saved" && solo) {
    // Ranking liczy tylko gry co najmniej dwóch graczy.
    return <p className="mt-2 text-sm text-muted">Gra w pojedynkę – nie liczy się do rankingu</p>;
  }
  if (save.status === "saved") {
    return <p className="mt-2 text-sm font-medium text-green">✓ Zapisano {place}</p>;
  }
  if (save.status === "waiting") {
    return <p className="mt-2 text-sm font-medium text-muted">Brak połączenia – wynik zapisze się sam</p>;
  }
  return (
    <div role="alert" className="mt-3 flex flex-col items-center gap-2 rounded-2xl bg-red/10 px-4 py-3">
      <p className="text-sm font-medium text-red">Wynik nie został zapisany. {save.message}</p>
      <button type="button" onClick={onRetry} className="min-h-11 rounded-xl bg-surface-2 px-4 font-semibold ring-1 ring-line">
        Spróbuj ponownie
      </button>
    </div>
  );
}
