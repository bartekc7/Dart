"use client";

import { useState } from "react";
import { FORM_BARS, FORM_RECENT, FORM_THRESHOLD, type FormDirection, type PlayerForm } from "@/lib/game/form";

const num = (n: number) => n.toFixed(1).replace(".", ",");
const pct = (c: number) => `${c > 0 ? "+" : c < 0 ? "−" : ""}${Math.abs(Math.round(c * 100))}%`;
const gier = (n: number) =>
  n === 1 ? "1 gra" : `${n} ${n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "gry" : "gier"}`;

const LOOK: Record<FormDirection, { own: string; other: string; arrow: string; text: string; bg: string }> = {
  up: { own: "Grasz lepiej niż zwykle", other: "Gra lepiej niż zwykle", arrow: "↗", text: "text-green", bg: "bg-green/15" },
  flat: { own: "Jak zwykle", other: "Jak zwykle", arrow: "→", text: "text-ink", bg: "bg-surface-2" },
  down: { own: "Słabszy okres", other: "Słabszy okres", arrow: "↘", text: "text-red", bg: "bg-red/15" },
};

/**
 * Sekcja „Forma”: jedno zdanie (ostatnie 5 gier wobec normy), podsumowanie
 * słowne i małe słupki 10 ostatnich gier z kreską normy. Przycisk „i”
 * rozwija krótkie wyjaśnienie, skąd ta forma.
 * `own` – karta oglądającego (Ty/Twoja), `source` – z jakich gier (np. „liga i 1 na 1”).
 */
export function FormCard({
  form,
  title = "Forma",
  source,
  own = false,
}: {
  form: PlayerForm;
  title?: string;
  source: string;
  own?: boolean;
}) {
  const [info, setInfo] = useState(false);
  return (
    <section aria-labelledby="form-title">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 id="form-title" className="text-sm font-semibold uppercase tracking-wider text-muted">
          📈 {title}
        </h2>
        <button
          type="button"
          onClick={() => setInfo((v) => !v)}
          aria-expanded={info}
          aria-controls="form-info"
          aria-label="Jak liczymy formę?"
          className={`flex size-8 items-center justify-center rounded-full font-serif text-base font-bold italic ring-1 ring-line ${
            info ? "bg-ink text-board" : "bg-surface text-muted"
          }`}
        >
          i
        </button>
      </div>
      <div className="rounded-2xl bg-surface p-4 ring-1 ring-line">
        {info && <Info form={form} source={source} own={own} />}
        {form.ready ? <Ready form={form} own={own} /> : <NotYet games={form.games} needed={form.needed} />}
      </div>
    </section>
  );
}

function Info({ form, source, own }: { form: PlayerForm; source: string; own: boolean }) {
  const yours = own ? "Twoich" : "gracza";
  return (
    <div id="form-info" className="mb-4 rounded-xl bg-surface-2 p-3 text-sm leading-snug">
      <p className="mb-1.5 font-bold">Skąd ta forma?</p>
      <ul className="flex list-disc flex-col gap-1 pl-4 text-muted">
        <li>
          <b className="text-ink">Norma</b> to średnia punktów na serię ze wszystkich {yours} gier ({source}
          {form.ready ? `, razem ${gier(form.games)}` : ""}).
        </li>
        <li>
          <b className="text-ink">Forma</b> to ta sama średnia, ale tylko z {FORM_RECENT} ostatnich gier.
        </li>
        <li>
          Co najmniej {Math.round(FORM_THRESHOLD * 100)}% powyżej normy – lepiej niż zwykle, {Math.round(FORM_THRESHOLD * 100)}% poniżej – słabszy
          okres, pomiędzy – jak zwykle.
        </li>
        <li>Serie za dużo się nie liczą.</li>
        <li>Słupki to {FORM_BARS} ostatnich gier, kreska to norma.</li>
      </ul>
    </div>
  );
}

function NotYet({ games, needed }: { games: number; needed: number }) {
  const left = needed - games;
  return (
    <>
      <div className="flex items-center gap-3">
        <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-xl font-bold text-muted">
          ?
        </span>
        <span className="min-w-0 leading-tight">
          <span className="block text-lg font-bold">Za mało gier</span>
          <span className="block text-sm text-muted">
            Forma pojawi się po {needed} grach. {games === 0 ? "Brak gier" : `Rozegrane: ${games}`}, brakuje {left}.
          </span>
        </span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={needed} aria-valuenow={games}>
        <div className="h-full rounded-full bg-muted" style={{ width: `${(games / needed) * 100}%` }} />
      </div>
    </>
  );
}

function Ready({ form, own }: { form: Extract<PlayerForm, { ready: true }>; own: boolean }) {
  const look = LOOK[form.direction];
  return (
    <>
      <div className="flex items-center gap-3">
        <span aria-hidden className={`flex size-10 shrink-0 items-center justify-center rounded-full text-xl font-extrabold ${look.bg} ${look.text}`}>
          {look.arrow}
        </span>
        <span className={`min-w-0 text-lg font-bold leading-tight ${look.text}`}>{own ? look.own : look.other}</span>
      </div>
      <p className="mt-2 text-sm leading-snug text-muted">
        Ostatnie {gier(form.recentGames)}: <b className="font-mono text-ink tabular-nums">{num(form.recent)}</b> na serię.{" "}
        {own ? "Twoja norma" : "Norma gracza"}: <b className="font-mono text-ink tabular-nums">{num(form.norm)}</b>
        {form.change !== null && (
          <>
            {" "}
            (<b className={`tabular-nums ${look.text}`}>{pct(form.change)}</b>)
          </>
        )}
        .
      </p>
      <Bars bars={form.bars} norm={form.norm} />
      <div className="mt-1 flex justify-between text-[11px] text-muted">
        <span>{form.bars.length} ostatnich gier (od najstarszej)</span>
        <span>
          <span aria-hidden className="mr-1 inline-block w-3 border-t-2 border-dashed border-ink align-middle" />
          norma
        </span>
      </div>
    </>
  );
}

/** Słupki = średnia na serię w kolejnych grach (od najstarszej); kreska = norma. Bez osi. */
function Bars({ bars, norm }: { bars: number[]; norm: number }) {
  const W = 300;
  const H = 64;
  // Dół wykresu nie jest zerem, tylko trochę poniżej najsłabszej gry – inaczej
  // różnice kilku punktów byłyby niewidoczne. Osi i liczb nie pokazujemy.
  const hi = Math.max(norm, ...bars);
  const lowest = Math.min(norm, ...bars);
  const span = Math.max(hi - lowest, 4);
  const lo = Math.max(0, lowest - span * 0.6);
  const top = hi + span * 0.15;
  const gap = 6;
  const bw = (W - gap * (bars.length - 1)) / bars.length;
  const y = (v: number) => H - ((v - lo) / (top - lo)) * H;
  const above = bars.filter((b) => b >= norm).length;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className="mt-3 block h-16 w-full"
      role="img"
      aria-label={`Ostatnie gry: ${above} z ${bars.length} na poziomie normy lub powyżej`}
    >
      {bars.map((b, i) => {
        const up = b >= norm;
        return (
          <rect
            key={i}
            x={i * (bw + gap)}
            y={y(b)}
            width={bw}
            height={Math.max(H - y(b), 2)}
            rx={3}
            fill={up ? "var(--c-green)" : "var(--c-muted)"}
            opacity={up ? 1 : 0.45}
          />
        );
      })}
      <line x1={0} x2={W} y1={y(norm)} y2={y(norm)} stroke="var(--c-ink)" strokeWidth={2} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
