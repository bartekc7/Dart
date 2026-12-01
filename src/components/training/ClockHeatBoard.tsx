import { arcPath, BOARD_ORDER, BOARD_R as R, polar } from "@/lib/game/board";
import { clockBucket, clockName } from "@/lib/trainingInsights";

/*
 * Tarcza „Dookoła tarczy” jako mapa cieplna: cały sektor liczby ma kolor
 * wg liczby rzutek, których potrzebowała. Skala niebieski → żółty → czerwony
 * (ColorBrewer RdYlBu) jest czytelna przy daltonizmie, a w każdym sektorze
 * jest też liczba – kolor nigdy nie jest jedyną informacją. Tarcza ma własne
 * ciemne tło, więc wygląda tak samo w jasnym i ciemnym motywie.
 */

/** 1 rzutka … 5+ rzutek. */
export const CLOCK_SCALE = ["#2c7bb6", "#abd9e9", "#ffffbf", "#fdae61", "#d7191c"] as const;
const INK = ["#ffffff", "#10222e", "#2a2a10", "#2e1a06", "#ffffff"] as const;

const circle = (r: number) => `M${100 - r} 100a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1).replace(".", ","));

export function ClockHeatBoard({
  perField,
  label,
}: {
  /** Rzutki na pole 1–21 (indeks 0 = pole 1, 20 = Bull); może być średnią (ułamki). */
  perField: number[];
  label: string;
}) {
  const color = (field: number) => {
    const v = perField[field - 1];
    return v === undefined ? null : clockBucket(v) - 1;
  };
  const bull = color(21);
  return (
    <svg viewBox="0 0 200 200" className="mx-auto w-full max-w-[22rem]" role="img" aria-label={label}>
      <circle cx="100" cy="100" r="99.5" fill="#0d0e0f" />
      <circle cx="100" cy="100" r="98.6" fill="none" stroke="#f4f4f4" strokeWidth="0.7" />
      {BOARD_ORDER.map((n, i) => {
        const a1 = i * 18 - 9;
        const a2 = a1 + 18;
        const c = color(n);
        const [tx, ty] = polar(R.numbers, i * 18);
        const [vx, vy] = polar((R.tripleOut + R.doubleIn) / 2, i * 18);
        const v = perField[n - 1];
        return (
          <g key={n}>
            <path
              d={arcPath(R.outerBull, R.doubleOut, a1, a2)}
              fill={c === null ? "#2a2d30" : CLOCK_SCALE[c]}
              stroke="#0d0e0f"
              strokeWidth="1.1"
            >
              <title>{v === undefined ? `${n}: –` : `${n}: ${fmt(v)} rz.`}</title>
            </path>
            <text x={tx} y={ty} fill="#ffffff" fontSize="8.5" fontWeight="700" textAnchor="middle" dominantBaseline="central">
              {n}
            </text>
            {v !== undefined && (
              <text
                x={vx}
                y={vy}
                fill={INK[c!]}
                fontSize={fmt(v).length > 2 ? 7 : 9}
                fontWeight="800"
                textAnchor="middle"
                dominantBaseline="central"
                pointerEvents="none"
              >
                {fmt(v)}
              </text>
            )}
          </g>
        );
      })}
      {/* Delikatne pierścienie triple i double, żeby nadal wyglądało jak tarcza. */}
      <g fill="none" stroke="#0d0e0f" strokeOpacity="0.35" strokeWidth="0.6" pointerEvents="none">
        <path d={circle(R.tripleIn)} />
        <path d={circle(R.tripleOut)} />
        <path d={circle(R.doubleIn)} />
      </g>
      <path d={circle(R.outerBull)} fill={bull === null ? "#2a2d30" : CLOCK_SCALE[bull]} stroke="#0d0e0f" strokeWidth="1.1">
        <title>{`${clockName(21)}: ${perField[20] === undefined ? "–" : `${fmt(perField[20])} rz.`}`}</title>
      </path>
      {perField[20] !== undefined && (
        <text x="100" y="100.5" fill={INK[bull!]} fontSize="8" fontWeight="800" textAnchor="middle" dominantBaseline="central">
          {fmt(perField[20])}
        </text>
      )}
    </svg>
  );
}

/** Legenda skali: 1 … 5+ rzutek na pole. */
export function ClockLegend() {
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="flex items-center gap-2 text-xs text-muted">
        <span>szybko</span>
        <ol className="flex overflow-hidden rounded-lg ring-1 ring-line" aria-label="Skala: rzutek na pole">
          {CLOCK_SCALE.map((c, i) => (
            <li
              key={c}
              className="flex h-7 w-9 items-center justify-center font-mono text-sm font-bold"
              style={{ background: c, color: INK[i] }}
            >
              {i === 4 ? "5+" : i + 1}
            </li>
          ))}
        </ol>
        <span>wolno</span>
      </div>
      <p className="text-xs text-muted">liczba = rzutek potrzebnych na pole</p>
    </div>
  );
}
