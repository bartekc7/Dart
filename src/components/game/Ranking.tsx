"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useInactiveIds, usePlayerColors, usePlayerIcons } from "@/components/league/LeagueProvider";
import { PlayerDot } from "@/components/ui/PlayerDot";
import type { RankingRow } from "@/lib/game/history";
import { seasonLabel } from "@/lib/game/seasons";

const MEDALS = ["🥇", "🥈", "🥉"];

/** Nazwa gracza: zamiast ucinać „…”, długa nazwa przechodzi do drugiej linii. */
const NAME = "break-words leading-tight line-clamp-2 max-[374px]:text-sm";

/** Ranking bieżącego sezonu na ekranie głównym. */
export function Ranking({
  rows,
  myId,
  season,
  seasonName,
  anyGames,
}: {
  rows: RankingRow[];
  myId?: string;
  season: string;
  seasonName?: string;
  anyGames: boolean;
}) {
  const [info, setInfo] = useState(false);
  const label = seasonLabel(season, seasonName);
  if (!anyGames) {
    return (
      <p className="rounded-2xl border border-dashed border-line p-4 text-center text-sm text-muted">
        Tu pojawi się ranking, gdy rozegracie pierwszą grę.
      </p>
    );
  }

  return (
    <section aria-labelledby="ranking-title">
      {/* Nazwa sezonu po lewej (prowadzi do Sezonów), zasady rankingu „i” po prawej. */}
      <div className="mb-2 flex items-center gap-2">
        <h2 id="ranking-title" className="min-w-0 text-sm font-semibold uppercase tracking-wider text-muted">
          <Link href="/sezony" aria-label={`Ranking – ${label}. Wszystkie sezony`} className="block truncate active:opacity-70">
            {label} ›
          </Link>
        </h2>
        <button
          type="button"
          onClick={() => setInfo((v) => !v)}
          aria-expanded={info}
          aria-controls="ranking-info"
          aria-label="Jak liczymy ranking?"
          className={`ml-auto flex size-6 shrink-0 items-center justify-center rounded-full font-serif text-sm font-bold italic ring-1 ring-line ${
            info ? "bg-ink text-board" : "bg-surface text-muted"
          }`}
        >
          i
        </button>
      </div>
      {info && <RankingInfo />}
      {rows.length > 0 ? (
        <RankingTable rows={rows} myId={myId} />
      ) : (
        <p className="rounded-2xl border border-dashed border-line p-4 text-center text-sm text-muted">
          Nowy sezon! Ranking pojawi się po pierwszej grze.
        </p>
      )}
      <div className="mt-1 grid grid-cols-2 gap-2">
        <Link
          href="/statystyki"
          className="rounded-xl bg-surface py-2.5 text-center text-sm font-semibold ring-1 ring-line active:opacity-70"
        >
          📊 Statystyki ligi
        </Link>
        <Link
          href="/historia"
          className="rounded-xl bg-surface py-2.5 text-center text-sm font-semibold ring-1 ring-line active:opacity-70"
        >
          🕑 Historia gier
        </Link>
      </div>
    </section>
  );
}

/** Tabela rankingu (medale, gry, wygrane, średnie miejsce); dotknięcie gracza otwiera jego kartę. */
export function RankingTable({ rows, myId }: { rows: RankingRow[]; myId?: string }) {
  const colorOf = usePlayerColors();
  const iconOf = usePlayerIcons();
  const inactive = useInactiveIds();
  const router = useRouter();
  return (
      <table className="w-full table-fixed border-separate border-spacing-y-1.5 text-left">
        <thead className="text-xs text-muted">
          <tr>
            <th className="w-9 font-normal" />
            <th className="pl-0.5 font-normal">Gracz</th>
            <th className="w-9 px-1 text-right font-normal">Gry</th>
            <th className="w-12 px-1 text-right font-normal">Wygr.</th>
            <th className="w-14 pr-3 text-right font-normal" title="Średnie miejsce">Śr. m.</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const me = r.id === myId;
            const gone = !!r.id && inactive.has(r.id);
            return (
              <tr
                key={r.id ?? r.name}
                onClick={r.id ? () => router.push(`/gracz/${r.id}`) : undefined}
                className={`${me ? "bg-cream/15" : "bg-surface"} ${r.id ? "cursor-pointer active:opacity-70" : ""} ${gone ? "text-muted opacity-60" : ""}`}
              >
                <td className={`rounded-l-xl py-2 pl-2 text-center ${me ? "shadow-[inset_3px_0_0_var(--color-cream)]" : ""}`}>
                  {MEDALS[i] ?? <span className="font-mono text-sm text-muted">{i + 1}.</span>}
                </td>
                <td className="py-2 pl-0.5">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <PlayerDot color={colorOf(r.id)} icon={iconOf(r.id)} />
                    {r.id ? (
                      <Link
                        href={`/gracz/${r.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className={`${NAME} ${me ? "font-bold" : "font-medium"}`}
                      >
                        {r.name}
                      </Link>
                    ) : (
                      <span className={`${NAME} ${me ? "font-bold" : "font-medium"}`}>{r.name}</span>
                    )}
                    {me && (
                      <span className="shrink-0 rounded-full bg-cream px-1.5 text-[11px] font-bold text-board">TY</span>
                    )}
                    {gone ? (
                      <span className="shrink-0 text-[11px] font-semibold text-muted">nieaktywny</span>
                    ) : (
                      <Trend trend={r.trend} />
                    )}
                  </span>
                </td>
                <td className="px-1 text-right font-mono tabular-nums text-muted">{r.games}</td>
                <td className="px-1 text-right font-mono tabular-nums">{r.wins}</td>
                <td className="rounded-r-xl pr-3 text-right font-mono font-bold tabular-nums">
                  {r.avgPlace.toFixed(1).replace(".", ",")}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
  );
}

/** Zasady rankingu po ludzku – rozwijane ikonką „i” przy nagłówku. */
function RankingInfo() {
  return (
    <div id="ranking-info" className="mb-2 rounded-xl bg-surface-2 p-3 text-sm leading-snug">
      <p className="mb-1.5 font-bold">Jak liczymy ranking?</p>
      <ul className="flex list-disc flex-col gap-1 pl-4 text-muted">
        <li>
          Liczą się <b className="text-ink">wszystkie gry ligi z bieżącego sezonu</b>. Sezon to kwartał
          (styczeń–marzec, kwiecień–czerwiec, lipiec–wrzesień, październik–grudzień). Nowy sezon zaczyna ranking od
          zera, a poprzednie zostają w „Sezonach”. Gry 1 na 1 i treningi się nie liczą.
        </li>
        <li>
          W każdej grze miejsca zajmuje się w kolejności schodzenia do zera. Kto nie zszedł, jest za nimi – wyżej ten,
          komu zostało mniej punktów.
        </li>
        <li>
          Kolejność w rankingu ustala <b className="text-ink">średnie miejsce</b> – im mniejsze, tym lepiej. Przy
          równym wyżej jest ten, kto ma więcej wygranych, a potem więcej gier.
        </li>
        <li>
          Przykład: miejsca 1., 3. i 2. dają średnio 2,0. Dlatego ktoś po jednej wygranej (średnio 1,0) może być na
          samej górze.
        </li>
        <li>
          Nie ma znaczenia, do ilu gracie ani ile osób gra. ▲/▼ to zmiana pozycji po ostatniej grze, a wyszarzeni to
          nieaktywni gracze.
        </li>
      </ul>
    </div>
  );
}

/** Zmiana pozycji po ostatniej grze. */
function Trend({ trend }: { trend: RankingRow["trend"] }) {
  if (trend === undefined || trend === 0) return null;
  if (trend === "new") return <span className="shrink-0 text-[11px] font-semibold text-muted">nowy</span>;
  const up = trend > 0;
  return (
    <span
      className={`shrink-0 text-xs font-bold tabular-nums ${up ? "text-green" : "text-red"}`}
      aria-label={up ? `awans o ${trend}` : `spadek o ${-trend}`}
      title="Zmiana po ostatniej grze"
    >
      {up ? "▲" : "▼"}
      {Math.abs(trend)}
    </span>
  );
}
