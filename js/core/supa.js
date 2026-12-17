/* Supabase client factory. The anon/publishable key is the only key allowed in the browser.
   The client is created whenever real authentication can work (CA.authReady), even though the
   local data API (CA.api) may still be the demo store. */
window.CA = window.CA || {};

CA.supabaseClient = (() => {
  let client = null;
  let error = null;

  function get() {
    if (!CA.authReady()) return null;
    if (client) return client;
    try {
      client = window.supabase.createClient(CA.config.supabaseUrl, CA.config.supabaseAnonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          storageKey: "ca-auth-token"
        }
      });
    } catch (cause) {
      error = cause;
      console.error("Supabase client failed to initialise", cause);
    }
    return client;
  }

  return Object.assign(get, { get, error: () => error });
})();

/* Canonical shorthand used by pages/certificates modules: `CA.supabase.get()`. */
CA.supabase = {
  get: () => CA.supabaseClient(),
  error: () => CA.supabaseClient?.error?.() || null
};
