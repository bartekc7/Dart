import { describe, expect, it } from "vitest";
import { addAim, addCheckout, endFree, addFree, startTraining, type TrainingState } from "./training";
import { reconcile, sameState, type ServerTraining } from "./trainingSync";
import type { StoredTraining } from "./game/storage";

const aim = (n: number): TrainingState => {
  let s = startTraining("aim", "20", Math.random, 1000);
  for (let i = 0; i < n; i++) s = addAim(s, "S");
  return s;
};
const srv = (id: string, rev: number, s: TrainingState): ServerTraining => ({ id, state: s, rev, updatedAt: 5 });
const clean = (id: string, rev: number, s: TrainingState): StoredTraining => ({ id, state: s, base: { id, rev }, dirty: false });

describe("synchronizacja treningu w toku", () => {
  it("urządzenie bez treningu bierze trening z serwera (Wróć do treningu na komputerze)", () => {
    expect(reconcile(null, srv("a", 3, aim(2)))).toEqual({ kind: "set", value: clean("a", 3, aim(2)) });
    expect(reconcile(null, null)).toEqual({ kind: "none" });
  });

  it("bez własnych zmian bierze nowszą wersję z drugiego urządzenia", () => {
    expect(reconcile(clean("a", 3, aim(2)), srv("a", 3, aim(2)))).toEqual({ kind: "none" });
    expect(reconcile(clean("a", 3, aim(2)), srv("a", 5, aim(4)))).toEqual({ kind: "set", value: clean("a", 5, aim(4)) });
    // Na drugim urządzeniu zaczęto nowy trening (stary przerwano / zakończono).
    expect(reconcile(clean("a", 3, aim(2)), srv("b", 1, aim(0)))).toEqual({ kind: "set", value: clean("b", 1, aim(0)) });
  });

  it("bez własnych zmian: trening zniknął z serwera = zakończony / przerwany gdzie indziej", () => {
    expect(reconcile(clean("a", 3, aim(2)), null)).toEqual({ kind: "set", value: null });
  });

  it("własne zmiany na aktualnej wersji serwera – wysyła", () => {
    expect(reconcile({ ...clean("a", 3, aim(3)), dirty: true }, srv("a", 3, aim(2)))).toEqual({ kind: "push" });
    expect(reconcile({ id: "a", state: aim(1), base: null, dirty: true }, null)).toEqual({ kind: "push" });
  });

  it("zapis sprzed tej wersji aplikacji (bez base) traktuje jak niewysłany", () => {
    expect(reconcile({ id: "a", state: aim(1) }, null)).toEqual({ kind: "push" });
  });

  it("zmiany na obu urządzeniach – pytanie, nic nie ginie", () => {
    const mine: StoredTraining = { ...clean("a", 3, aim(3)), dirty: true };
    const other = srv("a", 4, aim(5));
    expect(reconcile(mine, other)).toEqual({ kind: "set", value: { ...mine, conflict: { server: other } } });
    // Tutaj rzutki bez sieci, a tam trening zakończono / przerwano.
    expect(reconcile(mine, null)).toEqual({ kind: "set", value: { ...mine, conflict: { server: null } } });
    // Offline zaczęty nowy trening, a na serwerze jest inny.
    const fresh: StoredTraining = { id: "n", state: aim(1), base: null, dirty: true };
    expect(reconcile(fresh, other)).toEqual({ kind: "set", value: { ...fresh, conflict: { server: other } } });
  });

  it("zapis doszedł, ale odpowiedź nie – ta sama treść to nie konflikt", () => {
    const mine: StoredTraining = { ...clean("a", 3, aim(3)), dirty: true };
    expect(reconcile(mine, srv("a", 4, aim(3)))).toEqual({ kind: "set", value: clean("a", 4, aim(3)) });
  });

  it("czekające pytanie: odświeża wersję z serwera, znika gdy wersje się zrównały", () => {
    const mine: StoredTraining = { ...clean("a", 3, aim(3)), dirty: true, conflict: { server: srv("a", 4, aim(5)) } };
    expect(reconcile(mine, srv("a", 4, aim(5)))).toEqual({ kind: "none" });
    expect(reconcile(mine, srv("a", 6, aim(7)))).toEqual({
      kind: "set",
      value: { ...mine, conflict: { server: srv("a", 6, aim(7)) } },
    });
    expect(reconcile(mine, srv("a", 7, aim(3)))).toEqual({ kind: "set", value: clean("a", 7, aim(3)) });
  });

  it("zakończonego treningu (ekran wyniku) synchronizacja nie rusza", () => {
    let s = startTraining("free", "20", Math.random, 1);
    s = endFree(addFree(s, "T20"));
    expect(reconcile({ id: "a", state: s, base: { id: "a", rev: 1 }, dirty: true }, null)).toEqual({ kind: "none" });
    expect(reconcile({ id: "a", state: s, base: null, dirty: false }, srv("b", 1, aim(1)))).toEqual({ kind: "none" });
  });

  it("porównanie stanu nie zależy od kolejności pól", () => {
    const a = addCheckout(startTraining("checkout", "20", () => 0.5, 1), true);
    const b = Object.fromEntries(Object.entries(a).reverse()) as TrainingState;
    expect(sameState(a, b)).toBe(true);
    expect(sameState(aim(1), aim(2))).toBe(false);
  });
});
