import express from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { supabase, photoUrl, must, BUCKET } from './db.js';
import { optionalAuth, requireAuth, requireRole, signToken, publicUser, canSeePrice } from './auth.js';
import { ah, bad, validBooking, cleanPhone, cairoToday } from './util.js';
import { norm, toEn, MINISTRIES } from '../../shared/text.js';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '4mb' }));
app.use(optionalAuth);

const api = express.Router();
app.use('/api', api);

// ── helpers ─────────────────────────────────────────────────────────────
const shapeItem = (i, user) => ({
  id: i.id, name_ar: i.name_ar, name_en: i.name_en || i.name_ar, description: i.description || '',
  category: i.category || '', total_quantity: i.total_quantity, available: i.available ?? i.total_quantity,
  images: (i.images || []).map(photoUrl), image_paths: user?.role === 'admin' ? i.images || [] : undefined,
  ...(canSeePrice(user) ? { price: Number(i.price) } : {}),
});
const userLabel = (u) => (u ? `${u.title === 0 ? 'أنكل ' : u.title === 1 ? 'ميس ' : ''}${u.name}` : '');
const ORDER_SELECT = '*, item:items(id,name_ar,name_en,images), user:app_users(id,title,name,phone,ministry)';
const shapeOrder = (o, withFee) => ({
  id: o.id, item_id: o.item_id, quantity: o.quantity, date: o.booking_date, start: o.start_min, end: o.end_min,
  notes: o.notes || '', status: o.status, ministry: o.ministry, created_at: o.created_at,
  item: o.item ? { id: o.item.id, name_ar: o.item.name_ar, name_en: o.item.name_en, image: photoUrl(o.item.images?.[0]) } : null,
  user: o.user ? { id: o.user.id, label: userLabel(o.user), phone: withFee ? o.user.phone : undefined } : null,
  ...(withFee ? { fee: Number(o.fee), paid: o.paid } : {}),
});

// ── meta & health ───────────────────────────────────────────────────────
api.get('/health', (_req, res) => res.json({ ok: true }));
// Daily Vercel cron hits this so the free Supabase project never pauses for inactivity.
api.get('/keepalive', ah(async (_req, res) => {
  const { count } = await supabase.from('items').select('id', { count: 'exact', head: true });
  res.json({ ok: true, items: count, at: new Date().toISOString() });
}));
api.get('/meta', ah(async (_req, res) => {
  const rows = must(await supabase.from('items').select('category').eq('is_active', true));
  const categories = [...new Set(rows.map((r) => r.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar'));
  res.json({ ministries: MINISTRIES, categories, today: cairoToday() });
}));

// ── auth ────────────────────────────────────────────────────────────────
api.post('/auth/register', ah(async (req, res) => {
  const { title, name, password, ministry } = req.body || {};
  const phone = cleanPhone(req.body?.phone);
  if (![0, 1].includes(title)) return bad(res, 'اختار أنكل أو ميس');
  if (!name || String(name).trim().length < 2) return bad(res, 'اكتب الاسم');
  if (phone.length < 10) return bad(res, 'رقم الموبايل مش صحيح');
  if (!password || String(password).length < 6) return bad(res, 'كلمة السر لازم تكون 6 حروف أو أكتر');
  if (!Number.isInteger(ministry) || ministry < 0 || ministry >= MINISTRIES.length) return bad(res, 'اختار خدمتك');
  const exists = must(await supabase.from('app_users').select('id').eq('phone', phone).maybeSingle());
  if (exists) return bad(res, 'الرقم ده متسجل قبل كده، جرّب تسجيل الدخول', 'PHONE_TAKEN', 409);
  const admins = String(process.env.ADMIN_PHONES || '').split(',').map(cleanPhone).filter(Boolean);
  const role = admins.includes(phone) ? 'admin' : 'servant';
  const password_hash = await bcrypt.hash(String(password), 10);
  const user = must(await supabase.from('app_users')
    .insert({ title, name: String(name).trim(), phone, password_hash, role, ministry: role === 'admin' ? null : ministry })
    .select().single());
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
}));

api.post('/auth/login', ah(async (req, res) => {
  const phone = cleanPhone(req.body?.phone);
  const user = must(await supabase.from('app_users').select('*').eq('phone', phone).maybeSingle());
  if (!user || !(await bcrypt.compare(String(req.body?.password || ''), user.password_hash)))
    return bad(res, 'رقم الموبايل أو كلمة السر غلط', 'BAD_LOGIN', 401);
  res.json({ token: signToken(user), user: publicUser(user) });
}));

api.get('/auth/me', requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

// ── items (public; prices only for coordinators & admin) ────────────────
api.get('/items', ah(async (req, res) => {
  const rows = must(await supabase.from('items_live').select('*').eq('is_active', true).order('category').order('name_ar'));
  res.json({ items: rows.map((i) => shapeItem(i, req.user)) });
}));

api.get('/items/:id/history', requireRole('coord', 'admin'), ah(async (req, res) => {
  const rows = must(await supabase.from('orders').select(ORDER_SELECT).eq('item_id', req.params.id)
    .neq('status', 'cancelled').order('booking_date', { ascending: false }).order('start_min', { ascending: false }));
  res.json({ orders: rows.map((o) => shapeOrder(o, true)) });
}));

// ── bookings ────────────────────────────────────────────────────────────
api.post('/orders', requireAuth, ah(async (req, res) => {
  const b = req.body || {};
  const input = { quantity: Number(b.quantity), date: b.date, start: Number(b.start), end: Number(b.end) };
  const err = validBooking(input);
  if (err) return bad(res, err);
  if (req.user.role !== 'admin' && req.user.ministry == null) return bad(res, 'حسابك مش مربوط بخدمة، كلّم خدام وسائل الإيضاح');
  const { data, error } = await supabase.rpc('create_order', {
    p_item: b.item_id, p_user: req.user.id, p_qty: input.quantity, p_date: input.date,
    p_start: input.start, p_end: input.end, p_notes: String(b.notes || '').slice(0, 500),
  });
  if (error) {
    const m = /NOT_ENOUGH:(\d+)/.exec(error.message);
    if (m) return bad(res, Number(m[1]) ? `المتاح دلوقتي ${m[1]} بس` : 'الأداة دي اتحجزت بالكامل', 'NOT_ENOUGH', 409);
    if (/ITEM_NOT_FOUND/.test(error.message)) return bad(res, 'الأداة مش موجودة', 'NOT_FOUND', 404);
    throw error;
  }
  const o = must(await supabase.from('orders').select(ORDER_SELECT).eq('id', data.id).single());
  res.status(201).json({ order: shapeOrder(o, canSeePrice(req.user)) });
}));

api.get('/orders/mine', requireAuth, ah(async (req, res) => {
  const rows = must(await supabase.from('orders').select(ORDER_SELECT).eq('user_id', req.user.id)
    .order('booking_date', { ascending: false }));
  res.json({ orders: rows.map((o) => shapeOrder(o, canSeePrice(req.user))) });
}));

// A servant can cancel their own booking before its day.
api.patch('/orders/:id/cancel', requireAuth, ah(async (req, res) => {
  const o = must(await supabase.from('orders').select('*').eq('id', req.params.id).maybeSingle());
  if (!o || (o.user_id !== req.user.id && req.user.role !== 'admin')) return bad(res, 'الطلب مش موجود', 'NOT_FOUND', 404);
  if (o.status !== 'active') return bad(res, 'الطلب ده مش ممكن يتلغي');
  if (req.user.role !== 'admin' && o.booking_date <= cairoToday()) return bad(res, 'مينفعش تلغي في نفس اليوم، كلّم خدام وسائل الإيضاح');
  must(await supabase.from('orders').update({ status: 'cancelled' }).eq('id', o.id));
  res.json({ ok: true });
}));

// ── coordinator: ministry account ───────────────────────────────────────
api.get('/ledger', requireRole('coord'), ah(async (req, res) => {
  if (req.user.ministry == null) return res.json({ orders: [] });
  const rows = must(await supabase.from('orders').select(ORDER_SELECT).eq('ministry', req.user.ministry)
    .neq('status', 'cancelled').order('booking_date', { ascending: false }));
  res.json({ orders: rows.map((o) => shapeOrder(o, true)) });
}));

// ── admin (خدام وسائل الإيضاح) ──────────────────────────────────────────
const admin = express.Router();
admin.use(requireRole('admin'));
api.use('/admin', admin);

const itemPayload = (b, partial = false) => {
  const out = {};
  if (!partial || b.name_ar !== undefined) {
    const n = String(b.name_ar || '').trim();
    if (!n) throw Object.assign(new Error('اكتب اسم الأداة'), { status: 400 });
    out.name_ar = n; out.name_norm = norm(n);
    out.name_en = String(b.name_en || '').trim() || toEn(n);
  }
  if (!partial || b.category !== undefined) out.category = String(b.category || '').trim();
  if (!partial || b.description !== undefined) out.description = String(b.description || '').trim();
  if (!partial || b.total_quantity !== undefined) {
    const q = Number(b.total_quantity);
    if (!Number.isInteger(q) || q < 0) throw Object.assign(new Error('الكمية لازم تكون رقم صحيح'), { status: 400 });
    out.total_quantity = q;
  }
  if (!partial || b.price !== undefined) {
    const p = Number(b.price || 0);
    if (!(p >= 0)) throw Object.assign(new Error('السعر لازم يكون رقم'), { status: 400 });
    out.price = p;
  }
  if (b.images !== undefined) out.images = (Array.isArray(b.images) ? b.images : []).filter((x) => typeof x === 'string').slice(0, 10);
  return out;
};

const findDuplicate = async (name, exceptId) => {
  let q = supabase.from('items').select('id,name_ar').eq('name_norm', norm(name)).eq('is_active', true);
  if (exceptId) q = q.neq('id', exceptId);
  return must(await q.limit(1))[0] || null;
};

admin.post('/items', ah(async (req, res) => {
  const p = itemPayload(req.body || {});
  const dup = await findDuplicate(p.name_ar);
  if (dup) return bad(res, `الأداة دي موجودة بالفعل باسم «${dup.name_ar}»`, 'DUPLICATE', 409);
  const row = must(await supabase.from('items').insert(p).select().single());
  res.status(201).json({ item: shapeItem(row, req.user) });
}));

admin.patch('/items/:id', ah(async (req, res) => {
  const p = itemPayload(req.body || {}, true);
  if (p.name_ar) { const dup = await findDuplicate(p.name_ar, req.params.id); if (dup) return bad(res, `فيه أداة تانية بنفس الاسم «${dup.name_ar}»`, 'DUPLICATE', 409); }
  if (p.total_quantity !== undefined) {
    const act = must(await supabase.from('orders').select('quantity').eq('item_id', req.params.id).eq('status', 'active'));
    const out = act.reduce((s, o) => s + o.quantity, 0);
    if (p.total_quantity < out) return bad(res, `فيه ${out} قطعة محجوزة دلوقتي، الكمية مينفعش تقل عن كده`);
  }
  p.updated_at = new Date().toISOString();
  const row = must(await supabase.from('items').update(p).eq('id', req.params.id).select().single());
  res.json({ item: shapeItem(row, req.user) });
}));

// Soft delete: history and old bookings stay intact.
admin.delete('/items/:id', ah(async (req, res) => {
  must(await supabase.from('items').update({ is_active: false, updated_at: new Date().toISOString() }).eq('id', req.params.id));
  res.json({ ok: true });
}));

// One compressed photo per request (keeps under the hosting body limit).
admin.post('/upload', ah(async (req, res) => {
  const m = /^data:(image\/(jpeg|png|webp));base64,(.+)$/.exec(String(req.body?.data || ''));
  if (!m) return bad(res, 'الصورة لازم تكون JPG أو PNG أو WEBP');
  const buf = Buffer.from(m[3], 'base64');
  if (buf.length > 3 * 1024 * 1024) return bad(res, 'الصورة كبيرة قوي');
  const ext = m[2] === 'jpeg' ? 'jpg' : m[2];
  const path = `items/${crypto.randomUUID()}.${ext}`;
  must(await supabase.storage.from(BUCKET).upload(path, buf, { contentType: m[1], cacheControl: '31536000', upsert: false }));
  res.status(201).json({ path, url: photoUrl(path) });
}));

// Excel import step 1: which names already exist?
admin.post('/import/check', ah(async (req, res) => {
  const names = (req.body?.names || []).map(String);
  const existing = must(await supabase.from('items').select('name_ar,name_norm').eq('is_active', true));
  const map = new Map(existing.map((e) => [e.name_norm, e.name_ar]));
  res.json({ results: names.map((n) => ({ name: n, existing: map.get(norm(n)) || null })) });
}));

// Excel import step 2: insert, re-checking duplicates on the server.
admin.post('/import', ah(async (req, res) => {
  const rows = Array.isArray(req.body?.items) ? req.body.items.slice(0, 1000) : [];
  const existing = must(await supabase.from('items').select('name_ar,name_norm').eq('is_active', true));
  const seen = new Map(existing.map((e) => [e.name_norm, e.name_ar]));
  const added = [], skipped = [], toInsert = [];
  for (const r of rows) {
    let p;
    try { p = itemPayload(r); } catch (e) { skipped.push({ name: r?.name_ar || '', reason: e.message }); continue; }
    if (seen.has(p.name_norm)) { skipped.push({ name: p.name_ar, reason: `موجودة بالفعل باسم «${seen.get(p.name_norm)}»` }); continue; }
    seen.set(p.name_norm, p.name_ar); toInsert.push(p);
  }
  if (toInsert.length) {
    const ins = must(await supabase.from('items').insert(toInsert).select('id,name_ar'));
    added.push(...ins);
  }
  res.json({ added, skipped });
}));

admin.get('/orders', ah(async (req, res) => {
  const status = ['active', 'returned', 'cancelled'].includes(req.query.status) ? req.query.status : 'active';
  const rows = must(await supabase.from('orders').select(ORDER_SELECT).eq('status', status)
    .order('booking_date', { ascending: status === 'active' }).limit(500));
  res.json({ orders: rows.map((o) => shapeOrder(o, true)) });
}));

admin.patch('/orders/:id/return', ah(async (req, res) => {
  const row = must(await supabase.from('orders').update({ status: 'returned', returned_at: new Date().toISOString() })
    .eq('id', req.params.id).eq('status', 'active').select('id'));
  if (!row.length) return bad(res, 'الطلب ده اترجع قبل كده', 'NOT_ACTIVE', 409);
  res.json({ ok: true });
}));

admin.get('/billing', ah(async (_req, res) => {
  const rows = must(await supabase.from('orders').select('ministry,fee').eq('paid', false).neq('status', 'cancelled').not('ministry', 'is', null));
  const coords = must(await supabase.from('app_users').select('id,title,name,ministry').eq('role', 'coord'));
  const by = new Map();
  rows.forEach((r) => { const b = by.get(r.ministry) || { ministry: r.ministry, due: 0, count: 0 }; b.due += Number(r.fee); b.count++; by.set(r.ministry, b); });
  res.json({ billing: [...by.values()].filter((b) => b.count).map((b) => ({ ...b, coordinators: coords.filter((c) => c.ministry === b.ministry).map(userLabel) })) });
}));

admin.post('/billing/:ministry/settle', ah(async (req, res) => {
  const m = Number(req.params.ministry);
  if (!Number.isInteger(m)) return bad(res, 'خدمة غير صحيحة');
  must(await supabase.from('orders').update({ paid: true, paid_at: new Date().toISOString() }).eq('ministry', m).eq('paid', false).neq('status', 'cancelled'));
  res.json({ ok: true });
}));

admin.get('/users', ah(async (_req, res) => {
  const rows = must(await supabase.from('app_users').select('id,title,name,phone,role,ministry,created_at').order('created_at', { ascending: false }));
  res.json({ users: rows });
}));

admin.patch('/users/:id', ah(async (req, res) => {
  const b = req.body || {}, p = {};
  if (b.role !== undefined) {
    if (!['servant', 'coord', 'admin'].includes(b.role)) return bad(res, 'صلاحية غير صحيحة');
    if (req.params.id === req.user.id && b.role !== 'admin') return bad(res, 'مينفعش تشيل صلاحية الأدمن من حسابك انت');
    p.role = b.role;
  }
  if (b.ministry !== undefined) p.ministry = b.ministry === null ? null : Number(b.ministry);
  if (b.title !== undefined) p.title = [0, 1].includes(b.title) ? b.title : null;
  const row = must(await supabase.from('app_users').update(p).eq('id', req.params.id).select('id,title,name,phone,role,ministry').single());
  res.json({ user: row });
}));

admin.post('/users/:id/reset-password', ah(async (req, res) => {
  const pw = String(req.body?.password || '');
  if (pw.length < 6) return bad(res, 'كلمة السر لازم تكون 6 حروف أو أكتر');
  must(await supabase.from('app_users').update({ password_hash: await bcrypt.hash(pw, 10) }).eq('id', req.params.id));
  res.json({ ok: true });
}));

// ── errors ──────────────────────────────────────────────────────────────
api.use((_req, res) => bad(res, 'Not found', 'NOT_FOUND', 404));
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'SERVER_ERROR' : 'BAD_REQUEST', message: status >= 500 ? 'حصلت مشكلة، جرّب تاني' : err.message });
});

export default app;
