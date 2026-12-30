import { TROPHIES } from "@/lib/game/trophies";
import type { MemberStats } from "@/lib/server/league";

/** „Trofea” na karcie gracza: osobny blok na każdy zakończony sezon, w którym coś zdobył. */
export function TrophyCabinet({ seasons }: { seasons?: MemberStats["trophies"] }) {
  if (!seasons?.length) return null;
  return (
    <section aria-labelledby="trophies-title">
      <h2 id="trophies-title" className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted">
        🏅 Trofea
      </h2>
      <div className="flex flex-col gap-2">
        {seasons.map((s) => (
          <div key={s.season} className="rounded-2xl bg-surface px-4 py-3 ring-1 ring-line">
            <h3 className="break-words text-sm font-semibold text-muted">{s.label}</h3>
            <ul className="mt-2 flex flex-col gap-2">
              {s.trophies.map((t) => (
                <li key={t.kind} className="flex items-center gap-3">
                  <span aria-hidden className="w-7 shrink-0 text-center text-2xl leading-none">
                    {TROPHIES[t.kind].icon}
                  </span>
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block font-semibold">{TROPHIES[t.kind].title}</span>
                    <span className="block text-sm text-muted">{t.detail}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
