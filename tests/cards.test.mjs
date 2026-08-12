import assert from "node:assert/strict";
import { access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { CARDS, CATEGORIES } from "../lib/cards.mjs";

test("活动卡册包含 60 张不重复的卡牌", () => {
  assert.equal(CARDS.length, 60);
  assert.equal(new Set(CARDS.map(({ id }) => id)).size, 60);
});

test("四个类别数量符合官方活动", () => {
  for (const category of CATEGORIES) {
    assert.equal(CARDS.filter((card) => card.category === category.id).length, category.total);
  }
});

test("每张卡牌都有本地图标", async () => {
  const publicRoot = fileURLToPath(new URL("../public", import.meta.url));
  await Promise.all(CARDS.map(({ image }) => access(`${publicRoot}${image}`)));
});
