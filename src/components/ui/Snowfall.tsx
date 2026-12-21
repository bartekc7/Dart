/**
 * Delikatnie padający śnieg nad ekranem (czekanie na graczy, podgląd gry, wyniki po grze).
 * Rysowany zawsze, widoczny tylko w motywie świątecznym (CSS: :root[data-festive] .snowfall),
 * nie łapie dotknięć, przy ograniczonym ruchu znika.
 */
const FLAKES: [number, number, number, number][] = [
  [3, 11, 0, 5],
  [11, 14, 6, 3],
  [19, 12, 2, 4],
  [27, 16, 9, 3],
  [35, 10, 4, 5],
  [43, 13, 11, 3],
  [51, 15, 1, 4],
  [59, 11, 7, 3],
  [67, 14, 3, 5],
  [75, 12, 10, 3],
  [83, 16, 5, 4],
  [91, 13, 8, 3],
  [97, 10, 12, 4],
  [7, 15, 13, 3],
  [47, 12, 14, 4],
  [71, 16, 2, 3],
];

export function Snowfall() {
  return (
    <div className="snowfall" aria-hidden>
      {FLAKES.map(([left, dur, delay, size], i) => (
        <i
          key={i}
          style={{
            left: `${left}%`,
            width: size,
            height: size,
            animationDuration: `${dur}s`,
            animationDelay: `-${delay}s`,
          }}
        />
      ))}
    </div>
  );
}
