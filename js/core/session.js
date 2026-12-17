/* Session + role handling.
   Authentication is real Supabase Auth only. There is no guest/demo sign-in path:
   without a valid Supabase session CA.session.ready() resolves to null and the router
   sends the visitor to auth.html.

   In Live mode Supabase is the single source of truth for data as well, so the
   authenticated account is NOT mirrored into the local store. The demo store is
   only touched when Supabase credentials are unavailable. The demo personas are
   never reused as access paths. */
window.CA = window.CA || {};

let authStateChanges = 0;

CA.session = (() => {
  // Older builds stored a demo persona id here. Always clear it: it must never grant access.
  try { localStorage.removeItem("ca-session"); } catch { /* storage unavailable */ }

  const ROLES = ["student", "teacher", "admin"];
  let liveUser = null;
  let liveProfile = null;
  let readyPromise = null;

  const timeout = (promise, ms, label) =>
    (CA.async?.timeout ? CA.async.timeout(promise, ms, label) : Promise.resolve(promise));

  function current() {
    return liveProfile;
  }

  function userId() {
    return liveUser?.id || liveProfile?.id || null;
  }

  function role() {
    return liveProfile?.role || null;
  }

  function isDemo() {
    return false;
  }

  function normalizeRole(value) {
    return ROLES.includes(value) ? value : null;
  }

  /** Mirror the authenticated account into the local data store so the local API
      can resolve the same user id. Never copies progress between accounts. */
  function bridgeProfile(profile) {
    // Live mode keeps all data in Supabase; the local demo store is never used as a mirror.
    if (CA.isLive?.()) return;
    if (!profile?.id || !CA.store?.get) return;
    try {
      const data = CA.store.get();
      if (!Array.isArray(data.profiles)) return;
      const existing = data.profiles.find((row) => row.id === profile.id);
      if (existing) {
        let dirty = false;
        const set = (key, value) => {
          if (value !== undefined && existing[key] !== value) { existing[key] = value; dirty = true; }
        };
        set("name", profile.name);
        set("email", profile.email);
        set("role", profile.role);
        set("avatarUrl", profile.avatarUrl || "");
        if (existing.status === "suspended") set("status", "active");
        if (dirty) CA.store.save();
        return;
      }
      data.profiles.push({
        id: profile.id,
        role: profile.role,
        name: profile.name,
        email: profile.email,
        avatarColor: profile.avatarColor,
        avatarUrl: profile.avatarUrl || "",
        xp: 0,
        level: 1,
        streak: 0,
        lastActive: new Date().toISOString(),
        joinedAt: profile.joinedAt || new Date().toISOString(),
        bio: { ar: "", en: "" },
        interests: [],
        skills: [],
        dailyGoal: 30,
        status: "active",
        prefs: { lesson: true, exam: true, project: true, badge: true, marketing: false }
      });
      CA.store.save();
    } catch (error) {
      console.warn("Could not mirror the authenticated profile:", error);
    }
  }

  async function bootstrap() {
    if (!CA.authReady()) return null;
    const db = CA.supabaseClient();
    if (!db) return null;

    let session = null;
    try {
      const result = await timeout(db.auth.getSession(), 8000, "session");
      session = result?.data?.session || null;
    } catch (error) {
      console.warn("Session lookup failed:", error);
      return null;
    }
    if (!session?.user) {
      liveUser = null;
      liveProfile = null;
      return null;
    }

    liveUser = session.user;
    let profileRow = null;
    let roleRow = null;
    try {
      const [profileRes, roleRes] = await timeout(Promise.all([
        db.from("profiles").select("id, full_name, avatar_url, xp, level, streak_days, created_at").eq("id", session.user.id).maybeSingle(),
        db.from("user_roles").select("role").eq("user_id", session.user.id).maybeSingle()
      ]), 10000, "profile");
      profileRow = profileRes?.data || null;
      roleRow = roleRes?.data || null;
      if (profileRes?.error) console.warn("Profile lookup failed:", profileRes.error);
      if (roleRes?.error) console.warn("Role lookup failed:", roleRes.error);
    } catch (error) {
      // A valid auth session is still usable when the profile read is slow/unavailable.
      console.warn("Profile lookup failed:", error);
    }

    const metadata = session.user.user_metadata || {};
    const appMetadata = session.user.app_metadata || {};
    const resolvedRole = normalizeRole(roleRow?.role)
      || normalizeRole(appMetadata.role)
      || normalizeRole(metadata.role)
      || "student";

    const email = session.user.email || "";
    const name = String(profileRow?.full_name || metadata.full_name || metadata.name || email.split("@")[0] || "Student").trim().slice(0, 80);

    liveProfile = {
      id: session.user.id,
      email,
      name: name || "Student",
      avatarColor: CA.util?.colorFor ? CA.util.colorFor(name || email) : "#06D6A0",
      avatarUrl: profileRow?.avatar_url || "",
      xp: profileRow?.xp ?? 0,
      level: profileRow?.level ?? 1,
      streak: profileRow?.streak_days ?? 0,
      role: resolvedRole,
      bio: "",
      dailyGoal: 60,
      joinedAt: profileRow?.created_at || session.user.created_at || new Date().toISOString()
    };

    bridgeProfile(liveProfile);
    return liveProfile;
  }

  async function ready() {
    if (!readyPromise) {
      readyPromise = bootstrap().catch((error) => {
        readyPromise = null;
        console.warn("Session bootstrap failed:", error);
        return null;
      });
    }
    return readyPromise;
  }

  function resetReady() {
    readyPromise = null;
    liveUser = null;
    liveProfile = null;
  }

  async function signOut() {
    const db = CA.authReady() ? CA.supabaseClient() : null;
    if (db) {
      try { await db.auth.signOut(); }
      catch (error) { console.warn("Sign out failed:", error); }
    }
    liveUser = null;
    liveProfile = null;
    readyPromise = null;
    try { localStorage.removeItem("ca-session"); } catch { /* storage unavailable */ }
  }

  function canAccess(roles) {
    if (!roles || !roles.length) return true;
    return roles.includes(role());
  }

  function onChange(callback) {
    if (!CA.authReady() || typeof callback !== "function") return;
    try {
      const db = CA.supabaseClient();
      db?.auth.onAuthStateChange((event, session) => {
        authStateChanges++;
        if (event === "SIGNED_OUT" || event === "USER_DELETED") {
          resetReady();
          callback(null);
          return;
        }
        if (!["SIGNED_IN", "USER_UPDATED", "TOKEN_REFRESHED", "PASSWORD_RECOVERY"].includes(event)) return;
        const nextId = session?.user?.id || null;
        const currentId = liveProfile?.id || null;
        if (event === "TOKEN_REFRESHED" && currentId && currentId === nextId) return;
        if (currentId && currentId === nextId && event !== "USER_UPDATED") {
          callback(liveProfile);
          return;
        }
        // New sign-in / switched account: rebuild the profile from Supabase before notifying.
        readyPromise = null;
        bootstrap()
          .then((profile) => callback(profile))
          .catch((error) => {
            console.warn("Session refresh after auth change failed:", error);
            callback(liveProfile);
          });
      });
    } catch (error) {
      console.warn("Auth listener failed:", error);
    }
  }

  return { ready, resetReady, current, userId, role, isDemo, signOut, canAccess, onChange };
})();

/* Opt-in diagnostic counters (off in production). */
CA.sessionDiag = { count: () => authStateChanges };
