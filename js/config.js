/**
 * Configuración de Supabase para GitHub Pages (Frontend Estático)
 * --------------------------------------------------------------
 * IMPORTANTE:
 * - Usa EXCLUSIVAMENTE la clave pública ANON (SUPABASE_ANON_KEY).
 * - NUNCA coloques la clave service_role en el frontend.
 * - Reemplaza estos valores por los de tu proyecto en:
 *   Supabase Dashboard -> Project Settings -> API
 */

export const SUPABASE_CONFIG = {
  SUPABASE_URL: 'https://hzxpbwavmniyymkhldel.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_Eeg4Ty-P01cOm50ZwNlawg_JeirErKS'
};

const STORAGE_KEY = 'juegos_navidenos_supabase_override';

export function getEffectiveSupabaseConfig() {
  const defaultConfigured =
    SUPABASE_CONFIG.SUPABASE_URL &&
    !SUPABASE_CONFIG.SUPABASE_URL.includes('TU-PROYECTO') &&
    SUPABASE_CONFIG.SUPABASE_ANON_KEY &&
    !SUPABASE_CONFIG.SUPABASE_ANON_KEY.includes('TU-SUPABASE-ANON-KEY');

  if (defaultConfigured) {
    return {
      url: SUPABASE_CONFIG.SUPABASE_URL.trim(),
      anonKey: SUPABASE_CONFIG.SUPABASE_ANON_KEY.trim(),
      source: 'config.js'
    };
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.url && parsed?.anonKey) {
        return {
          url: parsed.url.trim(),
          anonKey: parsed.anonKey.trim(),
          source: 'localStorage'
        };
      }
    }
  } catch {
    // Ignorar error de lectura de localStorage
  }

  return {
    url: '',
    anonKey: '',
    source: 'unconfigured'
  };
}

export function saveLocalSupabaseConfig(url, anonKey) {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ url: url.trim(), anonKey: anonKey.trim() })
  );
}

export function clearLocalSupabaseConfig() {
  localStorage.removeItem(STORAGE_KEY);
}
