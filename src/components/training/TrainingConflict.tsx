"use client";

import { AppHeader } from "@/components/ui/AppHeader";
import type { StoredTraining } from "@/lib/game/storage";
import { dartsWord, MODE_BY_ID, recentThrows, variantLabel, type TrainingState } from "@/lib/training";
import { progressCount } from "@/lib/trainingSync";
import { forgetTraining } from "./useTrainingSync";

function describe(s: TrainingState) {
  const info = MODE_BY_ID[s.mode];
  const p = progressCount(s);
  const amount = p.unit === "rounds" ? `${p.n} ${p.n === 1 ? "końcówka" : "końcówek"}` : `${p.n} ${dartsWord(p.n)}`;
  return `${info.icon} ${info.name}${s.mode === "aim" ? ` · ${variantLabel(s.target)}` : ""} · ${amount}`;
}

/** Ostatnie wpisy – żeby dwie wersje z tą samą liczbą rzutek dało się odróżnić. */
function last(s: TrainingState) {
  const labels = s.mode === "free" ? s.darts.slice(-3) : recentThrows(s, 3).map((t) => t.label);
  return labels.length ? `Ostatnie: ${labels.join(", ")}` : "Jeszcze bez rzutek";
}

const time = (ms: number) => new Date(ms).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" });

/**
 * Trening zmienił się na dwóch urządzeniach naraz (np. jedno było bez sieci).
 * Nie wybieramy za gracza – żadna rzutka nie znika bez jego decyzji.
 */
export function TrainingConflict({
  training,
  onResolve,
}: {
  training: StoredTraining;
  onResolve: (v: StoredTraining | null) => void;
}) {
  const server = training.conflict?.server ?? null;
  const keepMine = () =>
    onResolve({
      id: training.id,
      state: training.state,
      base: server ? { id: server.id, rev: server.rev } : null,
      dirty: true,
    });

  return (
    <div className="flex flex-1 flex-col gap-4">
      <AppHeader title="🎯 Trening solo" backHref="/" />
      <section className="rounded-2xl bg-surface p-4 ring-1 ring-line">
        <h2 className="text-xl font-bold">Trening zmienił się na innym urządzeniu</h2>
        <p className="mt-1 text-muted">
          {server
            ? "Rzutki dopisały się w tym samym czasie tutaj i na innym urządzeniu (np. gdy jedno było bez internetu). Wybierz, którą wersję zachować – druga zniknie."
            : "Ten trening został zakończony albo przerwany na innym urządzeniu, a tutaj są rzutki, których tam nie było."}
        </p>
      </section>

      {server ? (
        <div className="flex flex-col gap-3">
          <Choice
            title="Wersja z innego urządzenia"
            detail={`${describe(server.state)} · zmieniona o ${time(server.updatedAt)}`}
            extra={last(server.state)}
            onClick={() => {
              if (server.id !== training.id) forgetTraining(training.id);
              onResolve({ id: server.id, state: server.state, base: { id: server.id, rev: server.rev }, dirty: false });
            }}
          />
          <Choice title="Wersja z tego urządzenia" detail={describe(training.state)} extra={last(training.state)} onClick={keepMine} />
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <Choice title="Graj dalej tutaj" detail={describe(training.state)} extra={last(training.state)} onClick={keepMine} />
          <Choice
            title="Odrzuć ten trening"
            detail="Rzutki z tego urządzenia nie zostaną zapisane."
            onClick={() => {
              forgetTraining(training.id);
              onResolve(null);
            }}
          />
        </div>
      )}
    </div>
  );
}

function Choice({ title, detail, extra, onClick }: { title: string; detail: string; extra?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-16 flex-col items-start rounded-2xl bg-surface-2 px-4 py-3 text-left ring-1 ring-line active:scale-[0.99]"
    >
      <span className="text-lg font-bold">{title}</span>
      <span className="text-sm text-muted">{detail}</span>
      {extra && <span className="text-sm text-muted">{extra}</span>}
    </button>
  );
}
