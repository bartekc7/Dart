import { ELIMINATION, gameTitle, type GameMode } from "./modes";
import { TURKISH_LIVES } from "./turkish";
import type { GameState } from "./types";

export interface GameRules {
  icon: string;
  title: string;
  rules: string[];
}

const ICONS: Record<GameMode | "classic", string> = { classic: "🎯", killer: "⚔️", survival: "🏁", sniper: "🔭", teams: "🛡️", turkish: "❤️", match: "🏆" };

/** Pełne zasady właśnie tej rozgrywki, z jej celem, liczbą serii i drużyn (okno zasad w podglądzie). */
export function gameRules(game: GameState): GameRules {
  return {
    icon: ICONS[game.mode ?? "classic"],
    title: gameTitle(game.mode, game.settings.target),
    rules: rulesOf(game),
  };
}

function rulesOf({ mode, settings: { target }, teams }: GameState): string[] {
  switch (mode) {
    case undefined:
      return [
        `Każdy zaczyna z ${target} punktami i schodzi do równego zera. W kolejce rzuca się serię trzech rzutek.`,
        "Seria większa niż to, co zostało, się nie liczy. Kończyć można dowolnym polem, nie musi to być double.",
        "Kto pierwszy zejdzie do zera, wygrywa. Pozostali grają dalej o kolejne miejsca.",
      ];
    case "killer":
      return [
        `Każdy zaczyna z ${ELIMINATION.killer.lives} życiami. W rundzie każdy rzuca jedną serię, liczy się suma punktów.`,
        "Po rundzie słabsza połowa graczy traci po jednym życiu (z 5 osób tracą 2). Remis rozstrzyga dogrywka.",
        "Kto straci wszystkie życia, odpada. Wygrywa ostatni gracz z życiem.",
      ];
    case "survival":
      return [
        "W rundzie każdy rzuca jedną serię, liczy się suma punktów.",
        "Po rundzie odpada osoba z najmniejszą liczbą punktów. Przy remisie remisujący rzucają dogrywkę.",
        "Wygrywa ostatni gracz.",
      ];
    case "sniper":
      return [
        "W każdej serii wszyscy celują w to samo wylosowane pole: 1–20 albo środek.",
        "Trafienie to 1 punkt, double 2, triple 3. W środku 25 daje 1 punkt, a Bull 2. Inne pola to 0.",
        `Po ${target} seriach wygrywa najwięcej punktów. Każdy remis rozstrzyga dogrywka w nowe pole, a o pierwsze miejsce gra się na końcu.`,
      ];
    case "turkish":
      return [
        `Każdy zaczyna z ${TURKISH_LIVES} życiami i ma wylosowany numer od 1 do 20. Rzuca się serię trzech rzutek.`,
        "Trafienie w numer innego gracza zabiera mu 1 życie, double 2, triple 3. Trafienie we własny numer zabiera życie Tobie.",
        `W swojej serii możesz się leczyć: 25 daje 1 życie, Bull 2, najwyżej do ${TURKISH_LIVES}.`,
        "Kto straci wszystkie życia, odpada. Wygrywa ostatni gracz z życiem.",
      ];
    case "match":
      return [
        `Obie osoby zaczynają z ${target} punktami i schodzą do równego zera. Zaczyna osoba niżej w rankingu.`,
        "Seria większa niż to, co zostało, się nie liczy. Kończyć można dowolnym polem, nie musi to być double.",
        "Kto pierwszy zejdzie do zera, wygrywa mecz. W drabince przechodzi dalej, a przegrana osoba odpada.",
      ];
    case "teams":
      return [
        `Każda drużyna ma wspólne ${target} punktów i schodzi do równego zera.`,
        "Drużyny rzucają na zmianę, a w drużynie co rundę rzuca kolejna osoba.",
        "Seria większa niż to, co zostało drużynie, się nie liczy.",
        `Wygrywa drużyna, która pierwsza zejdzie do zera.${(teams?.length ?? 0) > 2 ? " Pozostałe grają dalej o kolejne miejsca." : ""}`,
      ];
  }
}
