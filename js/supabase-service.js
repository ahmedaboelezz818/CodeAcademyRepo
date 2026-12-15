/* Supabase adapter. Dashboard falls back to demo data until credentials/schema exist. */
window.CodeAcademyService = (() => {
  const config = window.CODE_ACADEMY_CONFIG || {};
  let client = null;

  function isConfigured() {
    const url = config.supabaseUrl || "";
    const key = config.supabaseAnonKey || "";
    if (!window.supabase || !url || !key) return false;
    if (/service_role/i.test(key)) return false;
    // Reject a privileged role if the key is a decodable JWT.
    try {
      const payload = key.split(".")[1];
      if (payload) {
        const json = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
        if (json && json.role === "service_role") return false;
      }
    } catch { /* publishable keys are not JWTs */ }
    return true;
  }

  function init() {
    if (!isConfigured()) return null;
    if (!client)
      client = window.supabase.createClient(
        config.supabaseUrl,
        config.supabaseAnonKey,
        {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true,
            // Must match js/core/supa.js so SPA login and standalone pages share one session.
            storageKey: "ca-auth-token"
          }
        }
      );
    return client;
  }

  async function getCurrentUser() {
    const db = init();
    if (!db) return null;
    const {
      data: { user },
      error,
    } = await db.auth.getUser();
    if (error) throw error;
    return user;
  }

  async function getStudentDashboard() {
    const db = init();
    if (!db) return null;
    const user = await getCurrentUser();
    if (!user) return null;

    const { data: profile, error: profileError } = await db
      .from("profiles")
      .select("id, full_name, xp, level, streak_days")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError) throw profileError;

    const { data: progress, error: progressError } = await db
      .from("lesson_progress")
      .select("id, status")
      .eq("student_id", user.id);
    if (progressError) throw progressError;

    const completed = (progress || []).filter(
      (row) => row.status === "completed",
    ).length;
    return {
      student: {
        id: user.id,
        full_name: profile?.full_name || user.email?.split("@")[0] || "Student",
        xp: profile?.xp ?? 0,
        level: profile?.level ?? 1,
        streak_days: profile?.streak_days ?? 0,
        completed_lessons: completed,
      },
    };
  }

  async function signOut() {
    const db = init();
    if (!db) return;
    const { error } = await db.auth.signOut();
    if (error) throw error;
  }

  function getClient() {
    return init();
  }
  return {
    init,
    isConfigured,
    getCurrentUser,
    getStudentDashboard,
    signOut,
    getClient,
  };
})();
