"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PlayerDot } from "@/components/ui/PlayerDot";
import { api } from "@/lib/api";
import {
  daysLeft,
  formatChange,
  monthGenitive,
  monthKey,
  monthTitle,
  MIN_HISTORY_GAMES,
  MIN_MONTH_GAMES,
  type MonthCard,
  type MonthRow,
  type MonthSummary,
  type Pick,
} from "@/lib/game/monthly";
import { useInactiveIds, useLeague, useMemberName, usePlayerColors, usePlayerIcons } from "./LeagueProvider";
import { Loading } from "./StatusScreens";

const num = (n: number) => n.toFixed(1).replace(".", ",");

function plural(n: number, one: string, few: string, many: string) {
  if (n === 1) return one;
  const d = n % 10;
  const t = n % 100;
  return d >= 2 && d <= 4 && (t < 12 || t > 14) ? few : many;
}

const days = (n: number) => `${n} ${n === 1 ? "dzień" : "dni"}`;
const BEST = "🏆";
const WORST = "😬";

/** Gracze z kropką/ikonką, np. „● Ola i ● Marek”. */
function Names({ ids, myId }: { ids: string[]; myId?: string }) {
  const name = useMemberName();
  const colorOf = usePlayerColors();
  const iconOf = usePlayerIcons();
  return (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-x-1.5">
      {ids.map((id, i) => (
        <span key={id} className="inline-flex min-w-0 items-center gap-1">
          {i > 0 && <span className="font-normal text-muted">i</span>}
          <PlayerDot color={colorOf(id)} icon={iconOf(id)} />
          <span className="truncate">{id === myId ? "Ty" : name(id)}</span>
        </span>
      ))}
    </span>
  );
}

function Change({ value }: { value: number }) {
  return (
    <span className={`font-mono font-bold tabular-nums ${value > 0 ? "text-green" : value < 0 ? "text-red" : "text-muted"}`}>
      {formatChange(value)}
    </span>
  );
}

/** Jeden wiersz karty: „🏆 ● Ola +18%”. */
function PickLine({ icon, picks, myId }: { icon: string; picks: Pick[]; myId?: string }) {
  if (!picks.length) return null;
  return (
    <span className="flex items-center gap-2">
      <span className="w-6 text-center text-lg leading-none">{icon}</span>
      <span className="min-w-0 flex-1 font-semibold">
        <Names ids={picks.map((p) => p.memberId)} myId={myId} />
      </span>
      <Change value={picks[0].change} />
    </span>
  );
}

/**
 * Karta na ekranie głównym: przez pierwszy tydzień miesiąca wyróżnieni z poprzedniego,
 * potem kto na razie prowadzi w bieżącym. `version` zmienia się po każdej nowej grze.
 */
export function MonthHomeCard({ myId, version }: { myId?: string; version: string }) {
  const [card, setCard] = useState<MonthCard | null>(null);
  useEffect(() => {
    let alive = true;
    api<{ card: MonthCard }>("/api/league/months?karta")
      .then((r) => alive && setCard(r.card))
      .catch(() => {}); // karta jest dodatkiem – bez sieci po prostu jej nie ma
    return () => {
      alive = false;
    };
  }, [version]);
  if (!card) return null;

  const of = monthGenitive(card.key);
  if (card.kind === "done") {
    return (
      <Link href="/miesiac" className="flex flex-col gap-1.5 rounded-2xl bg-cream/15 px-4 py-3 ring-1 ring-cream/50 active:opacity-70">
        <span className="flex items-baseline justify-between text-xs font-semibold uppercase tracking-wider text-muted">
          <span>Podsumowanie {of}</span>
          <span className="text-base normal-case tracking-normal">›</span>
        </span>
        <PickLine icon={BEST} picks={card.best} myId={myId} />
        <PickLine icon={WORST} picks={card.worst} myId={myId} />
      </Link>
    );
  }
  return (
    <Link href="/miesiac" className="flex flex-col gap-1.5 rounded-2xl bg-surface px-4 py-3 ring-1 ring-line active:opacity-70">
      <span className="flex items-baseline justify-between text-xs font-semibold uppercase tracking-wider text-muted">
        <span>Gracz {of} {card.kind === "race" ? "· na razie" : ""}</span>
        <span className="normal-case tracking-normal">zostało {days(card.daysLeft)} ›</span>
      </span>
      {card.kind === "race" ? (
        <>
          <PickLine icon={BEST} picks={card.best} myId={myId} />
          <PickLine icon={WORST} picks={card.worst} myId={myId} />
        </>
      ) : (
        <span className="flex items-center gap-2 text-sm">
          <span className="w-6 text-center text-lg leading-none">{BEST}</span>
          Kto w tym miesiącu zagra wyraźnie lepiej niż zwykle?
        </span>
      )}
    </Link>
  );
}

/** Ekran „Gracz miesiąca”: wybrany miesiąc (wyróżnienia, tabela) i archiwum. */
export function MonthView() {
  const { state } = useLeague();
  const myId = state.status === "ready" ? state.data.me?.member.id : undefined;
  const [months, setMonths] = useState<MonthSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api<{ months: MonthSummary[] }>("/api/league/months")
      .then((r) => alive && setMonths(r.months))
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, []);

  if (error) return <p className="py-10 text-center text-muted">{error}</p>;
  if (!months) return <Loading />;

  // Bieżący miesiąc zawsze na liście (także zanim padnie w nim pierwsza gra).
  const current = monthKey(new Date());
  const list: MonthSummary[] = months.some((m) => m.key === current)
    ? months
    : [{ key: current, games: 0, done: false, rows: [], best: [], worst: [] }, ...months];
  const idx = Math.max(0, list.findIndex((m) => m.key === (shown ?? current)));
  const m = list[idx];
  const past = list.filter((x) => x.done);
  const arrow = "flex size-11 items-center justify-center rounded-full bg-surface-2 text-2xl ring-1 ring-line disabled:opacity-30";

  return (
    <>
      <nav aria-label="Miesiąc" className="flex items-center gap-2">
        <button type="button" onClick={() => setShown(list[idx + 1].key)} disabled={idx >= list.length - 1} aria-label="Poprzedni miesiąc" className={arrow}>
          ‹
        </button>
        <div className="flex-1 text-center leading-tight">
          <p className="text-lg font-bold">{monthTitle(m.key)}</p>
          <p className="text-xs text-muted">
            {m.done ? "zakończony" : `trwa · zostało ${days(daysLeft(new Date()))}`} · {m.games}{" "}
            {plural(m.games, "gra", "gry", "gier")}
          </p>
        </div>
        <button type="button" onClick={() => setShown(list[idx - 1].key)} disabled={idx === 0} aria-label="Następny miesiąc" className={arrow}>
          ›
        </button>
      </nav>

      <section aria-label="Wyróżnienia" className="grid grid-cols-2 gap-2">
        <Award month={m} kind="best" myId={myId} />
        <Award month={m} kind="worst" myId={myId} />
      </section>

      <Table month={m} myId={myId} />

      <details className="rounded-2xl bg-surface px-4 py-3 text-sm ring-1 ring-line">
        <summary className="cursor-pointer font-semibold">ℹ️ Jak to działa?</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
          <li>
            Porównujemy średnią punktów na serię gracza w miesiącu z jego normą – średnią ze wszystkich jego
            wcześniejszych gier ligowych. Serie „za dużo” się nie liczą.
          </li>
          <li>
            {BEST} <b className="text-ink">Gracz miesiąca</b> – największy wzrost, co najmniej +10%.{" "}
            {WORST} <b className="text-ink">Rozczarowanie miesiąca</b> – największy spadek, co najmniej −10%.
          </li>
          <li>
            Liczą się gracze z min. {MIN_MONTH_GAMES} grami w miesiącu i min. {MIN_HISTORY_GAMES} grami wcześniej.
            Nikt nie zmienił się o 10%? Wtedy bez wyróżnienia.
          </li>
          <li>Wyróżnienia przyznajemy po końcu miesiąca. Do tego czasu widać, kto na razie prowadzi.</li>
        </ul>
      </details>

      {past.length > 0 && (
        <section aria-labelledby="past-title">
          <h2 id="past-title" className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted">
            Poprzednie miesiące
          </h2>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface ring-1 ring-line">
            {past.map((x) => (
              <li key={x.key}>
                <button
                  type="button"
                  onClick={() => {
                    setShown(x.key);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className={`flex w-full items-center gap-3 px-4 py-3 text-left active:opacity-70 ${x.key === m.key ? "bg-cream/10" : ""}`}
                >
                  <span className="w-32 shrink-0 whitespace-nowrap text-sm text-muted">{monthTitle(x.key)}</span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm font-semibold">
                    {x.best.length || x.worst.length ? (
                      <>
                        {x.best.length > 0 && (
                          <span className="flex items-center gap-1.5">
                            {BEST} <Names ids={x.best} myId={myId} />
                          </span>
                        )}
                        {x.worst.length > 0 && (
                          <span className="flex items-center gap-1.5">
                            {WORST} <Names ids={x.worst} myId={myId} />
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="font-normal text-muted">bez wyróżnień</span>
                    )}
                  </span>
                  <span className="text-muted">›</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function Award({ month: m, kind, myId }: { month: MonthSummary; kind: "best" | "worst"; myId?: string }) {
  const ids = m[kind];
  const best = kind === "best";
  const label = best ? `Gracz ${monthGenitive(m.key)}` : "Rozczarowanie";
  const row = m.rows.find((r) => r.memberId === ids[0]);
  if (!row) {
    return (
      <div className="flex flex-col items-center rounded-2xl border border-dashed border-line px-3 py-4 text-center">
        <span className="text-3xl leading-none opacity-40">{best ? BEST : WORST}</span>
        <span className="mt-2 text-xs font-semibold uppercase tracking-wider text-muted">{label}</span>
        <span className="mt-1 text-sm text-muted">{m.done ? "brak" : "na razie nikt"}</span>
      </div>
    );
  }
  return (
    <div
      className={`flex flex-col items-center rounded-2xl px-3 py-4 text-center ring-1 ${best ? "bg-cream/15 ring-cream/50" : "bg-surface ring-line"}`}
    >
      <span className="text-3xl leading-none">{best ? BEST : WORST}</span>
      <span className="mt-2 text-xs font-semibold uppercase tracking-wider text-muted">
        {label}
        {m.done ? "" : " · na razie"}
      </span>
      <span className="mt-1 max-w-full text-lg font-bold">
        <Names ids={ids} myId={myId} />
      </span>
      <span className="text-xl">
        <Change value={row.change!} />
      </span>
      {ids.length === 1 && (
        <span className="text-xs text-muted">
          {num(row.norm!)} → {num(row.avg)} pkt na serię
        </span>
      )}
      {m.done && best && ids.includes(myId ?? "") && <span className="mt-1 text-sm font-semibold">Gratulacje! 🎉</span>}
    </div>
  );
}

function Table({ month: m, myId }: { month: MonthSummary; myId?: string }) {
  const name = useMemberName();
  const colorOf = usePlayerColors();
  const iconOf = usePlayerIcons();
  const inactive = useInactiveIds();
  if (!m.rows.length) {
    return (
      <p className="rounded-2xl border border-dashed border-line p-4 text-center text-sm text-muted">
        W tym miesiącu nie było jeszcze gier ligowych.
      </p>
    );
  }
  const firstOut = m.rows.findIndex((r) => !r.qualified);
  const why = (r: MonthRow) =>
    r.norm === null ? `nowy – potrzeba ${MIN_HISTORY_GAMES} wcześniejszych gier` : `za mało gier – potrzeba ${MIN_MONTH_GAMES}`;
  return (
    <section aria-labelledby="month-table">
      <h2 id="month-table" className="mb-1 text-sm font-semibold uppercase tracking-wider text-muted">
        Kto jak rzuca w tym miesiącu
      </h2>
      <table className="w-full table-fixed border-separate border-spacing-y-1.5 text-left">
        <thead className="text-xs text-muted">
          <tr>
            <th className="pl-3 font-normal">Gracz</th>
            <th className="w-10 px-1 text-right font-normal">Gry</th>
            <th className="w-14 px-1 text-right font-normal" title="Średnia na serię w tym miesiącu">Teraz</th>
            <th className="w-14 px-1 text-right font-normal" title="Średnia ze wszystkich wcześniejszych gier">Zwykle</th>
            <th className="w-16 pr-3 text-right font-normal">Zmiana</th>
          </tr>
        </thead>
        <tbody>
          {m.rows.map((r, i) => {
            const me = r.memberId === myId;
            const mark = m.best.includes(r.memberId) ? BEST : m.worst.includes(r.memberId) ? WORST : null;
            return [
              i === firstOut ? (
                <tr key="sep">
                  <td colSpan={5} className="pt-2 text-xs text-muted">
                    Bez porównania:
                  </td>
                </tr>
              ) : null,
              <tr
                key={r.memberId}
                className={`${me ? "bg-cream/15" : "bg-surface"} ${!r.qualified || inactive.has(r.memberId) ? "text-muted" : ""}`}
              >
                <td className="rounded-l-xl py-2 pl-3">
                  <Link href={`/gracz/${r.memberId}`} className="flex min-w-0 items-center gap-1.5">
                    <PlayerDot color={colorOf(r.memberId)} icon={iconOf(r.memberId)} />
                    <span className={`truncate ${me ? "font-bold" : "font-medium"}`}>{name(r.memberId)}</span>
                    {mark && <span className="shrink-0">{mark}</span>}
                  </Link>
                  {!r.qualified && <span className="block pl-6 text-[11px] leading-tight">{why(r)}</span>}
                </td>
                <td className="px-1 text-right font-mono tabular-nums">{r.games}</td>
                <td className="px-1 text-right font-mono tabular-nums">{num(r.avg)}</td>
                <td className="px-1 text-right font-mono tabular-nums text-muted">{r.norm === null ? "–" : num(r.norm)}</td>
                <td className="rounded-r-xl pr-3 text-right">
                  {r.change === null ? <span className="text-muted">–</span> : r.qualified ? <Change value={r.change} /> : formatChange(r.change)}
                </td>
              </tr>,
            ];
          })}
        </tbody>
      </table>
    </section>
  );
}

/** Kafelek na karcie gracza: wyróżnienia miesiąca. */
export function MonthTitlesTile({ titles }: { titles?: { best: string[]; worst: string[] } }) {
  if (!titles || (!titles.best.length && !titles.worst.length)) return null;
  const line = (icon: string, label: string, keys: string[]) =>
    keys.length > 0 && (
      <span className="flex items-start gap-3">
        <span className="w-7 text-center text-2xl leading-none">{icon}</span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block font-semibold">
            {label}
            {keys.length > 1 ? ` ×${keys.length}` : ""}
          </span>
          <span className="block text-sm text-muted">{keys.map((k) => monthTitle(k)).join(", ")}</span>
        </span>
      </span>
    );
  return (
    <Link href="/miesiac" className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-3 ring-1 ring-line active:opacity-70">
      <span className="flex min-w-0 flex-1 flex-col gap-2">
        {line(BEST, "Gracz miesiąca", titles.best)}
        {line(WORST, "Rozczarowanie miesiąca", titles.worst)}
      </span>
      <span className="text-xl text-muted">›</span>
    </Link>
  );
}
