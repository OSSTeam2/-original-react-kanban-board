import { it } from "node:test";
import assert from "node:assert/strict";
import { INITIAL_FILTERS, filterTasks } from "../src/utils/taskFilters.js";
import { getDemoLmsItems } from "../src/utils/data.js";

const now = new Date(2026, 11, 15, 12).getTime();
const cards = getDemoLmsItems(now);
const select = (filters, hours = 48) =>
  filterTasks(cards, { ...INITIAL_FILTERS, ...filters }, hours, now);

it("제목과 과목명 검색은 공백과 영문 대소문자를 무시하고 한글 일부도 찾는다", () => {
  for (const query of ["avl", " AVL ", "탐색 트리", "데이터구조"]) {
    assert.deepEqual(select({ query }).filteredCards.map(c => c.lmsId), ["demo-103"]);
  }
  assert.deepEqual(select({ query: "운영체제" }).filteredCards.map(c => c.lmsId), ["demo-104"]);
  assert.equal(select({ query: "  " }).filteredCards.length, cards.length);
});

it("마감 건수와 결과는 과목·제목·임박 기준을 함께 따르고 원본은 그대로다", () => {
  const original = structuredClone(cards);
  const filters = { course: "오픈소스 스튜디오", onlyUrgent: true };
  assert.equal(select({}).urgentCount, 2);
  assert.equal(select({ course: "운영체제" }).urgentCount, 0);
  assert.equal(select({ ...filters, query: "AVL" }).filteredCards.length, 0);
  assert.equal(select({ ...filters, query: "MVP" }).urgentCount, 1);
  assert.equal(select(filters, 24).urgentCount, 0);
  assert.equal(select(filters).filteredCards.length, 1);
  assert.equal(select({ ...filters, onlyUrgent: false }).filteredCards.length, 3);
  assert.deepEqual(cards, original);
});
