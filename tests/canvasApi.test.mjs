import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import { fetchMyLmsAssignments, getNextPagePath } from "../src/canvasApi.js";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function jsonResponse(body, link) {
  return {
    ok: true,
    status: 200,
    headers: { get: (name) => (name === "content-type" ? "application/json" : name === "link" ? link ?? null : null) },
    json: async () => body,
  };
}

describe("Canvas 페이지네이션", () => {
  it("Link 헤더의 next 주소를 프록시 경로로 바꾼다", () => {
    const link =
      '<https://lms.example.edu/api/v1/courses?page=1&per_page=50>; rel="current", ' +
      '<https://lms.example.edu/api/v1/courses?page=2&per_page=50>; rel="next"';
    assert.equal(getNextPagePath(link), "/canvas-api/courses?page=2&per_page=50");
    assert.equal(getNextPagePath('<https://x/api/v1/courses?page=1>; rel="last"'), null);
    assert.equal(getNextPagePath(null), null);
  });

  it("과제가 여러 페이지에 걸쳐 있어도 모두 가져온다", async () => {
    const calls = [];
    const assignment = (id) => ({ id, name: `과제 ${id}`, published: true, due_at: null });
    globalThis.fetch = async (path) => {
      calls.push(path);
      if (path.startsWith("/canvas-api/courses?")) return jsonResponse([{ id: 1, name: "오픈소스" }]);
      if (path.includes("page=2")) return jsonResponse([assignment(51), assignment(52)]);
      return jsonResponse(
        Array.from({ length: 50 }, (_, i) => assignment(i + 1)),
        '<https://lms.example.edu/api/v1/courses/1/assignments?page=2&per_page=50>; rel="next"'
      );
    };

    const result = await fetchMyLmsAssignments();
    assert.equal(result.items.length, 52);
    assert.equal(calls.filter((c) => c.includes("/assignments")).length, 2);
  });

  it("과목이 여러 페이지에 걸쳐 있어도 모두 가져온다", async () => {
    globalThis.fetch = async (path) => {
      if (path.includes("/assignments")) return jsonResponse([]);
      if (path.includes("page=2")) return jsonResponse([{ id: 2, name: "과목 B" }]);
      return jsonResponse(
        [{ id: 1, name: "과목 A" }],
        '<https://lms.example.edu/api/v1/courses?page=2&per_page=50>; rel="next"'
      );
    };
    const result = await fetchMyLmsAssignments();
    assert.equal(result.courseCount, 2);
  });
  it("다음 페이지의 과목까지 공식 성적을 유지한다", async () => {
    const course = (id, name, score) => ({
      id, name,
      enrollments: [{ computed_current_score: score, computed_final_score: score - 5, computed_current_grade: "B" }],
    });
    globalThis.fetch = async (path) => {
      if (path.includes("/assignments")) return jsonResponse([]);
      assert.ok(path.includes("include[]=total_scores"));
      if (path.includes("page=2")) return jsonResponse([course(2, "과목 B", 87)]);
      return jsonResponse(
        [course(1, "과목 A", 85)],
        '<https://lms.example.edu/api/v1/courses?enrollment_state=active&include[]=total_scores&per_page=50&page=2>; rel="next"'
      );
    };
    const result = await fetchMyLmsAssignments();
    assert.deepEqual(result.courseScores, {
      "과목 A": { currentScore: 85, finalScore: 80, currentGrade: "B" },
      "과목 B": { currentScore: 87, finalScore: 82, currentGrade: "B" },
    });
  });

});
