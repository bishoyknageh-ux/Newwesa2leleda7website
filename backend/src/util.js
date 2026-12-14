import { TIME_MIN, TIME_MAX, TIME_STEP } from '../../shared/text.js';

export const bad = (res, message, code = 'BAD_REQUEST', status = 400) => res.status(status).json({ error: code, message });

/** Wrap async route handlers so thrown errors reach the error middleware. */
export const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Today's date in Cairo as YYYY-MM-DD. */
export const cairoToday = (offsetDays = 0) => {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
};

export const validBooking = ({ quantity, date, start, end }) => {
  if (!Number.isInteger(quantity) || quantity < 1) return 'الكمية لازم تكون 1 أو أكتر';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) return 'اختار التاريخ';
  if (date < cairoToday(1) || date > cairoToday(365)) return 'التاريخ لازم يكون من بكرة لحد سنة قدام';
  for (const m of [start, end]) {
    if (!Number.isInteger(m) || m < TIME_MIN || m > TIME_MAX || m % TIME_STEP) return 'وقت غير صحيح';
  }
  if (end <= start) return 'وقت النهاية لازم يكون بعد وقت البداية';
  return null;
};

/** Normalise Egyptian mobiles: +201xxxxxxxxx, 00201xxxxxxxxx, 201xxxxxxxxx and 01xxxxxxxxx are the same number. */
export const cleanPhone = (p) => String(p || '')
  .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
  .replace(/[^\d+]/g, '')
  .replace(/^(?:\+|00)?20(?=1\d{9}$)/, '0');
