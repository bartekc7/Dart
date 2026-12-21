import type { RankingRow } from "./history";

/**
 * Kolejność rzucania w nowej grze ligi (ustawia organizator, domyślnie "reverse"):
 * - "manual" – jak dotąd: kolejność wyboru, strzałki i 🎲 losowanie,
 * - "ranking" – jak w F1: najlepszy z rankingu rzuca pierwszy,
 * - "reverse" – od najsłabszego w rankingu, najlepsi rzucają na końcu.
 */
export type OrderMode = "manual" | "ranking" | "reverse";

export const ORDER_MODES: OrderMode[] = ["manual", "ranking", "reverse"];

export function toOrderMode(v: unknown): OrderMode {
  return v === "ranking" || v === "manual" ? v : "reverse";
}

/**
 * Układa graczy wg rankingu. Gracz bez miejsca w rankingu liczy się jak
 * najsłabszy (w „ranking” na końcu, w „reverse” na początku); kilku takich
 * zostaje w kolejności wyboru. W trybie "manual" nic nie zmienia.
 */
export function orderPlayers(ids: string[], rows: RankingRow[], mode: OrderMode): string[] {
  if (mode === "manual") return ids;
  const pos = new Map<string, number>();
  rows.forEach((r, i) => r.id && pos.set(r.id, i));
  const rank = (id: string) => pos.get(id) ?? Infinity;
  const best = ids
    .map((id, i) => ({ id, i }))
    .sort((a, b) => rank(a.id) - rank(b.id) || a.i - b.i)
    .map((x) => x.id);
  if (mode === "ranking") return best;
  // Od najsłabszego: odwracamy tylko sklasyfikowanych, nowi idą na początek w kolejności wyboru.
  const ranked = best.filter((id) => pos.has(id));
  const unranked = best.filter((id) => !pos.has(id));
  return [...unranked, ...ranked.reverse()];
}
