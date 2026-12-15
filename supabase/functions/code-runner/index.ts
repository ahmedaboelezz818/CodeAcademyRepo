// Supabase Edge Function: secure code runner proxy (template).
// Deploy: supabase functions deploy code-runner
// Secrets (server-side only, NEVER in frontend):
//   PISTON_URL=https://emkc.org/api/v2/piston/execute   (or your self-hosted Piston / compatible provider)
//   PISTON_TOKEN=...                                     (optional; required for some providers)
//   ALLOWED_ORIGINS=https://your-domain.example,https://www.your-domain.example
//
// Frontend calls this endpoint (codeRunnerUrl) with JSON: { language, code, stdin }.
// This function does NOT execute code on the app server; it proxies to an isolated execution provider.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const LIMITS = {
  timeoutMs: 8000,
  maxCodeChars: 20_000,
  maxStdinChars: 5_000,
  maxOutputChars: 20_000,
};

const LANG_MAP: Record<string, { language: string; version: string; filename: string; runtime?: string }> = {
  python: { language: "python", version: "3.10.0", filename: "main.py" },
  cpp: { language: "c++", version: "10.2.0", filename: "main.cpp" },
};

type RateEntry = { count: number; resetAt: number };
const rateMap = new Map<string, RateEntry>(); // best-effort (per-instance)

function getAllowedOrigin(req: Request): string {
  const configured = (Deno.env.get("ALLOWED_ORIGINS") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const origin = req.headers.get("origin") || "";
  if (!configured.length) return "*"; // set ALLOWED_ORIGINS in production
  if (origin && configured.includes(origin)) return origin;
  return configured[0];
}

function corsHeaders(req: Request) {
  return {
    "Access-Control-Allow-Origin": getAllowedOrigin(req),
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Content-Type": "application/json",
  };
}

function json(req: Request, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders(req) });
}

function clip(text: unknown, max = LIMITS.maxOutputChars) {
  const s = String(text ?? "");
  return s.length > max ? s.slice(0, max) + "\n...[truncated]" : s;
}

function checkRate(req: Request): { ok: boolean; retryAfter?: number } {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  const windowMs = 60_000;
  const max = 20; // per minute per IP (best-effort)
  const entry = rateMap.get(ip);
  if (!entry || entry.resetAt <= now) {
    rateMap.set(ip, { count: 1, resetAt: now + windowMs });
    return { ok: true };
  }
  entry.count += 1;
  if (entry.count > max) return { ok: false, retryAfter: Math.ceil((entry.resetAt - now) / 1000) };
  return { ok: true };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(req) });
  if (req.method !== "POST") return json(req, { error: "Method not allowed" }, 405);

  const origin = req.headers.get("origin") || "";
  const configured = (Deno.env.get("ALLOWED_ORIGINS") || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (configured.length && origin && !configured.includes(origin)) {
    return json(req, { error: "Origin not allowed" }, 403);
  }

  const rate = checkRate(req);
  if (!rate.ok) {
    return new Response(JSON.stringify({ error: "Rate limit exceeded. Try again later.", retryAfter: rate.retryAfter }), {
      status: 429,
      headers: { ...corsHeaders(req), "Retry-After": String(rate.retryAfter || 60) },
    });
  }

  let body: any = {};
  try {
    body = await req.json();
  } catch {
    return json(req, { error: "Invalid JSON body" }, 400);
  }

  const language = String(body?.language || "").trim().toLowerCase();
  const code = String(body?.code ?? "");
  const stdin = String(body?.stdin ?? "");

  const cfg = LANG_MAP[language];
  if (!cfg) return json(req, { error: "Unsupported language. Allowed: python, cpp" }, 400);
  if (!code.trim()) return json(req, { error: "Code is empty" }, 400);
  if (code.length > LIMITS.maxCodeChars) return json(req, { error: `Code too large (max ${LIMITS.maxCodeChars} chars)` }, 400);
  if (stdin.length > LIMITS.maxStdinChars) return json(req, { error: `Input too large (max ${LIMITS.maxStdinChars} chars)` }, 400);

  const pistonUrl = (Deno.env.get("PISTON_URL") || "https://emkc.org/api/v2/piston/execute").trim();
  const pistonToken = (Deno.env.get("PISTON_TOKEN") || "").trim();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LIMITS.timeoutMs + 2000);
  const started = Date.now();

  try {
    const upstream = await fetch(pistonUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(pistonToken ? { Authorization: `Bearer ${pistonToken}` } : {}),
      },
      body: JSON.stringify({
        language: cfg.language,
        version: cfg.version,
        files: [{ name: cfg.filename, content: code }],
        stdin,
        args: [],
        compile_timeout: 10000,
        run_timeout: LIMITS.timeoutMs,
        compile_memory_limit: -1,
        run_memory_limit: -1,
      }),
      signal: controller.signal,
    });

    const rawText = await upstream.text();
    let data: any = {};
    try { data = rawText ? JSON.parse(rawText) : {}; } catch { data = { message: rawText }; }

    if (!upstream.ok) {
      return json(req, {
        error: clip(data?.message || data?.error || `Execution provider error (${upstream.status})`, 1000),
        providerStatus: upstream.status,
      }, 502);
    }

    const compile = data?.compile || null;
    const run = data?.run || data || {};
    const compileStdout = clip(compile?.stdout || "");
    const compileStderr = clip(compile?.stderr || "");
    const stdout = clip(run?.stdout || "");
    const runStderr = clip(run?.stderr || "");
    // If compilation failed, surface compile stderr as stderr and do not fake success.
    const stderr = compile && (compile.code !== 0 || compileStderr) ? clip([compileStderr, runStderr].filter(Boolean).join("\n")) : runStderr;
    const exitCode = typeof run?.code === "number" ? run.code : (typeof compile?.code === "number" ? compile.code : null);
    const timedOut = !!(run?.signal || compile?.signal) && /SIGKILL|timeout/i.test(String(run?.signal || compile?.signal || "")) || /timed?\s*out/i.test(stderr);

    return json(req, {
      ok: true,
      language,
      stdout,
      stderr,
      exitCode,
      timedOut,
      durationMs: Date.now() - started,
      compile: compile ? { stdout: compileStdout, stderr: compileStderr, code: compile.code ?? null } : null,
    });
  } catch (err) {
    const isAbort = err?.name === "AbortError";
    return json(req, {
      error: isAbort ? "Execution timed out" : "Could not reach execution provider",
      detail: clip(err?.message || err, 500),
      timedOut: isAbort,
    }, isAbort ? 504 : 502);
  } finally {
    clearTimeout(timer);
  }
});
