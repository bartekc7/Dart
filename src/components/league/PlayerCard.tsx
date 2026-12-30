"use client";

import { useEffect, useState } from "react";
import { PlayerDot } from "@/components/ui/PlayerDot";
import { api } from "@/lib/api";
import { playerColor } from "@/lib/colors";
import type { MemberScores, MemberStats } from "@/lib/server/league";
import { useLeague } from "./LeagueProvider";
import { FormCard } from "./FormCard";
import { TrophyCabinet } from "./TrophyCabinet";
import { HitMap } from "./HitMap";
import { MyGames } from "./MyGames";
import { Loading } from "./StatusScreens";
import { AchievementsTile } from "@/components/achievements/AchievementsTile";
import { RecordsTile } from "@/components/achievements/RecordsTile";
import { MonthTitlesTile } from "./PlayerOfMonth";
import { EmptySeason, ScopeToggle, type Scope } from "./ScopeToggle";

const num = (n: number, digits = 1) => n.toFixed(digits).replace(".", ",");

/**
 * Karta gracza: wyniki, tarcza i ostatnie gry z bieżącego sezonu albo ze wszystkich gier
 * (przełącznik). Trofea, wyróżnienia, forma, rekordy i osiągnięcia zawsze z całej historii.
 */
export function PlayerCard({ id }: { id: string }) {
  const { state } = useLeague();
  const myId = state.status === "ready" ? state.data.me?.member.id : undefined;
  const [stats, setStats] = useState<MemberStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scope, setScope] = useState<Scope>("season");

  useEffect(() => {
    let alive = true;
    api<MemberStats>(`/api/members/${encodeURIComponent(id)}/stats`)
      .then((s) => alive && setStats(s))
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [id]);

  if (error) return <p className="py-10 text-center text-muted">{error}</p>;
  if (!stats) return <Loading />;

  const color = playerColor(stats.color);
  const shown: MemberScores = scope === "season" ? stats.season : stats;
  const tiles: { label: string; value: string }[] = [
    { label: "Gry", value: String(shown.games) },
    { label: "Wygrane", value: String(shown.wins) },
    { label: "Śr. miejsce", value: shown.avgPlace === null ? "–" : num(shown.avgPlace) },
    { label: "Śr. na serię", value: shown.series ? num(shown.avgPerSeries) : "–" },
    { label: "Najlepsza seria", value: shown.series ? String(shown.bestSeries) : "–" },
    { label: "Przekroczenia", value: String(shown.busts) },
  ];

  return (
    <>
      <section
        className="flex items-center gap-3 rounded-2xl bg-surface p-4 ring-1 ring-line"
        style={{ boxShadow: `inset 4px 0 0 ${color}` }}
      >
        <PlayerDot color={color} icon={stats.icon} big />
        <h2 className="min-w-0 flex-1 truncate text-2xl font-bold">{stats.name}</h2>
        {!stats.active && (
          <span className="shrink-0 rounded-full bg-surface-2 px-2 text-xs font-semibold text-muted ring-1 ring-line">
            nieaktywny
          </span>
        )}
        {stats.id === myId && (
          <span className="shrink-0 rounded-full bg-cream px-2 text-xs font-bold text-board">TY</span>
        )}
      </section>

      {stats.games === 0 ? (
        <p className="rounded-2xl border border-dashed border-line p-4 text-center text-sm text-muted">
          Brak gier ligowych. Statystyki pojawią się po pierwszej grze.
        </p>
      ) : (
        <>
          <ScopeToggle scope={scope} onChange={setScope} season={stats.season} />
          {shown.games === 0 ? (
            <EmptySeason onAll={() => setScope("all")} />
          ) : (
            <section aria-label="Statystyki" className="grid grid-cols-3 gap-2">
              {tiles.map((t) => (
                <div key={t.label} className="flex flex-col items-center rounded-2xl bg-surface px-2 py-3 text-center ring-1 ring-line">
                  <span className="font-mono text-2xl font-bold tabular-nums">{t.value}</span>
                  <span className="mt-0.5 text-xs leading-tight text-muted">{t.label}</span>
                </div>
              ))}
            </section>
          )}
          {shown.games > 0 && (
            <>
              <HitMap hits={shown.hits} games={shown.hitGames} />
              <MyGames games={shown.recent} title={scope === "season" ? "Ostatnie gry w sezonie" : "Ostatnie gry"} />
            </>
          )}
          <h3 className="-mb-3 text-sm font-semibold uppercase tracking-wider text-muted">Z całej historii</h3>
          <TrophyCabinet seasons={stats.trophies} />
          <MonthTitlesTile titles={stats.monthTitles} />
          {stats.form && <FormCard form={stats.form} source="liga i 1 na 1" own={stats.id === myId} />}
          <RecordsTile memberId={stats.id} />
          <AchievementsTile memberId={stats.id} />
        </>
      )}
    </>
  );
}
