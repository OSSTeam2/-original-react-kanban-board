import { it } from "node:test";
import assert from "node:assert/strict";
import { INITIAL_FILTERS, filterTasks, relaxFiltersForCard } from "../src/utils/taskFilters.js";
import { createCard, getDemoLmsItems } from "../src/utils/data.js";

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

it("바로 보기 이동 시 48시간 마감 필터에 가려진 D-3(60시간) 카드가 보이도록 onlyUrgent를 자동 해제한다", () => {
  const card60h = createCard({
    id: "due-60h",
    title: "60시간 뒤 과제",
    course: "오픈소스 스튜디오",
    dueDate: new Date(now + 60 * 3600 * 1000).toISOString(),
    submitted: false,
  });
  const card12h = createCard({
    id: "due-12h",
    title: "12시간 뒤 과제",
    course: "오픈소스 스튜디오",
    dueDate: new Date(now + 12 * 3600 * 1000).toISOString(),
    submitted: false,
  });
  const activeFilters = { course: "데이터구조", query: "AVL", onlyUrgent: true };

  // 48시간 필터가 켜져 있을 때 60시간 뒤(D-3) 카드로 바로 보기 → onlyUrgent 포함 가리는 필터 자동 해제
  const relaxedFor60h = relaxFiltersForCard(activeFilters, card60h, 48, now);
  assert.deepEqual(relaxedFor60h, { course: "all", query: "", onlyUrgent: false });
  assert.equal(
    filterTasks([card60h, card12h], relaxedFor60h, 48, now).filteredCards.some((c) => c.id === "due-60h"),
    true
  );

  // 48시간 이내(12시간 뒤) 카드로 바로 보기 → onlyUrgent는 그대로 유지
  const relaxedFor12h = relaxFiltersForCard(
    { course: "오픈소스 스튜디오", query: "12시간", onlyUrgent: true },
    card12h,
    48,
    now
  );
  assert.deepEqual(relaxedFor12h, { course: "오픈소스 스튜디오", query: "12시간", onlyUrgent: true });
});
