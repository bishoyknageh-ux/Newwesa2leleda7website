#!/usr/bin/env node
/**
 * One-time migration from the old site (wsa2l-el-2daa7) into the new database.
 * Reads a JSON export of the old `items` table and a folder with the old photos
 * (file names as stored in the old bucket), then inserts items + resized photos.
 * Items that already exist (same normalised name) are skipped, so it is safe to re-run.
 *
 *   node migrate_old/migrate.js <old_db.json> <photos-folder>
 * Old users are NOT migrated (everyone registers again with their mobile number).
 */
import fs from 'node:fs';
import path from 'node:path';
import { client, uploadPhoto } from '../lib.js';
import { norm, toEn } from '../../shared/text.js';

const [jsonFile, photoDir] = process.argv.slice(2);
if (!jsonFile || !photoDir) { console.log('usage: node migrate_old/migrate.js <old_db.json> <photos-folder>'); process.exit(1); }
const old = JSON.parse(fs.readFileSync(jsonFile, 'utf8')).items.filter((i) => i.is_active !== false);

const sb = client();
const { data: existing } = await sb.from('items').select('name_norm');
const seen = new Set((existing || []).map((e) => e.name_norm));
let added = 0, skipped = 0, failed = 0;

for (const [k, i] of old.entries()) {
  const n = norm(i.name);
  if (seen.has(n)) { skipped++; continue; }
  seen.add(n);
  try {
    const images = [];
    for (const p of [i.photo_url, i.photo_url_2].filter(Boolean)) {
      const f = path.join(photoDir, path.basename(p));
      if (fs.existsSync(f)) images.push(await uploadPhoto(sb, fs.readFileSync(f), path.basename(p).replace(/\.[^.]+$/, '')));
    }
    const { error } = await sb.from('items').insert({
      name_ar: i.name.trim(), name_norm: n, name_en: toEn(i.name), description: i.description || '', category: i.category || '',
      total_quantity: i.total_quantity ?? 1, price: Number(i.price || 0), images, created_at: i.created_at,
    });
    if (error) throw error;
    added++;
  } catch (e) { failed++; console.log(`\n❌ ${i.name}: ${e.message}`); }
  process.stdout.write(`\r${k + 1}/${old.length}  added ${added}  skipped ${skipped}  failed ${failed}`);
}
console.log(`\n\nDone: ${added} added, ${skipped} already there, ${failed} failed.`);
