import { mapCanvasAssignmentToLmsItem } from "./utils/lmsSync.js";

async function parseJsonResponse(res, fallbackMessage) {
  const contentType = res.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    throw new Error(
      "실제 LMS 연동은 로컬 개발 서버(npm run dev)와 .env.local 설정 환경에서만 사용할 수 있습니다."
    );
  }

  const data = await res.json();
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new Error(
        "Canvas API 토큰이 설정되지 않았거나 만료되었습니다. 프로젝트 루트 .env.local의 CANVAS_API_TOKEN을 확인해 주세요."
      );
    }
    if (res.status === 429) {
      throw new Error("Canvas API 요청 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.");
    }
    throw new Error(`${fallbackMessage} (HTTP ${res.status})`);
  }

  return data;
}

const MAX_PAGES = 20;

// Canvas Link 헤더에서 rel="next" 주소를 찾아 프록시 경로(/canvas-api/...)로 바꾼다.
export function getNextPagePath(linkHeader) {
  if (!linkHeader) return null;
  for (const part of linkHeader.split(",")) {
    const match = part.match(/<([^>]+)>\s*;\s*rel="?next"?/);
    if (!match) continue;
    try {
      const url = new URL(match[1], "http://localhost");
      const path = url.pathname.replace(/^\/api\/v1/, "");
      return `/canvas-api${path}${url.search}`;
    } catch {
      return null;
    }
  }
  return null;
}

// 다음 페이지가 없을 때까지 목록을 모두 가져온다.
async function fetchAllPages(firstPath, fallbackMessage) {
  const results = [];
  let path = firstPath;
  for (let page = 0; path && page < MAX_PAGES; page += 1) {
    const res = await fetch(path, { headers: { Accept: "application/json" } });
    const data = await parseJsonResponse(res, fallbackMessage);
    if (!Array.isArray(data)) {
      throw new Error("Canvas 응답 형식이 올바르지 않습니다.");
    }
    results.push(...data);
    path = getNextPagePath(res.headers.get("link"));
  }
  return results;
}

export async function fetchMyLmsAssignments() {
  let courses;
  try {
    courses = await fetchAllPages(
      "/canvas-api/courses?enrollment_state=active&include[]=total_scores&per_page=50",
      "수강 과목 조회 실패"
    );
  } catch (err) {
    if (err instanceof TypeError) {
      throw new Error("LMS 서버에 연결할 수 없습니다. 네트워크 상태와 로컬 서버 실행 여부를 확인해 주세요.");
    }
    throw err;
  }
  const validCourses = courses.filter((c) => c?.id && c?.name);

  const assignmentResults = await Promise.allSettled(
    validCourses.map(async (course) => {
      const assignments = await fetchAllPages(
        `/canvas-api/courses/${course.id}/assignments?include[]=submission&per_page=50`,
        "과제 조회 실패"
      );
      return assignments
        .filter((a) => a?.id && a?.name && a.published !== false)
        .map((a) => mapCanvasAssignmentToLmsItem(course, a));
    })
  );
  const successfulResults = assignmentResults.filter((result) => result.status === "fulfilled");
  const failedCourseCount = validCourses.length - successfulResults.length;

  if (failedCourseCount > 0 && successfulResults.length === 0) {
    throw new Error(`Canvas 과제를 모든 과목(${failedCourseCount}개)에서 불러오지 못했습니다.`);
  }

  const courseScores = {};
  for (const course of validCourses) {
    const enrollment = Array.isArray(course.enrollments) ? course.enrollments[0] : null;
    if (typeof enrollment?.computed_current_score === "number") {
      courseScores[course.name] = {
        currentScore: enrollment.computed_current_score,
        finalScore:
          typeof enrollment.computed_final_score === "number"
            ? enrollment.computed_final_score
            : null,
        currentGrade: enrollment.computed_current_grade || "",
      };
    }
  }

  return {
    items: successfulResults.flatMap((result) => result.value),
    courseScores,
    courseCount: successfulResults.length,
    failedCourseCount,
  };
}
