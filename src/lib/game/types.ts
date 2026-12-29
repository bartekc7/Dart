/**
 * Model rozgrywki. Celowo bez zależności od Reacta i bazy danych,
 * żeby ten sam kod działał w przeglądarce (krok 2), na serwerze
 * przy zapisie do Postgresa (krok 3) i przy podglądzie na żywo (krok 4).
 */

import type { GameMode } from "./modes";

export type PlayerId = string;

export interface Player {
  id: PlayerId;
  name: string;
}

/** Drużyna w Wojnie drużyn. */
export interface Team {
  name: string;
  color: string;
  /** Skład w kolejności rzucania. */
  players: PlayerId[];
}

/** Mecz turnieju: identyfikator turnieju i numer meczu w drabince. */
export interface MatchRef {
  id: string;
  no: number;
}

export interface GameSettings {
  /** Liczba punktów do zdobycia „do równego”, np. 101. W Snajperze liczba serii, w grach na eliminację 0. */
  target: number;
}

export interface Turn {
  playerId: PlayerId;
  /** Suma punktów wpisana za serię (0–180). */
  scored: number;
  /** true, gdy seria przekroczyła cel i się nie liczy. */
  bust: boolean;
  /**
   * Punkty z kolejnych rzutek (1–3), gdy wpisywano każdą osobno.
   * Brak = wpisano tylko sumę serii.
   */
  darts?: number[];
  /**
   * Pola trafione kolejnymi rzutkami, np. ["T20", "5", "D25"] („0” = pudło).
   * Zapisywane od wprowadzenia tarczy trafień; starsze serie ich nie mają.
   */
  fields?: string[];
  /**
   * Kiedy seria została zapisana (ms od 1970, zegar telefonu liczącego).
   * Ostatnia seria gracza, który skończył, to jego czas zakończenia.
   * Starsze gry tego nie mają.
   */
  at?: number;
  /** Turkish Tournament: zmiany żyć w serii, po kolei (−1…−3 trafienie, +1/+2 leczenie). */
  hits?: { to: PlayerId; by: number }[];
  /** Turkish Tournament: kolejka przekazana przyciskiem „Następny gracz”. */
  done?: true;
}

export interface GameState {
  /** Identyfikator gry (do historii). */
  id?: string;
  settings: GameSettings;
  /** Rodzaj gry (Killer, Przetrwanie, Snajper, Wojna drużyn, mecz turniejowy); brak = zwykła gra „do równego”. */
  mode?: GameMode;
  /** Drużyny (tylko Wojna drużyn). */
  teams?: Team[];
  /** Który to mecz którego turnieju (tylko mecz turniejowy). */
  tournament?: MatchRef;
  /** Gracze w kolejności rzucania. */
  players: Player[];
  /**
   * Wszystkie serie po kolei. Kolejność miejsc i to, kto rzuca,
   * wyliczamy z tej listy, więc cofnięcie serii zawsze jest spójne.
   */
  turns: Turn[];
  /**
   * Gra zakończona przyciskiem „Zakończ grę”, zanim wszyscy skończyli.
   * Pozostali dostają miejsca według tego, ile im zostało.
   */
  endedEarly?: boolean;
  /** Pierwsza rzutka gry (ms od 1970). Czas gry liczymy od niej do ostatniej serii. */
  startedAt?: number;
  /**
   * Gra czeka, aż wybrani gracze potwierdzą udział na swoich telefonach
   * (zaproszenia). Do tego czasu nie da się wpisywać punktów.
   */
  waiting?: boolean;
}

export interface Placement {
  player: Player;
  /** 1 = pierwsze miejsce. */
  place: number;
  /** Ile serii rzucił. */
  rounds: number;
  /** Ile zostało (0 dla tych, którzy trafili równo). */
  remaining: number;
  /** true, gdy trafił równo w cel. */
  finished: boolean;
  /** Gra na eliminację: w której rundzie odpadł (brak u zwycięzcy). */
  outRound?: number;
}

/** Jak wpisywać serię: sama suma (domyślnie) albo każda z trzech rzutek osobno. */
export type EntryMode = "sum" | "darts";
