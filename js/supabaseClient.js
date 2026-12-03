import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { getEffectiveSupabaseConfig } from './config.js';

let supabaseInstance = null;

export function initSupabaseClient() {
  const cfg = getEffectiveSupabaseConfig();
  if (!cfg.url || !cfg.anonKey) {
    supabaseInstance = null;
    return null;
  }

  supabaseInstance = createClient(cfg.url, cfg.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  });

  return supabaseInstance;
}

export function getSupabase() {
  if (!supabaseInstance) {
    return initSupabaseClient();
  }
  return supabaseInstance;
}

export function isSupabaseConfigured() {
  const cfg = getEffectiveSupabaseConfig();
  return Boolean(cfg.url && cfg.anonKey);
}
