import dotenv from 'dotenv';
dotenv.config({ path: [new URL('../.env', import.meta.url).pathname, '.env'] });
import { createClient } from '@supabase/supabase-js';
import sharp from 'sharp';
import crypto from 'node:crypto';

export const BUCKET = 'item-photos';

export function client() {
  const SUPABASE_URL = process.env.SUPABASE_URL, SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
    console.error('❌ ضيف SUPABASE_URL و SUPABASE_SERVICE_KEY في ملف .env في فولدر المشروع');
    process.exit(1);
  }
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });
}

/** Resize to ≤1200 px JPEG (~150–300 KB) and upload; returns the storage path. */
export async function uploadPhoto(sb, buffer, id = crypto.randomUUID()) {
  const jpg = await sharp(buffer).rotate().resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 80, mozjpeg: true }).toBuffer();
  const path = `items/${id}.jpg`;
  const { error } = await sb.storage.from(BUCKET).upload(path, jpg, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: true });
  if (error) throw new Error(`photo upload failed: ${error.message}`);
  return path;
}
