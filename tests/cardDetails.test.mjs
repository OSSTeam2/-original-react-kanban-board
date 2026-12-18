import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";

let vite;
let Card;
const lms = {
  id: "example",
  title: "검수용 과제",
  course: "예시 과목",
  column: "진행 중",
  source: "lms",
  priority: "high",
  labels: ["태그 테스트"],
  dueDate: "2026-12-16T23:59:00+09:00",
  pointsPossible: 20,
  lmsUrl: "https://example.test/assignments/1",
};

before(async () => {
  vite = await createServer({
    configFile: false,
    plugins: [react()],
    appType: "custom",
    server: { middlewareMode: true, hmr: false, watch: null },
  });
  ({ default: Card } = await vite.ssrLoadModule("/src/components/Card.jsx"));
});

after(async () => {
  await vite?.close();
});

function render(fields, mobile = false) {
  return renderToStaticMarkup(createElement(Card, {
    card: { ...lms, ...fields },
    mobile,
    nowMs: Date.parse("2026-12-16T23:00:00+09:00"),
  }));
}

test("LMS 미완료 카드는 안내만 펼치고 모바일 이동과 과제 링크를 유지한다", () => {
  const html = render({ description: "안내 본문" }, true);
  assert.match(html, /마감 임박/);
  assert.match(html, /안내 본문/);
  assert.match(html, /자세히/);
  assert.match(html, /시작 전으로/);
  assert.match(html, /LMS에서 열기/);
  assert.doesNotMatch(html, /우선순위|태그 테스트|배점|동기화하면 완료/);
});

test("LMS 완료 카드는 제출과 점수를 남기고 펼쳐도 과거 마감일을 반복하지 않는다", () => {
  const html = render({
    column: "제출 완료", submitted: true, score: 18,
    submittedAt: "2026-12-16T18:20:00+09:00", description: "완료 과제 안내",
  });
  assert.match(html, /LMS 제출 확인/);
  assert.match(html, /18:20 제출/);
  assert.match(html, /18\/20점/);
  assert.match(html, /LMS에서 확인/);
  assert.match(html, /완료 과제 안내/);
  assert.doesNotMatch(html, /우선순위|태그 테스트|마감:|이동할 수 없습니다/);
});

test("비어 있는 LMS 상세는 숨기되 성적 예외와 직접 작성한 내용 및 관리는 유지한다", () => {
  const empty = render({ description: " \n  " });
  assert.doesNotMatch(empty, /자세히|aria-controls/);
  assert.match(empty, /LMS에서 열기/);
  const omitted = render({ omitFromFinalGrade: true });
  assert.match(omitted, /자세히/);
  assert.match(omitted, /최종 성적 미반영/);
  const markedWithoutSubmission = render({ pointsPossible: 20, score: 0 });
  assert.match(markedWithoutSubmission, /0 \/ 20점/);
  const manual = render({ source: "manual", description: "내 메모" });
  assert.match(manual, /내 메모/);
  assert.match(manual, /태그 테스트/);
  assert.match(manual, /과제 수정/);
  assert.match(manual, /과제 삭제/);
});

test("LMS 제출 완료 카드는 깔끔한 제출완!·지각! 도장과 채점 배지를 함께 표시한다", () => {
  const lateHtml = render({
    column: "제출 완료",
    submitted: true,
    late: true,
    score: 16,
    pointsPossible: 20,
    submittedAt: "2026-12-16T23:59:00+09:00",
  });
  assert.match(lateHtml, /제출완!/);
  assert.match(lateHtml, /지각!/);
  assert.match(lateHtml, /16\/20점/);
  assert.match(lateHtml, /80%/);
});
