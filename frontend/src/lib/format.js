import { LANG, T, L } from './i18n.js';
import { MINISTRIES, TITLES } from '../../../shared/text.js';

export const TEAM = ['خدام وسائل الإيضاح', 'A/V Servants'];
export const ROLE_LBL = { servant: ['خادم', 'Servant'], coord: ['أمين خدمة', 'Coordinator'], admin: TEAM };
export const minName = (i) => (i == null ? L(TEAM) : L(MINISTRIES[i] || ['—', '—']));
export const uName = (u) => (u ? (u.title != null && TITLES[u.title] ? L(TITLES[u.title]) + ' ' : '') + u.name : '');
export const itemName = (it) => (it ? (LANG === 'ar' ? it.name_ar : it.name_en || it.name_ar) : T('أداة محذوفة', 'Deleted item'));

const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDays = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
export const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const loc = () => (LANG === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB');
export const fmtDate = (s) => new Intl.DateTimeFormat(loc(), { weekday: 'long', day: 'numeric', month: 'long' }).format(parseYmd(s));
export const fmtShort = (s) => new Intl.DateTimeFormat(loc(), { day: 'numeric', month: 'short', year: 'numeric' }).format(parseYmd(s));
export const monthName = (y, m) => new Intl.DateTimeFormat(loc(), { month: 'long', year: 'numeric' }).format(new Date(y, m, 1, 12));

/** 12-hour Arabic time — never 24h (e.g. 09:00 صباحاً, 01:30 ظهراً, 06:00 مساءً). */
export const fmtTime = (m) => {
  const h = Math.floor(m / 60), mm = m % 60, h12 = h % 12 === 0 ? 12 : h % 12;
  const per = LANG === 'ar' ? (h < 12 ? 'صباحاً' : h < 15 ? 'ظهراً' : 'مساءً') : (h < 12 ? 'AM' : 'PM');
  return `${pad(h12)}:${pad(mm)} ${per}`;
};
export const fmtDur = (min) => {
  const h = Math.floor(min / 60), half = min % 60 >= 30;
  if (LANG !== 'ar') return `${h}${half ? '.5' : ''} h`;
  const base = h === 0 ? '' : h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : h <= 10 ? `${h} ساعات` : `${h} ساعة`;
  return half ? (base ? base + ' ونص' : 'نص ساعة') : base;
};
export const money = (n) => `${Number(n || 0).toLocaleString('en-US')} ${T('ج.م', 'EGP')}`;
