import { createClient } from '@supabase/supabase-js';

// ==========================================
// FRONTEND SUPABASE CLIENT
// ==========================================
// The frontend ONLY uses the anon key.
// It relies on RLS policies and JWT tokens for security.

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('Missing Supabase environment variables. Please check your .env.local file.');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
