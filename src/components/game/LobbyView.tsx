"use client";

import { useEffect, useState } from "react";
import { useLeague } from "@/components/league/LeagueProvider";
import { LobbyPlayers } from "@/components/live/LobbyPlayers";
import { AppHeader } from "@/components/ui/AppHeader";
import { Button } from "@/components/ui/Button";
import { FormError } from "@/components/ui/Field";
import type { ApiError } from "@/lib/api";
import { enoughPlayers, MIN_PLAYERS } from "@/lib/game/engine";
import { gameTitle } from "@/lib/game/modes";
import type { GameState } from "@/lib/game/types";
import { lobbyStatus } from "@/lib/live/lobby";
import { publishLobby, removeLive } from "@/lib/live/publish";
import { FAST_POLL_MS, usePoll } from "@/lib/live/usePoll";
import type { LiveGame } from "@/lib/server/league";
import { Snowfall } from "@/components/ui/Snowfall";

/**
 * Gra zaczęta na tym telefonie czeka, aż wybrani gracze potwierdzą udział na swoich
 * telefonach. Gracze bez telefonu są potwierdzeni od razu. Gdy wszyscy potwierdzą,
 * gra rusza sama; kto odmówił, wypada ze składu.
 */
export function LobbyView({ game, onChange }: { game: GameState; onChange: (g: GameState | null) => void }) {
  const { state } = useLeague();
  const myId = state.status === "ready" ? (state.data.me?.member.id ?? "") : "";
  const id = game.id!;
  const [published, setPublished] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const playersKey = game.players.map((p) => p.id).join(",");

  // Skład trafia na serwer, który rozsyła zaproszenia (także po usunięciu kogoś ze składu).
  useEffect(() => {
    let alive = true;
    publishLobby(game)
      .then((out) => {
        if (!alive) return;
        setError(null);
        if (out.cancelled) onChange(null);
        else setPublished(true);
      })
      .catch((e: ApiError) => alive && setError(e.message));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- wysyłamy tylko przy zmianie składu
  }, [playersKey, attempt]);

  const poll = usePoll<{ game: LiveGame }>(published ? `/api/live/${encodeURIComponent(id)}` : null, FAST_POLL_MS);
  const lobby = poll.status === "ready" ? poll.data.game.lobby : null;
  const statusOf = (pid: string) => (lobby ? lobbyStatus(lobby, pid) : pid === myId ? "host" : "waiting");
  const active = game.players.filter((p) => statusOf(p.id) !== "no");
  const waiting = active.filter((p) => statusOf(p.id) === "waiting");
  // Drużyny muszą być równe, więc odmowa w Wojnie drużyn oznacza nowy skład.
  const enough = game.teams ? active.length === game.players.length : enoughPlayers(active.length);
  const ready = !!lobby && waiting.length === 0 && enough;

  // Wszyscy potwierdzili – gra rusza (bez tych, którzy odmówili).
  useEffect(() => {
    if (!ready) return;
    try {
      navigator.vibrate?.([80, 60, 80]);
    } catch {}
    onChange({ ...game, players: active, waiting: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tylko w chwili, gdy wszyscy potwierdzą
  }, [ready]);

  const gone = published && poll.status === "error" && poll.error.status === 404;

  function cancel() {
    removeLive(id);
    onChange(null);
  }

  return (
    <main className="flex flex-1 flex-col gap-5">
      <AppHeader title="Czekamy na graczy" backHref="/" />
      <Snowfall />

      <section className="rounded-3xl bg-surface-2 px-4 py-4 text-center ring-1 ring-line">
        <p className="text-sm uppercase tracking-wider text-muted">{gameTitle(game.mode, game.settings.target)}</p>
        <p className="mt-1 text-xl font-bold">
          {gone
            ? "Zaproszenie wygasło"
            : waiting.length > 0
              ? `Czekamy na ${waiting.length === 1 ? waiting[0].name : `${waiting.length} osoby`}`
              : enough
                ? "Wszyscy są gotowi"
                : "Nie wszyscy grają"}
        </p>
        <p className="mt-1 text-sm text-muted">
          {gone
            ? "Nikt nie odpowiedział przez 30 minut albo ktoś anulował grę."
            : "Każdy potwierdza udział na swoim telefonie. Gra ruszy sama."}
        </p>
      </section>

      <LobbyPlayers
        players={game.players}
        statusOf={statusOf}
        myId={myId}
        onRemove={
          gone || game.teams || active.length <= MIN_PLAYERS
            ? undefined
            : (pid) => onChange({ ...game, players: game.players.filter((p) => p.id !== pid) })
        }
      />

      {error && (
        <div className="flex flex-col gap-2">
          <FormError message={error} />
          <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>
            Spróbuj ponownie
          </Button>
        </div>
      )}

      {(gone || (lobby && !enough)) && (
        <div role="status" className="flex flex-col gap-3 rounded-2xl bg-surface p-4 ring-1 ring-line">
          {!gone && (
            <p>
              {game.teams ? (
                <>
                  <strong>Nie wszyscy grają.</strong> Drużyny muszą być równe, więc wylosuj je od nowa.
                </>
              ) : (
                <>
                  <strong>Za mało graczy.</strong> Gra ligowa jest od {MIN_PLAYERS} osób.
                </>
              )}
            </p>
          )}
          <Button
            onClick={() => {
              removeLive(id);
              onChange(null);
            }}
          >
            Wybierz graczy od nowa
          </Button>
        </div>
      )}

      <button
        type="button"
        onClick={cancel}
        className="mt-auto w-full rounded-xl border border-dashed border-line py-3 font-semibold text-muted active:bg-surface-2"
      >
        ✕ Anuluj grę
      </button>
    </main>
  );
}
