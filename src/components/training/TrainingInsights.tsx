"use client";

import { useState } from "react";
import { DartboardHeat, fieldLabel } from "@/components/league/DartboardHeat";
import {
  AIM_DARTS, CHECKOUT_ROUNDS, CLOCK_LAST, dartsWord, MODE_BY_ID, trainingScore, trainingVariant, variantLabel,
  type TrainingRecord, type TrainingState,
} from "@/lib/training";
import {
  aimInsight, checkoutInsight, clockInsight, clockName, compareToPrevious, freeInsight,
} from "@/lib/trainingInsights";
import { ClockHeatBoard, ClockLegend } from "./ClockHeatBoard";

/*
 * Podsumowanie treningu pod wynikiem: na końcu treningu i po dotknięciu
 * treningu w „Moich treningach”. `previous` = wcześniejsze treningi gracza
 * (do porównania); null, gdy jeszcze się wczytują.
 */

const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace(".", ","));
const list = (xs: (string | number)[], max = 5) =>
  xs.length > max ? `${xs.slice(0, max).join(", ")} i ${xs.length - max} inne` : xs.join(", ");
const fieldsWord = (n: number) =>
  n === 1 ? "pole" : n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14) ? "pola" : "pól";

export function TrainingInsights({
  state,
  id,
  previous,
}: {
  state: TrainingState;
  id: string;
  previous: TrainingRecord[] | null;
}) {
  return (
    <div className="flex flex-col gap-3">
      {state.mode === "clock" && <ClockSummary darts={state.darts} id={id} previous={previous ?? []} />}
      {state.mode === "aim" && <AimSummaryView state={state} />}
      {state.mode === "checkout" && <CheckoutSummary state={state} />}
      {state.mode === "free" && <FreeSummaryView darts={state.darts} />}
      {previous && <CompareLine state={state} id={id} previous={previous} />}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">{title}</h2>
      {children}
    </section>
  );
}

function Fact({ icon, title, children }: { icon: string; title: string; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3 rounded-2xl bg-surface px-4 py-2.5 ring-1 ring-line">
      <span aria-hidden className="text-xl leading-7">
        {icon}
      </span>
      <span className="leading-tight">
        <span className="block text-sm text-muted">{title}</span>
        <span className="block text-lg font-bold">{children}</span>
      </span>
    </li>
  );
}

/* ───────────── Dookoła tarczy ───────────── */

function ClockSummary({ darts, id, previous }: { darts: boolean[]; id: string; previous: TrainingRecord[] }) {
  const ins = clockInsight(darts, previous, id);
  const [view, setView] = useState<"now" | "avg">("now");
  const showAvg = view === "avg" && ins.history;
  const fields = (xs: number[]) => list(xs.map(clockName));
  return (
    <Section title="Twoja tarcza">
      {ins.history && (
        <div role="tablist" aria-label="Widok tarczy" className="grid grid-cols-2 gap-1 rounded-2xl bg-surface-2 p-1">
          {(
            [
              ["now", "Ten trening"],
              ["avg", `Średnio (${ins.history.count} wcz.)`],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              onClick={() => setView(v)}
              className={`min-h-10 rounded-xl text-sm font-semibold ${view === v ? "bg-surface shadow ring-1 ring-line" : "text-muted"}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <ClockHeatBoard
        perField={showAvg ? ins.history!.perField : ins.perField}
        label={showAvg ? "Średnio rzutek na pole w poprzednich treningach" : "Rzutki na każde pole w tym treningu"}
      />
      <ClockLegend />
      <ul className="flex flex-col gap-1.5">
        {ins.firstTry > 0 && (
          <Fact icon="⚡" title="Za pierwszym razem">
            {ins.firstTry} z {CLOCK_LAST} {fieldsWord(CLOCK_LAST)}
            {ins.fastest.darts === 1 && (
              <span className="block text-sm font-normal text-muted">{fields(ins.fastest.fields)}</span>
            )}
          </Fact>
        )}
        {ins.fastest.darts > 1 && (
          <Fact icon="⚡" title="Najszybciej">
            {fields(ins.fastest.fields)} · {ins.fastest.darts} {dartsWord(ins.fastest.darts)}
          </Fact>
        )}
        {ins.slowest.darts > ins.fastest.darts && (
          <Fact icon="🐢" title="Najwolniej (najwięcej pudeł)">
            {fields(ins.slowest.fields)} · {ins.slowest.darts} {dartsWord(ins.slowest.darts)}
          </Fact>
        )}
        {ins.habitual && (
          <Fact icon="📌" title={`Zwykle najtrudniejsze (ostatnie ${ins.history!.count})`}>
            {clockName(ins.habitual.field)} · śr. {num(Math.round(ins.habitual.avg * 10) / 10)}{" "}
            {Number.isInteger(Math.round(ins.habitual.avg * 10) / 10) ? dartsWord(Math.round(ins.habitual.avg)) : "rzutki"}
          </Fact>
        )}
      </ul>
    </Section>
  );
}

/* ───────────── Celowanie ───────────── */

function AimSummaryView({ state }: { state: Extract<TrainingState, { mode: "aim" }> }) {
  const ins = aimInsight(state.darts);
  const bull = state.target === "25";
  const t = state.target;
  const parts = bull
    ? [
        { label: "25", n: ins.single },
        { label: "Bull 50", n: ins.double },
        { label: "pudło", n: ins.miss },
      ]
    : [
        { label: t, n: ins.single },
        { label: `D${t}`, n: ins.double },
        { label: `T${t}`, n: ins.triple },
        { label: "pudło", n: ins.miss },
      ];
  const shape = {
    up: "Z każdą dziesiątką celniej – rozgrzewka robi swoje.",
    down: "Pod koniec skuteczność spada – może krótka przerwa w połowie?",
    flat: "Równo przez cały trening.",
  }[ins.shape];
  return (
    <Section title={`Celność w ${variantLabel(t)}`}>
      <dl className={`grid gap-2 ${parts.length === 4 ? "grid-cols-4" : "grid-cols-3"}`}>
        {parts.map((p) => (
          <div key={p.label} className="rounded-2xl bg-surface px-1 py-2 text-center ring-1 ring-line">
            <dd className="font-mono text-xl font-bold tabular-nums">{p.n}</dd>
            <dt className="text-xs text-muted">{p.label}</dt>
          </div>
        ))}
      </dl>
      {state.darts.length >= 20 && (
        <div className="rounded-2xl bg-surface px-4 py-3 ring-1 ring-line">
          <p className="mb-2 text-sm text-muted">Trafienia w kolejnych dziesiątkach rzutek</p>
          <Bars rows={ins.parts.map((p) => ({ label: `${p.from}–${p.to}`, value: p.percent, text: `${p.percent}%` }))} />
          <p className="mt-2 text-sm">{shape}</p>
        </div>
      )}
      {ins.bestStreak > 1 && (
        <ul>
          <Fact icon="🔥" title="Najdłuższa seria trafień z rzędu">
            {ins.bestStreak} z {AIM_DARTS}
          </Fact>
        </ul>
      )}
    </Section>
  );
}

/** Poziome paski 0–100 (jeden kolor, wartość zawsze też liczbą). */
function Bars({ rows }: { rows: { label: string; value: number; text: string }[] }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {rows.map((r) => (
        <li key={r.label} className="flex items-center gap-2">
          <span className="w-14 shrink-0 font-mono text-sm tabular-nums text-muted">{r.label}</span>
          <span className="h-5 flex-1 overflow-hidden rounded-md bg-surface-2">
            <span className="block h-full rounded-md bg-[#2c7bb6]" style={{ width: `${Math.max(0, Math.min(100, r.value))}%` }} />
          </span>
          <span className="w-16 shrink-0 text-right font-mono text-sm font-bold tabular-nums">{r.text}</span>
        </li>
      ))}
    </ul>
  );
}

/* ───────────── Kończenie ───────────── */

function CheckoutSummary({ state }: { state: Extract<TrainingState, { mode: "checkout" }> }) {
  const ins = checkoutInsight(state.targets, state.results);
  return (
    <Section title="Które końcówki wchodzą">
      <div className="rounded-2xl bg-surface px-4 py-3 ring-1 ring-line">
        <Bars
          rows={ins.ranges
            .filter((r) => r.total)
            .map((r) => ({ label: r.label, value: (r.made / r.total) * 100, text: `${r.made} z ${r.total}` }))}
        />
      </div>
      <ul className="flex flex-wrap gap-1.5" aria-label="Wszystkie końcówki">
        {state.targets.slice(0, state.results.length).map((t, i) => (
          <li
            key={i}
            className={`rounded-full px-2.5 py-1 font-mono text-sm font-bold tabular-nums ring-1 ${state.results[i] ? "bg-[#2c7bb6] text-white ring-[#2c7bb6]" : "bg-surface text-muted ring-line"}`}
          >
            {state.results[i] ? "✓" : "✗"} {t}
          </li>
        ))}
      </ul>
      {ins.missed.length > 0 && (
        <ul>
          <Fact icon="🎯" title="Do poćwiczenia">
            {list(ins.missed, 6)}
          </Fact>
        </ul>
      )}
    </Section>
  );
}

/* ───────────── Swobodny ───────────── */

function FreeSummaryView({ darts }: { darts: string[] }) {
  const ins = freeInsight(darts);
  if (!darts.length) return null;
  return (
    <Section title="Gdzie lądowały rzutki">
      <DartboardHeat hits={ins.hits} />
      <p className="text-center text-xs text-muted">Im większa kropka, tym więcej rzutek w tym polu.</p>
      <ul className="flex flex-col gap-1.5">
        {ins.top.length > 0 && (
          <Fact icon="📍" title="Najczęściej">
            {ins.top.map((t) => `${fieldLabel(t.key)}: ${t.n}×`).join(", ")}
          </Fact>
        )}
        {ins.sector && darts.length >= 9 && (
          <Fact icon="🧲" title="Ulubiony sektor">
            {ins.sector.n === 25 ? "Bull" : ins.sector.n} · {ins.sector.share}% rzutek
          </Fact>
        )}
        <Fact icon="✨" title="Triple · Double · Pudła">
          {ins.triples} · {ins.doubles} · {ins.misses}
        </Fact>
      </ul>
    </Section>
  );
}

/* ───────────── Porównanie ───────────── */

function CompareLine({ state, id, previous }: { state: TrainingState; id: string; previous: TrainingRecord[] }) {
  const mode = state.mode;
  const info = MODE_BY_ID[mode];
  const cmp = compareToPrevious(previous, { id, mode, variant: trainingVariant(state), score: trainingScore(state) }, info.lowerIsBetter);
  if (!cmp) return null;
  const round = (v: number) => (mode === "free" || mode === "checkout" ? Math.round(v * 10) / 10 : Math.round(v));
  const avg = round(cmp.avg);
  const diff = Math.abs(round(cmp.diff));
  const fmtAvg = (v: number) =>
    mode === "clock" ? `${v} ${dartsWord(v)}` : mode === "aim" ? `${v}%` : mode === "checkout" ? `${num(v)} z ${CHECKOUT_ROUNDS}` : num(v);
  const unit =
    mode === "clock" ? ` ${dartsWord(diff)}` : mode === "aim" ? " pkt %" : mode === "free" ? " pkt" : "";
  return (
    <p className="rounded-2xl bg-surface px-4 py-3 ring-1 ring-line">
      Średnia z {cmp.count === 1 ? "poprzedniego treningu" : `poprzednich ${cmp.count}`}:{" "}
      <strong>{fmtAvg(avg)}</strong>
      {diff === 0 ? (
        <span className="text-muted"> · tyle samo</span>
      ) : (
        <span className={`font-bold ${cmp.better ? "text-green" : "text-red"}`}>
          {" "}
          · {cmp.better ? "▲ lepiej" : "▼ słabiej"} o {num(diff)}
          {unit}
        </span>
      )}
    </p>
  );
}
