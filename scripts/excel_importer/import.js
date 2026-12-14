#!/usr/bin/env node
/**
 * Excel / CSV bulk importer with duplicate detection.
 *
 *   cd scripts && npm install
 *   node excel_importer/import.js "D:\\path\\items.xlsx" "D:\\path\\photos"   (photos folder optional)
 *   add --dry to only show the report without inserting.
 *
 * Columns (first sheet, row 1 = headers):
 *   1 اسم الأداة · 2 التصنيف · 3 الكمية · 4 السعر · 5 اسم ملف الصورة (optional, comma separated) · 6 الوصف (optional)
 * Rows whose normalised name already exists (in the database or earlier in the file) are skipped and reported.
 */
import fs from 'node:fs';
import path from 'node:path';
import * as XLSX from 'xlsx';
import { client, uploadPhoto } from '../lib.js';
import { norm, toEn } from '../../shared/text.js';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const dry = process.argv.includes('--dry');
const [file, photosDir] = args;
if (!file) { console.log('الاستخدام: node excel_importer/import.js <ملف.xlsx> [فولدر الصور] [--dry]'); process.exit(1); }

const base = (n) => norm(String(n).trim().replace(/\.[a-z0-9]+$/i, ''));
const photos = new Map();
if (photosDir) for (const f of fs.readdirSync(photosDir)) if (/\.(jpe?g|png|webp|heic)$/i.test(f) && !f.startsWith('._')) photos.set(base(f), path.join(photosDir, f));

const wb = XLSX.read(fs.readFileSync(file), { type: 'buffer', codepage: 65001 });
const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }).slice(1).filter((r) => String(r[0] || '').trim());

const sb = client();
const { data: existing, error } = await sb.from('items').select('name_ar,name_norm').eq('is_active', true);
if (error) { console.error('❌', error.message); process.exit(1); }
const seen = new Map(existing.map((e) => [e.name_norm, `موجودة بالفعل باسم «${e.name_ar}»`]));

const add = [], skipped = [], noPhoto = [];
rows.forEach((r, k) => {
  const name = String(r[0]).trim(), n = norm(name), row = k + 2;
  if (seen.has(n)) { skipped.push(`صف ${row}: ${name} — ${seen.get(n)}`); return; }
  seen.set(n, `مكررة داخل الملف (نفس صف ${row})`);
  const want = String(r[4] || '').split(/[,،;؛]/).map(base).filter(Boolean);
  const files = (want.length ? want : [n]).map((w) => photos.get(w)).filter(Boolean);
  if (!files.length) noPhoto.push(name);
  add.push({ name, category: String(r[1] || '').trim(), qty: Math.max(1, parseInt(r[2], 10) || 1), price: Math.max(0, Number(r[3]) || 0), description: String(r[5] || '').trim(), files });
});

console.log(`\n📄 ${rows.length} صف في الملف`);
console.log(`✅ هتتضاف: ${add.length}`);
console.log(`⏭️  اتخطت (مكررة): ${skipped.length}`); skipped.forEach((s) => console.log('   - ' + s));
if (noPhoto.length) { console.log(`🖼️  من غير صورة: ${noPhoto.length}`); noPhoto.forEach((s) => console.log('   - ' + s)); }
if (dry) { console.log('\n(--dry) مفيش حاجة اتضافت.'); process.exit(0); }

let done = 0;
for (const it of add) {
  const images = [];
  for (const f of it.files) images.push(await uploadPhoto(sb, fs.readFileSync(f)));
  const { error: e } = await sb.from('items').insert({ name_ar: it.name, name_norm: norm(it.name), name_en: toEn(it.name), category: it.category, total_quantity: it.qty, price: it.price, description: it.description, images });
  if (e) console.log(`❌ ${it.name}: ${e.message}`); else done++;
  process.stdout.write(`\r⬆️  ${done}/${add.length}`);
}
console.log(`\n\n🎉 تمت إضافة ${done} أداة، واتخطى ${skipped.length} مكرر.`);
