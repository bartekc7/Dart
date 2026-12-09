import { EVENT_TYPES, EVENTS_KEEP_DAYS, isEventType, warsawDay, type EventType } from "./events";

/**
 * Filtry rejestru zdarzeń w panelu admina: dzień (czas polski) i typy zdarzeń.
 * Wszystko siedzi w adresie (?dzien=2026-12-09&typ=app_open,duel_start),
 * więc działa bez JavaScriptu i da się wrócić strzałką przeglądarki.
 */

export interface AdminQuery {
  liga?: string;
  gracz?: string;
  /** YYYY-MM-DD; brak = dziś. */
  dzien?: string;
  /** Wybrane typy; puste = wszystkie. */
  typ?: readonly EventType[];
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Prawidłowy dzień z adresu albo dziś. Przyszłość też zamienia na dziś. */
export function parseDay(v: string | undefined, now = new Date()): string {
  const today = warsawDay(now);
  if (!v || !DAY_RE.test(v)) return today;
  const d = new Date(`${v}T12:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) return today;
  return v > today ? today : v;
}

/** Typy z adresu („a,b” albo kilka ?typ=), tylko znane, bez powtórzeń, w stałej kolejności. */
export function parseTypes(v: string | string[] | undefined): EventType[] {
  const raw = (Array.isArray(v) ? v : v ? [v] : []).flatMap((s) => s.split(","));
  const set = new Set(raw.map((s) => s.trim()).filter(isEventType));
  return (Object.keys(EVENT_TYPES) as EventType[]).filter((t) => set.has(t));
}

/** Dzień przesunięty o `n` dni (liczone w południe, więc zmiana czasu nie przeszkadza). */
export function shiftDay(day: string, n: number): string {
  return new Date(new Date(`${day}T12:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);
}

/** Najstarszy dzień, w którym mogą jeszcze być wpisy. */
export function oldestDay(now = new Date()): string {
  return shiftDay(warsawDay(now), -EVENTS_KEEP_DAYS);
}

/** „Dziś”, „Wczoraj” albo „pon., 7 grudnia” (z rokiem, gdy inny niż bieżący). */
export function dayLabel(day: string, now = new Date()): string {
  const today = warsawDay(now);
  if (day === today) return "Dziś";
  if (day === shiftDay(today, -1)) return "Wczoraj";
  const d = new Date(`${day}T12:00:00Z`);
  const sameYear = day.slice(0, 4) === today.slice(0, 4);
  const text = new Intl.DateTimeFormat("pl-PL", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "long",
    ...(sameYear ? {} : { year: "numeric" }),
  }).format(d);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Dotknięcie pigułki: z „wszystkich” wybiera tylko ten typ, potem dokłada/zdejmuje. */
export function toggleType(selected: readonly EventType[], type: EventType): EventType[] {
  const next = selected.includes(type) ? selected.filter((t) => t !== type) : [...selected, type];
  return parseTypes(next.join(","));
}

/** Adres panelu z filtrami; dzisiejszy dzień i „wszystkie typy” pomijamy, żeby adres był krótki. */
export function adminHref(q: AdminQuery, now = new Date()): string {
  const p = new URLSearchParams();
  if (q.liga) p.set("liga", q.liga);
  if (q.liga && q.gracz) p.set("gracz", q.gracz);
  if (q.dzien && q.dzien !== warsawDay(now)) p.set("dzien", q.dzien);
  if (q.typ?.length) p.set("typ", q.typ.join(","));
  const s = p.toString().replace(/%2C/g, ",");
  return s ? `/admin?${s}` : "/admin";
}
