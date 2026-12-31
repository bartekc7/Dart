"use client";

import { useEffect, useState } from "react";
import { RankingTable } from "@/components/game/Ranking";
import { PlayerDot } from "@/components/ui/PlayerDot";
import { api } from "@/lib/api";
import { MAX_SEASON_NAME, seasonDaysLeft, seasonKey, seasonLabel, seasonMonths, seasonTitle, type SeasonSummary } from "@/lib/game/seasons";
import { galaAvailable } from "@/lib/game/gala";
import { GalaReplay } from "./SeasonGala";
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
  const { state, refresh } = useLeague();
  const me = state.status === "ready" ? state.data.me : null;
  const myId = me?.member.id;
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
          <p className="break-words text-lg font-bold">{seasonLabel(s.key, s.name)}</p>
          <p className="text-xs text-muted">
            {s.name ? `${seasonTitle(s.key)} · ` : ""}
            {seasonMonths(s.key)} · {s.done ? "zakończony" : `trwa · ${left} ${plural(left, "dzień", "dni", "dni")} do końca`} ·{" "}
            {s.games} {plural(s.games, "gra", "gry", "gier")}
          </p>
        </div>
        <button type="button" onClick={() => setShown(list[idx - 1].key)} disabled={idx === 0} aria-label="Następny sezon" className={arrow}>
          ›
        </button>
      </nav>

      {me?.member.isOrganizer && (
        <SeasonName
          key={s.key}
          season={s}
          onSaved={(list) => {
            setSeasons(list);
            void refresh();
          }}
        />
      )}

      {me && s.games > 0 && galaAvailable(s.key, new Date()) && <GalaReplay key={`gala-${s.key}`} leagueId={me.league.id} season={s.key} />}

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
                    <span className="w-32 shrink-0 break-words text-sm text-muted">{seasonLabel(x.key, x.name)}</span>
                    <span className="flex min-w-0 flex-1 items-center gap-1.5 text-sm font-semibold">
                      {champ ? "🏆" : <span className="font-normal text-muted">bez gier</span>}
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

/** Organizator nadaje sezonowi nazwę (pusta = domyślna „Sezon IV 2026”). */
function SeasonName({ season, onSaved }: { season: SeasonSummary; onSaved: (list: SeasonSummary[]) => void }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(season.name ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="-mt-2 self-center rounded-full px-3 py-1 text-sm font-semibold text-muted ring-1 ring-line active:opacity-70"
      >
        ✏️ {season.name ? "Zmień nazwę sezonu" : "Nazwij sezon"}
      </button>
    );
  }

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ seasons: SeasonSummary[] }>("/api/league/seasons", {
        body: { season: season.key, name },
      });
      onSaved(r.seasons);
      setEditing(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      className="-mt-2 flex flex-col gap-2 rounded-2xl bg-surface p-3 ring-1 ring-line"
    >
      <label htmlFor="season-name" className="text-sm font-semibold">
        Nazwa sezonu
      </label>
      <input
        id="season-name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={MAX_SEASON_NAME}
        placeholder={seasonTitle(season.key)}
        autoFocus
        className="rounded-xl bg-surface-2 px-3 py-2.5 ring-1 ring-line"
      />
      <p className="text-xs text-muted">Puste pole przywraca „{seasonTitle(season.key)}”.</p>
      {error && <p className="text-sm text-red">{error}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            setName(season.name ?? "");
            setEditing(false);
          }}
          className="rounded-xl bg-surface-2 py-2.5 font-semibold ring-1 ring-line active:opacity-70"
        >
          Anuluj
        </button>
        <button type="submit" disabled={busy} className="rounded-xl bg-cream py-2.5 font-bold text-board active:opacity-70 disabled:opacity-50">
          Zapisz
        </button>
      </div>
    </form>
  );
}
