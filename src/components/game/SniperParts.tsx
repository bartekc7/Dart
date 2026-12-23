"use client";

import { DARTS_PER_TURN } from "@/lib/game/engine";
import { sniperFieldName, sniperPart, type Sniper } from "@/lib/game/sniper";
import { DartSlots, FieldKey, NO_DARTS, type PendingDarts, type SavedSeries } from "./DartPad";

/** Środek belki rzucającego w Snajperze: pole do trafienia i która to seria. */
export function SniperHeadline({ s }: { s: Sniper }) {
  return (
    <>
      <p className="text-6xl leading-tight font-bold tabular-nums max-[380px]:text-5xl land:text-8xl">{sniperFieldName(s.field)}</p>
      <p className="mt-1 text-sm uppercase tracking-wider opacity-90">celuj · {sniperPart(s)}</p>
    </>
  );
}

/**
 * Wpisywanie serii w Snajperze: liczy się tylko wylosowane pole, więc wystarczą
 * pudło, trafienie, double i triple (środek: 25 i Bull). Po trzeciej rzutce seria się zapisuje.
 */
export function SniperPad({
  field,
  pending,
  saved,
  onPendingChange,
  onSubmit,
}: {
  field: number;
  pending: PendingDarts;
  saved: SavedSeries | null;
  onPendingChange: (p: PendingDarts) => void;
  onSubmit: (score: number, darts: number[], fields: string[]) => void;
}) {
  const { darts, labels } = pending;
  const total = darts.reduce((a, b) => a + b, 0);
  const center = field === 25;
  const keys = [
    { name: "Pudło", key: "0", points: 0 },
    { name: center ? "25" : "Trafienie", key: String(field), points: 1 },
    { name: center ? "Bull" : "Double", key: `D${field}`, points: 2 },
    ...(center ? [] : [{ name: "Triple", key: `T${field}`, points: 3 }]),
  ];

  function commit(points: number, key: string) {
    const next = { darts: [...darts, points], labels: [...labels, key] };
    try {
      navigator.vibrate?.(10);
    } catch {}
    if (next.darts.length < DARTS_PER_TURN) return onPendingChange(next);
    onPendingChange(NO_DARTS);
    onSubmit(total + points, next.darts, next.labels);
  }

  return (
    <div className="land:flex land:min-h-0 land:flex-1 land:flex-col">
      <DartSlots darts={darts} labels={labels} mult={1} total={total} saved={darts.length === 0 ? saved : null} narrow={false} />
      <div role="group" aria-label="Wynik rzutki" className="grid grid-cols-2 gap-2 land:flex-1 land:auto-rows-fr">
        {keys.map((k) => (
          <FieldKey key={k.name} big muted={k.points === 0} onClick={() => commit(k.points, k.key)} label={`${k.name}, ${k.points} pkt`}>
            <span className="flex flex-col">
              {k.name}
              <span className="text-sm font-semibold opacity-70">{k.points} pkt</span>
            </span>
          </FieldKey>
        ))}
      </div>
    </div>
  );
}
