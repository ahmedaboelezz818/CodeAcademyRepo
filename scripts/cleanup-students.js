/**
 * DANGEROUS / IRREVERSIBLE: Student account cleanup template.
 *
 * DO NOT RUN without:
 * 1) Running 019_student_cleanup_audit.sql and reviewing results.
 * 2) Taking a DB backup/snapshot.
 * 3) Explicit final confirmation from the project owner.
 *
 * This script uses Supabase Auth Admin API (server-side) to delete auth users.
 * It does NOT delete auth.users via SQL.
 *
 * Usage (server-side only, with service role key in env):
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/cleanup-students.js --confirm-delete
 *
 * Safety:
 * - Keeps ahmeaboelezz7@gmail.com
 * - Keeps admin/teacher accounts
 * - Deletes only student profiles/accounts except the kept email
 * - Prints a report before/after
 */
const { createClient } = require('@supabase/supabase-js');

const KEEP_EMAIL = 'ahmeaboelezz7@gmail.com'.toLowerCase();
const CONFIRM = process.argv.includes('--confirm-delete');

async function main() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  const sb = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });

  // Identify candidates from profiles table (source for role/email in app schema).
  const { data: profiles, error } = await sb.from('profiles').select('id,email,role,full_name');
  if (error) throw error;

  const keep = profiles.find(p => (p.email || '').toLowerCase() === KEEP_EMAIL);
  if (!keep) throw new Error('KEEP account not found in profiles: ' + KEEP_EMAIL);

  const candidates = profiles.filter(p => (p.email || '').toLowerCase() !== KEEP_EMAIL && p.role === 'student');
  const protectedRows = profiles.filter(p => (p.email || '').toLowerCase() !== KEEP_EMAIL && p.role !== 'student');

  console.log('KEEP:', { id: keep.id, email: keep.email, role: keep.role });
  console.log('Student candidates to delete:', candidates.length);
  console.log('Non-student non-keep accounts (will NOT delete):', protectedRows.map(p => ({ email: p.email, role: p.role })));
  console.log('Candidate emails:', candidates.map(p => p.email));

  if (!CONFIRM) {
    console.log('\nDRY RUN ONLY. No changes made.');
    console.log('Re-run with --confirm-delete AFTER backup and final confirmation.');
    return;
  }

  // Delete dependent data first where needed (RLS bypassed by service role). Adjust to your real schema.
  const ids = candidates.map(p => p.id);
  if (ids.length === 0) { console.log('No student accounts to delete.'); return; }

  // Example cleanup (uncomment/adjust after reviewing schema):
  // await sb.from('lesson_progress').delete().in('student_id', ids);
  // await sb.from('quiz_attempts').delete().in('user_id', ids);
  // await sb.from('certificates').delete().in('user_id', ids);
  // await sb.from('enrollments').delete().in('student_id', ids);
  // await sb.from('profiles').delete().in('id', ids);

  // SAFETY LOCK: requires BOTH --confirm-delete and --confirm-delete-auth-users
  if (!process.argv.includes('--confirm-delete-auth-users')) {
    console.log('\nSTOPPED before deleting Auth users.');
    console.log('After reviewing dependent-data cleanup, re-run with BOTH: --confirm-delete --confirm-delete-auth-users');
    return;
  }

  for (const p of candidates) {
    const { error: delErr } = await sb.auth.admin.deleteUser(p.id);
    if (delErr) {
      console.error('FAILED to delete auth user:', p.email, p.id, delErr.message);
    } else {
      console.log('Deleted auth user:', p.email, p.id);
    }
  }

  console.log('Done. Verify remaining accounts in Supabase Auth and profiles table.');
}

main().catch((e) => { console.error(e); process.exit(1); });
