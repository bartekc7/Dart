"use client";

import { RECORD_COLOR } from "@/components/achievements/AchievementToasts";
import { useGameRecords } from "@/components/achievements/useAchievements";
import { usePlayerColors, usePlayerIcons } from "@/components/league/LeagueProvider";
import { formatRecord, recordLabel, summarizeEvents } from "@/lib/game/records";
import { PlayerDot } from "@/components/ui/PlayerDot";
import { finishTime, formatDuration, playerStats, standings } from "@/lib/game/engine";
import { countsDown } from "@/lib/game/modes";
import { isTeamGame } from "@/lib/game/teams";
import { TeamStandings } from "./TeamParts";
import { isSniper, sniperOf } from "@/lib/game/sniper";
import { isTurkish, turkishOf } from "@/lib/game/turkish";
import type { GameState } from "@/lib/game/types";

export const MEDALS = ["🥇", "🥈", "🥉"];

export function seriesWord(n: number) {
  if (n === 1) return "seria";
  const few = n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14);
  return few ? "serie" : "serii";
}

export const fmt = (n: number) => n.toFixed(1).replace(".", ",");

/** Klasyfikacja zakończonej gry (ekran wyników i podgląd na żywo). */
export function FinalStandings({ game, myId }: { game: GameState; myId?: string }) {
  const colorOf = usePlayerColors();
  const iconOf = usePlayerIcons();
  const events = useGameRecords(game);
  const records = events ? summarizeEvents(events) : [];
  if (isTeamGame(game)) return <TeamStandings game={game} myId={myId} />;
  const sniper = isSniper(game) ? sniperOf(game) : null;
  const turkish = isTurkish(game) ? turkishOf(game) : null;
  return (
    <ol className="flex flex-col gap-2" aria-label="Klasyfikacja">
      {standings(game).map((s) => {
        const stats = playerStats(game, s.player.id);
        return (
          <li
            key={s.player.id}
            className={`flex items-center gap-3 rounded-2xl px-4 py-2.5 ring-1 ${
              s.place === 1 ? "bg-surface-2 ring-cream" : "bg-surface ring-line"
            }`}
          >
            <span className="w-8 text-center text-2xl">
              {MEDALS[s.place - 1] ?? <span className="font-mono text-lg text-muted">{s.place}.</span>}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex min-w-0 items-center gap-2 text-lg font-semibold">
                <PlayerDot color={colorOf(s.player.id)} icon={iconOf(s.player.id)} />
                <span className="truncate">{s.player.name}</span>
                {s.player.id === myId && <span className="shrink-0 font-normal text-muted">(Ty)</span>}
              </span>
              <span className="block text-sm text-muted">
                {turkish ? `numer ${turkish.numbers.get(s.player.id)} · zabrane życia: ${turkish.taken.get(s.player.id)}` : sniper ? hitsLabel(game, s.player.id) : `${stats.series} ${seriesWord(stats.series)} · rzucone ${stats.thrown}`}
                {!s.finished && countsDown(game.mode) && ` · zostało ${s.remaining}`}
                {s.outRound && ` · odpada w rundzie ${s.outRound}`}
                {s.finished && finishTime(game, s.player.id) !== null && ` · ⏱ ${formatDuration(finishTime(game, s.player.id)!)}`}
              </span>
              {records
                .filter((r) => r.memberId === s.player.id)
                .map((r) => (
                  <span key={r.key} className="block text-sm font-semibold leading-snug" style={{ color: RECORD_COLOR }}>
                    📈 {r.scope === "league" ? "Rekord ligi" : "Rekord osobisty"}: {recordLabel(r.key).toLowerCase()}{" "}
                    {formatRecord(r.key, r.value)}{" "}
                    <span className="font-normal text-muted">(było {formatRecord(r.key, r.prev.value)})</span>
                  </span>
                ))}
            </span>
            <span className="text-right">
              <span className="block font-mono text-xl font-bold tabular-nums">{turkish ? turkish.lives.get(s.player.id) : sniper ? sniper.scores.get(s.player.id) : fmt(stats.average)}</span>
              <span className="block text-xs text-muted">{turkish ? "życia" : sniper ? "pkt" : "śr. na serię"}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Snajper: „trafione 8 z 15” bez dogrywki, a gdy gracz w niej rzucał, z dopiskiem. */
function hitsLabel(game: GameState, id: string): string {
  const turns = game.turns.filter((t) => t.playerId === id);
  const darts = turns.slice(0, game.settings.target).flatMap((t) => t.darts ?? []);
  return `trafione ${darts.filter((d) => d > 0).length} z ${darts.length}${turns.length > game.settings.target ? " · dogrywka" : ""}`;
}

/** Kilka liczb z całej gry. */
export function GameStats({ game: played }: { game: GameState }) {
  // Turkish Tournament nie liczy punktów.
  if (isTurkish(played)) return null;
  // Snajper: dogrywka tylko rozstrzyga remis, więc nie wchodzi do liczb z gry.
  const game = isSniper(played) ? { ...played, turns: played.turns.slice(0, played.settings.target * played.players.length) } : played;
  const all = game.players.map((p) => ({ name: p.name, ...playerStats(game, p.id) }));
  const best = all.reduce((a, b) => (b.best > a.best ? b : a), all[0]);
  const series = all.reduce((n, p) => n + p.series, 0);
  const points = all.reduce((n, p) => n + p.points, 0);
  const busts = all.reduce((n, p) => n + p.busts, 0);
  const thrown = all.reduce((n, p) => n + p.thrown, 0);

  const tiles = [
    { label: "Najlepsza seria", value: String(best?.best ?? 0), note: best?.best ? best.name : "–" },
    { label: "Śr. na serię", value: fmt(series ? points / series : 0), note: "wszyscy" },
    { label: "Serie", value: String(series), note: !countsDown(game.mode) ? "wszyscy" : busts ? `${busts} za dużo` : "bez przekroczeń" },
  ];

  return (
    <dl className="grid grid-cols-3 gap-2">
      {tiles.map((t) => (
        <div key={t.label} className="rounded-2xl bg-surface px-2 py-3 text-center ring-1 ring-line">
          <dt className="text-xs text-muted">{t.label}</dt>
          <dd className="font-mono text-2xl font-bold tabular-nums">{t.value}</dd>
          <dd className="truncate text-xs text-muted">{t.note}</dd>
        </div>
      ))}
      {/* Wszystkie rzucone punkty, także serie za dużo. */}
      <div className="col-span-3 flex items-baseline justify-between gap-3 rounded-2xl bg-surface px-4 py-3 ring-1 ring-line">
        <dt className="text-sm text-muted">
          {game.mode === "sniper" ? "Punkty łącznie" : "Rzucone łącznie"}
          <span className="block text-xs">{busts ? `w tym ${thrown - points} w seriach za dużo` : "wszyscy gracze"}</span>
        </dt>
        <dd className="font-mono text-2xl font-bold tabular-nums">{thrown}</dd>
      </div>
    </dl>
  );
}
