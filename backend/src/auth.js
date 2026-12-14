import jwt from 'jsonwebtoken';
import { supabase } from './db.js';

const SECRET = process.env.JWT_SECRET || 'dev-only-secret-change-me';
const TOKEN_DAYS = 120; // long sessions: servants of all ages shouldn't have to log in often

export const signToken = (user) => jwt.sign({ sub: user.id }, SECRET, { expiresIn: `${TOKEN_DAYS}d` });

export const publicUser = (u) => u && ({ id: u.id, title: u.title, name: u.name, phone: u.phone, role: u.role, ministry: u.ministry });

/** Attaches req.user when a valid token is sent; never blocks (guests allowed). */
export const optionalAuth = async (req, _res, next) => {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return next();
  try {
    const { sub } = jwt.verify(token, SECRET);
    const { data } = await supabase.from('app_users').select('*').eq('id', sub).maybeSingle();
    if (data) req.user = data;
  } catch { /* invalid/expired token → treated as guest */ }
  next();
};

export const requireAuth = (req, res, next) =>
  req.user ? next() : res.status(401).json({ error: 'LOGIN_REQUIRED', message: 'سجّل دخولك الأول' });

export const requireRole = (...roles) => (req, res, next) =>
  !req.user ? res.status(401).json({ error: 'LOGIN_REQUIRED', message: 'سجّل دخولك الأول' })
  : roles.includes(req.user.role) ? next()
  : res.status(403).json({ error: 'FORBIDDEN', message: 'مش مسموح لحسابك' });

/** Prices are visible to coordinators and the A/V team only. */
export const canSeePrice = (u) => !!u && (u.role === 'coord' || u.role === 'admin');
