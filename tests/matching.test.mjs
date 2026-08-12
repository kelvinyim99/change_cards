import assert from "node:assert/strict";
import test from "node:test";
import { findMatches } from "../lib/matching.mjs";

const cards = [
  { id: "archer", name: "弓箭手" },
  { id: "giant", name: "巨人" },
  { id: "wizard", name: "法师" },
];

test("只有双方都能提供重复卡时才标记为双向交换", () => {
  const current = { id: "a", inventory: { archer: 2, giant: 0 } };
  const partner = { id: "b", playerName: "B", inventory: { archer: 0, giant: 2 } };
  const [match] = findMatches(current, [current, partner], cards);
  assert.equal(match.possibleTrades, 1);
  assert.deepEqual(match.theyGive.map(({ id }) => id), ["giant"]);
  assert.deepEqual(match.youGive.map(({ id }) => id), ["archer"]);
});

test("单份卡牌不可被视为可交换重复卡", () => {
  const current = { id: "a", inventory: {} };
  const partner = { id: "b", playerName: "B", inventory: { giant: 1 } };
  assert.deepEqual(findMatches(current, [current, partner], cards), []);
});

test("只有单方能提供重复卡时不会产生匹配", () => {
  const current = { id: "a", inventory: { archer: 1, giant: 0 } };
  const partner = { id: "b", playerName: "B", inventory: { archer: 1, giant: 2 } };
  assert.deepEqual(findMatches(current, [current, partner], cards), []);
});
