/* Supabase configuration.
 *
 * These credentials power real Supabase Authentication (sign in / register / password reset).
 * There is no guest or demo sign-in: without a valid Supabase session the app redirects to
 * auth.html. The local data API (CA.api) still backs the rest of this build, so CA.isLive()
 * remains false; never put a service_role key in browser code — only the public publishable key.
 */
window.CODE_ACADEMY_CONFIG = {
  supabaseUrl: "https://bwldxkxoqolycwzczili.supabase.co",
  supabaseAnonKey: "sb_publishable_zPpEpndBl5OwXh7icCS8YA_pZNJ7fiP",
  // Optional: secure server-side code runner endpoint (Supabase Edge Function).
  // Do NOT put provider API keys here.
  // TODO: Replace YOUR_PROJECT_REF with your actual Supabase project reference
  codeRunnerUrl: "https://YOUR_PROJECT.supabase.co/functions/code-runner"
};
