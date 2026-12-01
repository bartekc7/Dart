"use client";

import { useState } from "react";
import { Loading } from "@/components/league/StatusScreens";
import { RECORD_COLOR } from "@/components/achievements/AchievementToasts";
import { ButtonLink } from "@/components/ui/Button";
import {
  AIM_TARGETS, dartsWord, formatScore, freeSummary, freeTotals, FREE_RECORD_MIN_DARTS, isTrainingState, MODE_BY_ID, MODES, trainingStats,
  variantLabel, type TrainingMode, type TrainingRecord,
} from "@/lib/training";
import { formatAvg, Trend } from "./TrainingScreen";
import { useMyTrainings } from "./useTrainings";
import { TrainingInsights } from "./TrainingInsights";

type Tab = { mode: TrainingMode; variant: string };

const when = (ms: number) => {
  const d = new Date(ms);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86_400_000);
  const time = d.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" });
  if (d.toDateString() === today.toDateString()) return `dziś ${time}`;
  if (d.toDateString() === yesterday.toDateString()) return `wczoraj ${time}`;
  return d.toLocaleDateString("pl-PL", { day: "numeric", month: "short" });
};

/** Statystyki treningów: tylko moje, osobno od gier ligowych. */
export function MyTrainings() {
  const { list, error } = useMyTrainings();
  const [picked, setPicked] = useState<Tab | null>(null);
  if (error && !list) return <p className="py-10 text-center text-muted">{error}</p>;
  if (!list) return <Loading />;
  // Na start zakładka trybu z ostatniego treningu.
  const latest = list.reduce<TrainingRecord | null>((a, t) => (!a || t.finishedAt > a.finishedAt ? t : a), null);
  const tab: Tab = picked ?? (latest ? { mode: latest.mode, variant: latest.variant } : { mode: "free", variant: "" });
  const setTab = setPicked;
  if (!list.length) {
    return (
      <div className="flex flex-col items-center gap-4 py-10 text-center">
        <p className="text-muted">Nie masz jeszcze żadnego treningu.</p>
        <ButtonLink href="/trening" className="max-w-xs">
          🎯 Zacznij trening
        </ButtonLink>
      </div>
    );
  }

  const stats = trainingStats(list, tab.mode, tab.variant);
  const recent = list
    .filter((t) => t.mode === tab.mode && t.variant === tab.variant)
    .sort((a, b) => b.finishedAt - a.finishedAt)
    .slice(0, 10);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">Widzisz je tylko Ty. Nie liczą się do rankingu, statystyk ligi ani osiągnięć.</p>
      <div role="tablist" aria-label="Tryb" className="grid grid-cols-2 gap-1.5">
        {MODES.map((m) => {
          const active = tab.mode === m.mode;
          return (
            <button
              key={m.mode}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab({ mode: m.mode, variant: m.mode === "aim" ? "20" : "" })}
              className={`truncate rounded-full px-2 py-2 text-[0.95rem] font-semibold ring-1 ${active ? "bg-ink text-board ring-ink" : "bg-surface-2 ring-line"}`}
            >
              {m.icon} {m.mode === "clock" ? "Dookoła" : m.name}
            </button>
          );
        })}
      </div>
      {tab.mode === "aim" && (
        <div role="tablist" aria-label="Pole" className="grid grid-cols-3 gap-1.5">
          {AIM_TARGETS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab.variant === t.id}
              onClick={() => setTab({ mode: "aim", variant: t.id })}
              className={`rounded-xl py-1.5 font-semibold ring-1 ${tab.variant === t.id ? "bg-surface ring-cream" : "bg-surface-2 text-muted ring-line"}`}
            >
              W {t.label}
            </button>
          ))}
        </div>
      )}

      {tab.mode === "free" ? (
        <FreeStats list={list} />
      ) : stats.count === 0 ? (
        <p className="rounded-2xl border border-dashed border-line p-4 text-center text-sm text-muted">
          Brak treningów w tym trybie.
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-3 gap-2">
            <Tile label="treningów" value={String(stats.count)} />
            <Tile label="najlepiej" value={stats.best ? formatScore(tab.mode, stats.best.score) : "–"} gold />
            <Tile label={`śr. z ost. ${Math.min(10, stats.count)}`} value={stats.recentAvg === null ? "–" : formatAvg(tab.mode, stats.recentAvg)} />
          </dl>
          {stats.trend !== null && (
            <p className="-mt-2 text-sm text-muted">
              W porównaniu z 10 wcześniejszymi: <Trend mode={tab.mode} trend={stats.trend} />
            </p>
          )}
          {stats.series.length >= 2 && (
            <section aria-labelledby="progress-title">
              <h2 id="progress-title" className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted">
                Postęp · {MODE_BY_ID[tab.mode].name}
                {tab.mode === "aim" && ` w ${variantLabel(tab.variant)}`}
              </h2>
              <Chart values={stats.series} lowerIsBetter={MODE_BY_ID[tab.mode].lowerIsBetter} />
            </section>
          )}
          <section aria-labelledby="recent-title">
            <h2 id="recent-title" className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted">
              Ostatnie
            </h2>
            <ul className="flex flex-col gap-1.5">
              {recent.map((t) => (
                <Item key={t.id} t={t} list={list}>
                  <span className="flex-1">{when(t.finishedAt)}</span>
                  <span
                    className="font-mono font-bold tabular-nums"
                    style={t.id === stats.best?.id ? { color: RECORD_COLOR } : undefined}
                  >
                    {formatScore(t.mode, t.score)}
                    {t.id === stats.best?.id && " 👑"}
                  </span>
                </Item>
              ))}
            </ul>
          </section>
        </>
      )}
      <ButtonLink href="/trening" variant="secondary">
        🎯 Nowy trening
      </ButtonLink>
    </div>
  );
}

/** Swobodny nie ma celu, więc zamiast „wyniku” pokazujemy rzutki, średnią, najlepszą serię i czas. */
function FreeStats({ list }: { list: TrainingRecord[] }) {
  const tot = freeTotals(list);
  const stats = trainingStats(list, "free", "");
  if (!tot.count)
    return (
      <p className="rounded-2xl border border-dashed border-line p-4 text-center text-sm text-muted">
        Brak treningów w tym trybie.
      </p>
    );
  const recent = list
    .filter((t) => t.mode === "free")
    .sort((a, b) => b.finishedAt - a.finishedAt)
    .slice(0, 10);
  const hours = tot.minutes >= 60 ? `${Math.floor(tot.minutes / 60)} h ${tot.minutes % 60} min` : `${tot.minutes} min`;
  const avg = (v: number) => v.toFixed(1).replace(".", ",");
  return (
    <>
      <dl className="grid grid-cols-3 gap-2">
        <Tile label="treningów" value={String(tot.count)} />
        <Tile label={dartsWord(tot.darts)} value={String(tot.darts)} />
        <Tile label="łączny czas" value={hours} />
        <Tile label="śr. na serię" value={avg(tot.recentPer3)} />
        <Tile label="najlepsza seria" value={tot.bestSeries ? String(tot.bestSeries) : "–"} gold />
        <Tile
          label={`najlepsza średnia (od ${FREE_RECORD_MIN_DARTS} rz.)`}
          value={stats.best ? avg(stats.best.score) : "–"}
          gold
        />
      </dl>
      {stats.series.length >= 2 && (
        <section aria-labelledby="progress-title">
          <h2 id="progress-title" className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted">
            Średnia na serię · Swobodny
          </h2>
          <Chart values={stats.series} lowerIsBetter={false} />
        </section>
      )}
      <section aria-labelledby="recent-title">
        <h2 id="recent-title" className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted">
          Ostatnie
        </h2>
        <ul className="flex flex-col gap-1.5">
          {recent.map((t) => {
            const sum = freeSummary(t.data.mode === "free" ? t.data.darts : []);
            const best = t.id === stats.best?.id;
            return (
              <Item key={t.id} t={t} list={list}>
                <span className="flex-1">
                  {when(t.finishedAt)}
                  <span className="block text-sm text-muted">
                    {sum.darts} {dartsWord(sum.darts)} · max seria {sum.bestSeries}
                    {t.id === tot.bestSeriesId && " 👑"}
                  </span>
                </span>
                <span className="font-mono font-bold tabular-nums" style={best ? { color: RECORD_COLOR } : undefined}>
                  {formatScore("free", t.score)}
                  {best && " 👑"}
                </span>
              </Item>
            );
          })}
        </ul>
      </section>
    </>
  );
}

/** Trening na liście: dotknięcie rozwija jego podsumowanie (tarcza, mocne i słabe strony). */
function Item({ t, list, children }: { t: TrainingRecord; list: TrainingRecord[]; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const ok = !!t.data && isTrainingState(t.data);
  return (
    <li className="rounded-2xl bg-surface ring-1 ring-line">
      <button
        type="button"
        disabled={!ok}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-12 w-full items-center gap-3 px-4 py-2.5 text-left"
      >
        {children}
        {ok && (
          <span aria-hidden className={`text-muted transition-transform ${open ? "rotate-90" : ""}`}>
            ›
          </span>
        )}
      </button>
      {open && ok && (
        <div className="border-t border-line px-3 pt-3 pb-3">
          <TrainingInsights state={t.data} id={t.id} previous={list.filter((x) => x.finishedAt < t.finishedAt)} />
        </div>
      )}
    </li>
  );
}

function Tile({ label, value, gold }: { label: string; value: string; gold?: boolean }) {
  return (
    <div className="rounded-2xl bg-surface px-2 py-3 text-center ring-1 ring-line">
      <dd className="font-mono text-2xl font-bold tabular-nums" style={gold ? { color: RECORD_COLOR } : undefined}>
        {value}
      </dd>
      <dt className="text-xs leading-tight text-muted">{label}</dt>
    </div>
  );
}

/** Prosty wykres liniowy wyników (od najstarszego). Lepszy wynik zawsze wyżej. */
function Chart({ values, lowerIsBetter }: { values: number[]; lowerIsBetter: boolean }) {
  const W = 320;
  const H = 120;
  const pad = 10;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const x = (i: number) => pad + (i * (W - 2 * pad)) / Math.max(1, values.length - 1);
  const y = (v: number) => {
    const t = (v - min) / span;
    return pad + (lowerIsBetter ? t : 1 - t) * (H - 2 * pad);
  };
  const pts = values.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  const last = values.length - 1;
  return (
    <div className="rounded-2xl bg-surface p-3 ring-1 ring-line">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Wyniki: ${values.join(", ")}`}>
        <line x1={pad} x2={W - pad} y1={H / 2} y2={H / 2} stroke="var(--c-line)" strokeDasharray="4 4" />
        <polyline points={pts} fill="none" stroke="var(--c-green)" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
        {values.map((v, i) => (
          <circle key={i} cx={x(i)} cy={y(v)} r={i === last ? 5 : 3} fill={i === last ? RECORD_COLOR : "var(--c-green)"} />
        ))}
      </svg>
      <p className="flex justify-between text-xs text-muted">
        <span>{values.length} treningów temu</span>
        <span>ostatni</span>
      </p>
    </div>
  );
}
