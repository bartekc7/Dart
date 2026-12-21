"use client";

import { useEffect, useState } from "react";
import { RankingTable } from "@/components/game/Ranking";
import { PlayerDot } from "@/components/ui/PlayerDot";
import { api } from "@/lib/api";
import { seasonDaysLeft, seasonKey, seasonMonths, seasonTitle, type SeasonSummary } from "@/lib/game/seasons";
import { useLeague, usePlayerColors, usePlayerIcons } from "./LeagueProvider";
import { Loading } from "./StatusScreens";

function plural(n: number, one: string, few: string, many: string) {
  if (n === 1) return one;
  const d = n % 10;
  const t = n % 100;
  return d >= 2 && d <= 4 && (t < 12 || t > 14) ? few : many;
}

/** Ekran „Sezony”: ranking wybranego sezonu (kwartału) i archiwum poprzednich. */
export function SeasonsView() {
  const { state } = useLeague();
  const myId = state.status === "ready" ? state.data.me?.member.id : undefined;
  const colorOf = usePlayerColors();
  const iconOf = usePlayerIcons();
  const [seasons, setSeasons] = useState<SeasonSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api<{ seasons: SeasonSummary[] }>("/api/league/seasons")
      .then((r) => alive && setSeasons(r.seasons))
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, []);

  if (error) return <p className="py-10 text-center text-muted">{error}</p>;
  if (!seasons) return <Loading />;

  // Bieżący sezon zawsze na liście (także zanim padnie w nim pierwsza gra).
  const current = seasonKey(new Date());
  const list: SeasonSummary[] = seasons.some((s) => s.key === current)
    ? seasons
    : [{ key: current, games: 0, done: false, rows: [] }, ...seasons];
  const idx = Math.max(0, list.findIndex((s) => s.key === (shown ?? current)));
  const s = list[idx];
  const past = list.filter((x) => x.done);
  const left = seasonDaysLeft(new Date());
  const arrow = "flex size-11 items-center justify-center rounded-full bg-surface-2 text-2xl ring-1 ring-line disabled:opacity-30";

  return (
    <>
      <nav aria-label="Sezon" className="flex items-center gap-2">
        <button type="button" onClick={() => setShown(list[idx + 1].key)} disabled={idx >= list.length - 1} aria-label="Poprzedni sezon" className={arrow}>
          ‹
        </button>
        <div className="flex-1 text-center leading-tight">
          <p className="text-lg font-bold">{seasonTitle(s.key)}</p>
          <p className="text-xs text-muted">
            {seasonMonths(s.key)} · {s.done ? "zakończony" : `trwa · ${left} ${plural(left, "dzień", "dni", "dni")} do końca`} ·{" "}
            {s.games} {plural(s.games, "gra", "gry", "gier")}
          </p>
        </div>
        <button type="button" onClick={() => setShown(list[idx - 1].key)} disabled={idx === 0} aria-label="Następny sezon" className={arrow}>
          ›
        </button>
      </nav>

      {s.rows.length > 0 ? (
        <RankingTable rows={s.rows} myId={myId} />
      ) : (
        <p className="rounded-2xl border border-dashed border-line p-4 text-center text-sm text-muted">
          W tym sezonie nie było jeszcze gier.
        </p>
      )}

      {past.length > 0 && (
        <section aria-labelledby="past-title">
          <h2 id="past-title" className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted">
            Poprzednie sezony
          </h2>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface ring-1 ring-line">
            {past.map((x) => {
              const champ = x.rows[0];
              return (
                <li key={x.key}>
                  <button
                    type="button"
                    onClick={() => {
                      setShown(x.key);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className={`flex w-full items-center gap-3 px-4 py-3 text-left active:opacity-70 ${x.key === s.key ? "bg-cream/10" : ""}`}
                  >
                    <span className="w-32 shrink-0 whitespace-nowrap text-sm text-muted">{seasonTitle(x.key)}</span>
                    <span className="flex min-w-0 flex-1 items-center gap-1.5 text-sm font-semibold">
                      🏆
                      {champ && <PlayerDot color={colorOf(champ.id)} icon={iconOf(champ.id)} />}
                      <span className="truncate">{champ?.name}</span>
                    </span>
                    <span className="text-muted">›</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
