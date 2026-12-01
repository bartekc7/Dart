import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ensureSchema, isTransientDbError } from "./db";

/**
 * Kilka świeżo uruchomionych funkcji naraz zakłada tabele. Bez blokady Postgres
 * zgłaszał „deadlock detected”, a telefon pokazywał „Nie udało się wczytać ligi”.
 * Uruchom z TEST_DATABASE_URL (jak league.test.ts).
 */
const url = process.env.TEST_DATABASE_URL;

describe("błędy przejściowe bazy", () => {
  it("deadlock i zerwane połączenie są przejściowe, zwykły błąd – nie", () => {
    expect(isTransientDbError({ code: "40P01" })).toBe(true);
    expect(isTransientDbError({ code: "57P01" })).toBe(true);
    expect(isTransientDbError({ code: "23505" })).toBe(false);
    expect(isTransientDbError(new Error("x"))).toBe(false);
    expect(isTransientDbError(null)).toBe(false);
  });
});

describe.skipIf(!url)("zakładanie tabel przy zimnym starcie", () => {
  let pools: Pool[] = [];

  beforeAll(async () => {
    const admin = new Pool({ connectionString: url });
    await admin.query("drop schema if exists schema_race cascade; create schema schema_race;");
    await admin.end();
    // Każda pula = osobna funkcja Vercela z własnym połączeniem.
    pools = Array.from({ length: 6 }, () => new Pool({ connectionString: url, options: "-c search_path=schema_race", max: 1 }));
  });
  afterAll(async () => {
    const admin = new Pool({ connectionString: url });
    await admin.query("drop schema if exists schema_race cascade");
    await admin.end();
    await Promise.all(pools.map((p) => p.end()));
  });

  it("kilka startów naraz – bez deadlocka, dwa razy z rzędu", async () => {
    for (let round = 0; round < 2; round++) {
      await expect(Promise.all(pools.map((p) => ensureSchema(p, [])))).resolves.toBeDefined();
    }
    const { rows } = await pools[0].query(
      "select count(*)::int as n from information_schema.tables where table_schema = 'schema_race'",
    );
    expect(rows[0].n).toBeGreaterThan(10);
  });
});
