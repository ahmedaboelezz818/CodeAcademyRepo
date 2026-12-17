/* Live Supabase adapter — SCAFFOLD ONLY.
 *
 * The verified experience in this repository is the local demo API in js/core/api.js.
 * Live mode is intentionally disabled in js/config.js (empty credentials) because the
 * owner has not approved connecting the browser to the real Supabase project.
 *
 * This file exists so the script graph is complete and so that enabling real
 * credentials fails loudly and honestly instead of silently rendering demo data
 * as if it were production data.
 *
 * To finish live mode you must:
 *   1. Author and test the canonical schema/RPCs in supabase/database.sql.
 *   2. Implement each method below against those RPCs (not raw tables), returning
 *      exactly the shapes documented in js/core/api.js.
 *   3. Enforce every rule in Postgres/RLS. The browser adapter must never be the
 *      only guard for XP, scores, roles, answer keys or project status.
 */
window.CA = window.CA || {};

CA.liveApi = (() => {
  const NOT_IMPLEMENTED = "LIVE_MODE_NOT_IMPLEMENTED";

  function pending(method) {
    return Promise.reject(Object.assign(new Error(NOT_IMPLEMENTED), {
      code: NOT_IMPLEMENTED,
      method,
      message: `${method}: live Supabase adapter is not implemented or verified yet.`
    }));
  }

  // Every async method exposed by CA.demoApi. Keeping the same surface means the
  // shell can swap adapters without changing page code.
  const asyncMethods = [
    "dashboard", "listCourses", "featuredCourse", "getCategories", "getCourse", "enroll",
    "getLesson", "completeLesson", "saveNote", "listNotes", "deleteNote",
    "listQuizzes", "getQuiz", "startQuiz", "saveQuizAnswers", "submitQuiz", "reviewAttempt", "getAcademicRecord",
    "listChallenges", "getChallenge", "submitChallenge", "reviewChallengeSubmission",
    "listProjects", "getProject", "createProject", "saveProject", "submitProject", "reviewProject", "deleteProject",
    "getProfile", "updateProfile", "listNotifications", "unreadCount", "markNotification", "markAllNotifications", "deleteNotification",
    "leaderboard", "achievements", "reviewCourse", "search", "listCommunity", "createPost", "deletePost",
    "teacherOverview", "teacherStudents", "teacherSubmissions", "teacherReports",
    "saveCourse", "archiveCourse", "saveModule", "deleteModule", "saveLesson", "deleteLesson",
    "saveQuiz", "addQuestion", "deleteQuestion", "saveChallenge",
    "getLessonQuizForManager", "saveLessonQuiz", "deleteLessonQuiz",
    "adminLessonQuizzesReport", "adminQuizStudentResults",
    "adminOverview", "adminUsers", "adminUpdateUser", "adminCourses", "adminContent", "adminQuestions", "adminChallenges",
    "adminCategories", "saveCategory", "deleteCategory", "adminRewards", "adminAdjustXp", "adminNotifications",
    "sendNotification", "adminSettings", "saveSettings", "adminAudit", "adminQuizList",
    "getManagerCourse", "listInstructors", "listQuizzesForManager", "listChallengesForManager",
    "listAttachments", "uploadAttachments", "renameAttachment", "deleteAttachment", "getAttachmentUrl"
  ];

  const api = {};
  for (const method of asyncMethods) api[method] = () => pending(method);

  // Pure helpers can be shared safely because they do not touch data.
  api.levelFor = (xp) => Math.max(1, Math.floor((Number(xp) || 0) / 250) + 1);
  api.today = CA.demoApi?.today || (() => new Date().toISOString().slice(0, 10));
  api.courseCard = () => { throw Object.assign(new Error(NOT_IMPLEMENTED), { code: NOT_IMPLEMENTED, method: "courseCard" }); };
  api.ranking = () => { throw Object.assign(new Error(NOT_IMPLEMENTED), { code: NOT_IMPLEMENTED, method: "ranking" }); };
  api.implemented = false;

  return api;
})();

/* Keep the selected API adapter in sync with the actual mode. api.js sets
   CA.api to the demo adapter immediately; when the Supabase SDK is (or becomes)
   available, the live adapter must take over, and the reverse. The DOMContentLoaded
   hook makes this independent of script order. */
const applyApiAdapter = function () {
  if (CA.isLive() && CA.liveApi) CA.api = CA.liveApi;
  else if (CA.demoApi) CA.api = CA.demoApi;
};
CA.applyApiAdapter = applyApiAdapter;
if (typeof document !== "undefined" && document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", applyApiAdapter, { once: true });
}
applyApiAdapter();
