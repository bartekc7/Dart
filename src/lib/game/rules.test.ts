import { describe, expect, it } from "vitest";
import { createGame, createMatch, createModeGame, createTeamGame } from "./engine";
import { gameRules } from "./rules";
import { drawTeams } from "./teams";

const P = ["a", "b", "c", "d", "e", "f"].map((id) => ({ id, name: id }));
const teamGame = (n: number) => createTeamGame(P, drawTeams(P.map((p) => p.id), n, "x"), 301);

describe("zasady rozgrywki", () => {
  it("opisują właśnie tę grę, z jej celem i liczbą serii", () => {
    const classic = gameRules(createGame(P, 170));
    expect(classic.title).toBe("Gra do 170");
    expect(classic.rules.join(" ")).toContain("170 punktami");
    expect(gameRules(createModeGame(P, "killer")).rules.join(" ")).toContain("3 życiami");
    expect(gameRules(createModeGame(P, "survival")).title).toBe("Przetrwanie");
    expect(gameRules(createModeGame(P, "sniper", 7)).rules.join(" ")).toContain("Po 7 seriach");
    expect(gameRules(createMatch(P.slice(0, 2), 201, { id: "t", no: 1 })).rules.join(" ")).toContain("201 punktami");
  });

  it("o dalszych miejscach w Wojnie drużyn mówią tylko przy 3 i więcej drużynach", () => {
    expect(gameRules(teamGame(2)).rules.join(" ")).not.toContain("Pozostałe");
    expect(gameRules(teamGame(3)).rules.join(" ")).toContain("Pozostałe");
  });
});
