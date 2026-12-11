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

export async function fetchMyLmsAssignments() {
  let coursesRes;
  try {
    coursesRes = await fetch(
      "/canvas-api/courses?enrollment_state=active&include[]=total_scores&per_page=50",
      {
        headers: { Accept: "application/json" },
      }
    );
  } catch {
    throw new Error("LMS 서버에 연결할 수 없습니다. 네트워크 상태와 로컬 서버 실행 여부를 확인해 주세요.");
  }

  const courses = await parseJsonResponse(coursesRes, "수강 과목 조회 실패");
  if (!Array.isArray(courses)) {
    throw new Error("Canvas 수강 과목 응답 형식이 올바르지 않습니다.");
  }
  const validCourses = courses.filter((c) => c?.id && c?.name);

  const assignmentResults = await Promise.allSettled(
    validCourses.map(async (course) => {
      const res = await fetch(
        `/canvas-api/courses/${course.id}/assignments?include[]=submission&per_page=50`,
        { headers: { Accept: "application/json" } }
      );
      const assignments = await parseJsonResponse(res, "과제 조회 실패");
      if (!Array.isArray(assignments)) {
        throw new Error("Canvas 과제 응답 형식이 올바르지 않습니다.");
      }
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
