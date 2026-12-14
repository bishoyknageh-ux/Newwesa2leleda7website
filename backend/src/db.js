import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
// SUPABASE_SERVICE_ROLE_KEY is the name the Supabase ↔ Vercel integration uses.
const key = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) console.warn('⚠️  SUPABASE_URL / SUPABASE_SERVICE_KEY are not set');

export const supabase = createClient(url || 'http://localhost', key || 'missing', {
  auth: { persistSession: false, autoRefreshToken: false },
});

export const BUCKET = 'item-photos';

/** Storage path → public URL (full URLs are passed through). */
export const photoUrl = (p) => {
  if (!p) return null;
  if (/^https?:\/\//.test(p)) return p;
  return supabase.storage.from(BUCKET).getPublicUrl(p).data.publicUrl;
};

/** Throw a readable error from a Supabase response. */
export const must = ({ data, error }) => {
  if (error) { const e = new Error(error.message); e.status = 500; e.details = error; throw e; }
  return data;
};
