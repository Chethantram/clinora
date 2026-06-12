const { createClient } = require('@supabase/supabase-js');

// ── Guard: fail fast if env vars are missing ───────────────────────────────
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error(
    '[supabaseAdmin] Missing required env vars: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY'
  );
}

const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,   // service role key never expires — no refresh needed
    persistSession: false,     // server-side: never persist sessions to storage
    detectSessionInUrl: false, // not a browser — ignore URL hash tokens
  },
});

module.exports = { supabaseAdmin };