/* Supabase configuration.
 *
 * These credentials power real Supabase Authentication (sign in / register /
 * password reset). The live data adapter is js/core/api-live.js; it is only
 * active once that adapter is implemented (CA.liveApi.implemented === true).
 * Until then the local demo adapter remains the data source and the
 * authenticated profile is mirrored into the local store.
 * There is no guest or demo sign-in: without a valid Supabase session the
 * app redirects to auth.html, and any failed Supabase request surfaces an
 * explicit error with a retry action instead of fabricating data.
 *
 * Never put a service_role key in browser code — only the public publishable key.
 */
window.CODE_ACADEMY_CONFIG = {
  supabaseUrl: "https://bwldxkxoqolycwzczili.supabase.co",
  supabaseAnonKey: "sb_publishable_zPpEpndBl5OwXh7icCS8YA_pZNJ7fiP",
  // Optional: secure server-side code runner endpoint (Supabase Edge Function
  // `code-runner`). Leave empty until the function is actually deployed and its
  // URL is verified; Python/C++ stay disabled (explicit error) while empty.
  // Do NOT put provider API keys or service_role keys here.
  codeRunnerUrl: ""
};
