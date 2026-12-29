/** Gry na eliminację. */
export type EliminationMode = "killer" | "survival";
/** Rodzaje gier obok zwykłej gry „do równego”. Bez Reacta i bez bazy. */
export type GameMode = EliminationMode | "sniper" | "teams" | "match" | "turkish";

export interface ModeInfo {
  name: string;
  /** Zasady w dwóch, trzech zdaniach (ekran nowej gry). */
  rules: string;
}

export const MODES: Record<GameMode, ModeInfo> = {
  killer: {
    name: "Killer",
    rules: "Każdy ma 3 życia. Po każdej rundzie słabsza połowa traci jedno. Wygrywa ostatni gracz z życiem.",
  },
  survival: {
    name: "Przetrwanie",
    rules: "Po każdej rundzie odpada osoba z najmniejszą liczbą punktów. Wygrywa ostatni gracz.",
  },
  sniper: {
    name: "Snajper",
    rules: "W każdej serii wszyscy celują w to samo wylosowane pole. Trafienie to 1 punkt, double 2, triple 3. Wygrywa najwięcej punktów.",
  },
  teams: {
    name: "Wojna drużyn",
    rules: "Drużyna schodzi wspólnie do zera, a gracze rzucają na zmianę. Seria za duża się nie liczy.",
  },
  turkish: {
    name: "Turkish Tournament",
    rules: "Każdy ma 10 żyć i wylosowany numer. Trafiaj w numery rywali, a we własny lepiej nie. Wygrywa ostatni gracz z życiem.",
  },
  match: {
    name: "Mecz turniejowy",
    rules: "Dwie osoby grają do równego zera. Przegrany odpada, a zwycięzca przechodzi dalej.",
  },
};

export interface EliminationRules {
  /** Ile żyć ma gracz na start. */
  lives: number;
  /** Ilu graczy przegrywa rundę, gdy gra jeszcze `alive` osób. */
  losers: (alive: number) => number;
}

export const ELIMINATION: Record<EliminationMode, EliminationRules> = {
  killer: { lives: 3, losers: (alive) => Math.max(1, Math.floor(alive / 2)) },
  survival: { lives: 1, losers: () => 1 },
};

/** Ile serii można wybrać w Snajperze (zapisane w `settings.target`). */
export const SNIPER_SERIES = [5, 7, 10];

export function isGameMode(v: unknown): v is GameMode {
  return typeof v === "string" && Object.hasOwn(MODES, v);
}

/** Czy w tej grze schodzi się do równego zera (zwykła gra, Wojna drużyn i mecz turniejowy). */
export function countsDown(mode: GameMode | undefined): boolean {
  return !mode || mode === "teams" || mode === "match";
}

/** „Gra do 101”, „Killer”, „Snajper, 5 serii” albo „Wojna drużyn do 301” – nazwa gry na ekranach i w powiadomieniu. */
export function gameTitle(mode: GameMode | undefined, target: number): string {
  if (!mode) return `Gra do ${target}`;
  if (mode === "teams" || mode === "match") return `${MODES[mode].name} do ${target}`;
  return mode === "sniper" ? `${MODES.sniper.name}, ${target} serii` : MODES[mode].name;
}
