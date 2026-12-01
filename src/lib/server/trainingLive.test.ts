import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ensureSchema } from "./db";
import { createLeague, joinLeague, newDeviceToken, requireMe, type Me } from "./league";
import { deleteLiveTraining, getLiveTraining, myTrainings, putLiveTraining, saveTraining } from "./training";
import { addAim, startTraining, type TrainingState } from "../training";

/** Testy na prawdziwym Postgresie (TEST_DATABASE_URL), we własnym schemacie. */
const url = process.env.TEST_DATABASE_URL;

const aim = (n: number, startedAt = Date.now() - 60_000): TrainingState => {
  let s = startTraining("aim", "20", Math.random, startedAt);
  for (let i = 0; i < n; i++) s = addAim(s, i % 2 ? "T" : "S");
  return s;
};

describe.skipIf(!url)("trening w toku na serwerze", () => {
  let db: Pool;
  let ania: Me;
  let bartek: Me;
  const t0 = Date.now() - 60_000;

  beforeAll(async () => {
    db = new Pool({ connectionString: url, options: "-c search_path=training_live_test" });
    await db.query("drop schema if exists training_live_test cascade; create schema training_live_test;");
    await ensureSchema(db);
    await ensureSchema(db);
    const a = newDeviceToken();
    const b = newDeviceToken();
    await createLeague(db, a, "Biuro", "Ania");
    ania = await requireMe(db, a);
    await joinLeague(db, b, ania.league.joinCode, "Bartek");
    bartek = await requireMe(db, b);
  });
  afterAll(() => db?.end());

  it("pierwszy zapis tworzy wersję 1, kolejne tylko na aktualnej wersji", async () => {
    expect(await getLiveTraining(db, ania)).toBeNull();
    expect(await putLiveTraining(db, ania, { id: "t1", data: aim(1, t0), base: null })).toEqual({ ok: true, rev: 1 });
    expect(await putLiveTraining(db, ania, { id: "t1", data: aim(2, t0), base: { id: "t1", rev: 1 } })).toEqual({ ok: true, rev: 2 });
    const live = await getLiveTraining(db, ania);
    expect(live).toMatchObject({ id: "t1", rev: 2 });
    expect(live!.state).toEqual(aim(2, t0));
    // Inny gracz nie widzi cudzego treningu.
    expect(await getLiveTraining(db, bartek)).toBeNull();
  });

  it("zapis na starej wersji nic nie nadpisuje i zwraca to, co jest na serwerze", async () => {
    const r = await putLiveTraining(db, ania, { id: "t1", data: aim(5, t0), base: { id: "t1", rev: 1 } });
    expect(r).toMatchObject({ ok: false, server: { id: "t1", rev: 2 } });
    const r2 = await putLiveTraining(db, ania, { id: "inny", data: aim(1, t0), base: null });
    expect(r2).toMatchObject({ ok: false, server: { id: "t1", rev: 2 } });
    // Ta sama liczba wersji, ale inny trening – też konflikt.
    const r3 = await putLiveTraining(db, ania, { id: "t1", data: aim(3, t0), base: { id: "x", rev: 2 } });
    expect(r3.ok).toBe(false);
    expect((await getLiveTraining(db, ania))!.state).toEqual(aim(2, t0));
  });

  it("odrzuca zakończony i nieprawidłowy trening", async () => {
    await expect(putLiveTraining(db, ania, { id: "t1", data: aim(30, t0), base: { id: "t1", rev: 2 } })).rejects.toThrow();
    await expect(putLiveTraining(db, ania, { id: "t1", data: { mode: "aim" }, base: { id: "t1", rev: 2 } })).rejects.toThrow();
    await expect(putLiveTraining(db, ania, { id: "t1", data: aim(1, t0), base: { id: "t1", rev: "2" } })).rejects.toThrow();
  });

  it("trening w toku nie trafia do historii ani rekordów", async () => {
    expect(await myTrainings(db, ania)).toEqual([]);
    const { rows } = await db.query("select count(*)::int as n from trainings");
    expect(rows[0].n).toBe(0);
  });

  it("zakończenie zapisuje trening i usuwa wersję w toku", async () => {
    await saveTraining(db, ania, { id: "t1", data: aim(30, t0) });
    expect(await getLiveTraining(db, ania)).toBeNull();
    expect((await myTrainings(db, ania)).map((t) => t.id)).toEqual(["t1"]);
  });

  it("zapis innego treningu nie kasuje wersji w toku, przerwanie kasuje tylko swój", async () => {
    expect(await putLiveTraining(db, ania, { id: "t2", data: aim(1, t0), base: null })).toEqual({ ok: true, rev: 1 });
    await saveTraining(db, ania, { id: "t1", data: aim(30, t0) }); // ponowny zapis starego (np. po cofnięciu)
    expect(await getLiveTraining(db, ania)).toMatchObject({ id: "t2" });
    await deleteLiveTraining(db, ania, "t1");
    await deleteLiveTraining(db, bartek, "t2");
    expect(await getLiveTraining(db, ania)).toMatchObject({ id: "t2" });
    await deleteLiveTraining(db, ania, "t2");
    expect(await getLiveTraining(db, ania)).toBeNull();
  });

  it("nie da się podpiąć pod id cudzego zapisanego treningu", async () => {
    await expect(putLiveTraining(db, bartek, { id: "t1", data: aim(1, t0), base: null })).rejects.toThrow();
  });

  it("zapisane treningi i ich wyniki zostają bez zmian", async () => {
    const list = await myTrainings(db, ania);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: "t1", mode: "aim", variant: "20" });
  });
});
