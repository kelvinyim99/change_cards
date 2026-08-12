import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("production API never inserts demonstration profiles", async () => {
  const route = await readFile(new URL("../app/api/[...path]/route.ts", import.meta.url), "utf8");
  assert.doesNotMatch(route, /DEMO_PROFILES|INSERT OR IGNORE INTO profiles/);
  for (const id of ["moon-queen", "green-lightning", "night-builder"]) {
    assert.match(route, new RegExp(`DELETE FROM profiles[\\s\\S]*${id}`));
  }
});

test("data migration removes every former demonstration profile", async () => {
  const migration = await readFile(new URL("../drizzle/0001_remove_demo_profiles.sql", import.meta.url), "utf8");
  for (const id of ["moon-queen", "green-lightning", "night-builder"]) {
    assert.match(migration, new RegExp(id));
  }
});
