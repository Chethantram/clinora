import { supabase } from './supabaseClient';

// ==========================================
// FRONTEND AUTH UTILITIES
// ==========================================
// Frontend is ONLY responsible for authentication UI & logic,
// session persistence, and getting the JWT token.

export const signUp = async (email: string, password: string, fullName?: string, specialization?: string) => {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: fullName,
        specialization: specialization,
      }
    }
  });
  if (error) throw error;
  return data;
};

export const signIn = async (email: string, password: string) => {
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (error) throw error;
  return data;
};

export const signOut = async () => {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
};

export const verifyEmailOtp = async (email: string, token: string) => {
  const { data, error } = await supabase.auth.verifyOtp({
    email,
    token,
    type: 'signup'
  });
  if (error) throw error;
  return data;
};

export const resendOtp = async (email: string) => {
  const { data, error } = await supabase.auth.resend({
    type: 'signup',
    email: email,
  });
  if (error) throw error;
  return data;
};

export const getCurrentUser = async () => {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error) throw error;
  return user;
};

export const getSession = async () => {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error) throw error;
  return session;
};

/**
 * Retrieves the JWT token to be attached in API requests to the Express backend:
 * Authorization: Bearer <token>
 */
export const getAuthToken = async () => {
  const session = await getSession();
  return session?.access_token || null;
};
