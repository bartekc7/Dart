import { LEAGUE_CACHE_KEY } from "./leagueCache";
import { PLAYER_ICONS } from "./looks";

/**
 * Ikonka w animacji ładowania (gracz przeskakuje nad lecącą rzutką).
 * Bierzemy ikonkę gracza z lokalnej kopii ligi – ładowanie zwykle trwa
 * zanim liga przyjdzie z serwera. Gracz z kolorem zamiast ikonki, nowe albo
 * nieznane urządzenie: uciekający kogut (nie ma go wśród ikonek graczy,
 * więc nikt nie pomyśli, że to on).
 */
export const DEFAULT_LOADING_ICON = "🐓";

export function loadingIconFrom(rawCache: string | null): string {
  try {
    const icon = rawCache ? JSON.parse(rawCache)?.data?.me?.member?.icon : null;
    return typeof icon === "string" && PLAYER_ICONS.some((x) => x.icon === icon) ? icon : DEFAULT_LOADING_ICON;
  } catch {
    return DEFAULT_LOADING_ICON;
  }
}

export function readLoadingIcon(): string {
  try {
    return loadingIconFrom(typeof localStorage === "undefined" ? null : localStorage.getItem(LEAGUE_CACHE_KEY));
  } catch {
    return DEFAULT_LOADING_ICON;
  }
}
