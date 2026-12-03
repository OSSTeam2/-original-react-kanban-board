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
    coursesRes = await fetch("/canvas-api/courses?enrollment_state=active&per_page=50", {
      headers: { Accept: "application/json" },
    });
  } catch {
    throw new Error("LMS 서버에 연결할 수 없습니다. 네트워크 상태와 로컬 서버 실행 여부를 확인해 주세요.");
  }

  const courses = await parseJsonResponse(coursesRes, "수강 과목 조회 실패");
  const validCourses = Array.isArray(courses) ? courses.filter((c) => c?.id && c?.name) : [];

  const assignmentLists = await Promise.all(
    validCourses.map(async (course) => {
      try {
        const res = await fetch(
          `/canvas-api/courses/${course.id}/assignments?include[]=submission&per_page=50`,
          { headers: { Accept: "application/json" } }
        );
        if (!res.ok) return [];
        const assignments = await res.json();
        if (!Array.isArray(assignments)) return [];
        return assignments
          .filter((a) => a?.id && a?.name && a.published !== false)
          .map((a) => mapCanvasAssignmentToLmsItem(course, a));
      } catch {
        return [];
      }
    })
  );

  return {
    items: assignmentLists.flat(),
    courseCount: validCourses.length,
  };
}