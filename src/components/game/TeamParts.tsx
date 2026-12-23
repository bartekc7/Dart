"use client";

import { PlayerDot } from "@/components/ui/PlayerDot";
import { activeRowStyle } from "@/lib/colors";
import { finishedAt, placeOf, playerStats, remainingFor, standings } from "@/lib/game/engine";
import type { TeamGame } from "@/lib/game/teams";
import type { PlayerId } from "@/lib/game/types";
import { fmt, MEDALS, seriesWord } from "./FinalStandings";
import { SinceFinish } from "./SinceFinish";

/** Wiersze drużyn w trakcie gry: wspólny wynik i skład z podświetlonym rzucającym (do 3 drużyn w jednej linii z nazwą, dalej pod nią). */
export function TeamRows({ game, currentId, now }: { game: TeamGame; currentId?: PlayerId; now: number }) {
  const nameOf = new Map(game.players.map((p) => [p.id, p.name]));
  const inline = game.teams.length <= 3;
  return game.teams.map((team) => {
    const [first] = team.players;
    const active = !!currentId && team.players.includes(currentId);
    const place = placeOf(game, first);
    return (
      <li
        key={team.color}
        aria-current={active || undefined}
        className={`flex min-w-0 items-center gap-2 rounded-xl px-3 py-1.5 [@media(max-height:600px)]:py-0.5 land:py-2 ${active ? "" : place ? "bg-surface/50 ring-1 ring-line/50" : "bg-surface ring-1 ring-line"}`}
        style={active ? activeRowStyle(team.color) : undefined}
      >
        <PlayerDot color={team.color} big={active} />
        <span className={`flex min-w-0 flex-1 leading-tight ${inline ? "items-center gap-2" : "flex-col"}`}>
          <span className={`truncate ${inline ? "max-w-[50%] shrink-0" : ""} land:text-xl ${active ? "font-bold" : "font-medium"} ${place ? "text-muted" : ""}`}>{team.name}</span>
          <span className="flex flex-wrap gap-x-1.5 text-sm text-muted land:text-sm">
            {team.players.map((id) => (
              <span key={id} className={id === currentId ? "font-bold text-ink underline decoration-2 underline-offset-2" : ""}>
                {nameOf.get(id)}
              </span>
            ))}
          </span>
          {place && <SinceFinish at={finishedAt(game, first)} now={now} />}
        </span>
        {place ? (
          <span className="text-lg font-bold" aria-label={`${place}. miejsce`}>
            {MEDALS[place - 1] ?? `${place}.`}
          </span>
        ) : (
          <span className="text-right font-mono text-xl font-bold tabular-nums land:text-3xl">{remainingFor(game, first)}</span>
        )}
      </li>
    );
  });
}

/** Klasyfikacja drużyn po grze, z wkładem każdej osoby. */
export function TeamStandings({ game, myId }: { game: TeamGame; myId?: string }) {
  const table = standings(game);
  const teams = game.teams
    .map((team) => ({ team, row: table.find((s) => s.player.id === team.players[0])! }))
    .sort((a, b) => a.row.place - b.row.place);
  return (
    <ol className="flex flex-col gap-2" aria-label="Klasyfikacja">
      {teams.map(({ team, row }) => (
        <li key={team.color} className={`rounded-2xl px-4 py-2.5 ring-1 ${row.place === 1 ? "bg-surface-2 ring-cream" : "bg-surface ring-line"}`}>
          <p className="flex items-center gap-2 text-lg font-semibold">
            <span className="w-8 text-center text-2xl">{MEDALS[row.place - 1] ?? <span className="font-mono text-lg text-muted">{row.place}.</span>}</span>
            <PlayerDot color={team.color} />
            <span className="min-w-0 flex-1 truncate">{team.name}</span>
            {!row.finished && <span className="shrink-0 text-sm font-normal text-muted">zostało {row.remaining}</span>}
          </p>
          <ul className="mt-1 flex flex-col gap-1 pl-10">
            {team.players.map((id) => {
              const stats = playerStats(game, id);
              return (
                <li key={id} className="flex items-baseline justify-between gap-2">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">
                      {game.players.find((p) => p.id === id)?.name}
                      {id === myId && <span className="font-normal text-muted"> (Ty)</span>}
                    </span>
                    <span className="block text-sm text-muted">
                      {stats.series} {seriesWord(stats.series)} · rzucone {stats.thrown}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-mono text-lg font-bold tabular-nums">{fmt(stats.average)}</span>
                    <span className="block text-xs text-muted">śr. na serię</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ol>
  );
}
