import { useState } from 'react';
import { Minus, Plus, Calendar as CalIcon, Clock, User, Receipt, Check } from 'lucide-react';
import { T } from '../lib/i18n.js';
import { api } from '../lib/api.js';
import { addDays, ymd, fmtDate, fmtTime, fmtDur, money, itemName, uName, minName } from '../lib/format.js';
import { TIME_MIN, TIME_MAX, TIME_STEP } from '../../../shared/text.js';
import Calendar from './Calendar.jsx';
import { Modal, Btn, Field, Badge, ErrorText, inputCls } from './ui.jsx';
import { PLACEHOLDER } from '../lib/placeholder.js';

const TIMES = []; for (let m = TIME_MIN; m <= TIME_MAX; m += TIME_STEP) TIMES.push(m);

export default function BookingModal({ it, user, onClose, onBooked }) {
  const [qty, setQty] = useState(1), [date, setDate] = useState(ymd(addDays(1)));
  const [from, setFrom] = useState(10 * 60), [to, setTo] = useState(12 * 60), [notes, setNotes] = useState('');
  const [done, setDone] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const showPrice = user.role === 'coord' || user.role === 'admin', bad = to <= from;

  const submit = async () => {
    setErr(''); setBusy(true);
    try {
      const r = await api('/orders', { method: 'POST', body: { item_id: it.id, quantity: qty, date, start: from, end: to, notes } });
      setDone(r.order); onBooked();
    } catch (e) { setErr(e.message); if (e.code === 'NOT_ENOUGH') onBooked(); }
    setBusy(false);
  };

  if (done) return (
    <Modal title={T('تم تسجيل الطلب', 'Request recorded')} onClose={onClose}>
      <div className="mx-auto w-16 h-16 rounded-full bg-ok text-white grid place-items-center mb-4"><Check size={36} /></div>
      <div className="rounded-2xl bg-sand border border-line p-4 space-y-2 mb-4 text-[16px]">
        <p><b>{itemName(it)}</b> × {done.quantity}</p>
        <p className="flex items-center gap-2"><CalIcon size={18} className="text-brand" />{fmtDate(done.date)}</p>
        <p className="flex items-center gap-2"><Clock size={18} className="text-brand" />{fmtTime(done.start)} – {fmtTime(done.end)}</p>
        {showPrice && done.fee != null && <p className="flex items-center gap-2 font-bold"><Receipt size={18} className="text-brand" />{money(done.fee)}</p>}
      </div>
      <Btn className="w-full text-lg" icon={Check} onClick={onClose}>{T('تمام', 'Done')}</Btn>
    </Modal>
  );

  return (
    <Modal title={T('طلب', 'Request')} onClose={onClose}>
      <div className="flex gap-3 items-center mb-5">
        <img src={it.images?.[0] || PLACEHOLDER} alt="" className="w-24 aspect-[4/3] object-cover rounded-xl border border-line" />
        <div><p className="font-extrabold text-lg leading-snug">{itemName(it)}</p><Badge it={it} /></div>
      </div>
      <div className="mb-5"><span className="block font-bold mb-2">{T('الكمية المطلوبة', 'Quantity')}</span>
        <div className="flex items-center gap-3">
          <button type="button" aria-label="-" onClick={() => setQty(Math.max(1, qty - 1))} disabled={qty <= 1} className="w-14 h-14 rounded-2xl bg-sand grid place-items-center text-brand-800 disabled:opacity-40"><Minus size={26} /></button>
          <span className="text-3xl font-extrabold w-14 text-center">{qty}</span>
          <button type="button" aria-label="+" onClick={() => setQty(Math.min(it.available, qty + 1))} disabled={qty >= it.available} className="w-14 h-14 rounded-2xl bg-brand text-white grid place-items-center disabled:opacity-40"><Plus size={26} /></button>
          <span className="text-muted text-[15px]">{T(`أقصى حد: ${it.available}`, `Max: ${it.available}`)}</span>
        </div>
      </div>
      <div className="mb-5"><span className="block font-bold mb-2">{T('اليوم والتاريخ', 'Day & date')}</span>
        <Calendar value={date} onChange={setDate} />
        <p className="text-brand font-bold mt-2 flex items-center gap-2 text-lg"><CalIcon size={20} />{fmtDate(date)}</p>
      </div>
      <div className="mb-5 grid grid-cols-2 gap-3">
        <label><span className="block font-bold mb-2">{T('من الساعة', 'From')}</span>
          <select className={inputCls} value={from} onChange={(e) => { const v = +e.target.value; setFrom(v); if (to <= v) setTo(Math.min(v + 120, TIME_MAX)); }}>
            {TIMES.slice(0, -1).map((m) => <option key={m} value={m}>{fmtTime(m)}</option>)}</select></label>
        <label><span className="block font-bold mb-2">{T('إلى الساعة', 'To')}</span>
          <select className={inputCls + (bad ? ' !border-bad' : '')} value={to} onChange={(e) => setTo(+e.target.value)}>
            {TIMES.slice(1).map((m) => <option key={m} value={m}>{fmtTime(m)}</option>)}</select></label>
        {bad ? <p className="col-span-2 text-bad font-bold text-[15px]">{T('وقت النهاية لازم يكون بعد وقت البداية', 'End time must be after start time')}</p>
          : <p className="col-span-2 text-muted text-[15px]">{T('المدة:', 'Duration:')} {fmtDur(to - from)}</p>}
      </div>
      <Field label={T('ملاحظات إضافية (اختياري)', 'Extra notes (optional)')}>
        <textarea className={inputCls + ' py-3 min-h-[90px]'} value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} placeholder={T('مثال: محتاجين مشترك كهرباء طويل مع السماعة', 'e.g. We need a long extension cord with the speaker')} />
      </Field>
      <div className="rounded-2xl bg-sand border border-line p-4 mb-4 text-[16px] space-y-1">
        <p className="flex items-center gap-2"><User size={18} className="text-brand" /><b>{uName(user)}</b> — {minName(user.ministry)}</p>
        {showPrice && <p className="flex items-center gap-2 font-bold text-lg"><Receipt size={18} className="text-brand" />{money(it.price)} × {qty} = <span className="text-ok">{money(it.price * qty)}</span></p>}
        {user.role === 'coord' && <p className="text-[14px] text-muted">{T('هيتسجل في تاب «حساب الخدمة»', 'Will appear in the “Ministry account” tab')}</p>}
        {user.role === 'admin' && <p className="text-[14px] text-muted">{T('حجز داخلي للخدام – مش بيتحسب على أي خدمة', 'Internal booking – not billed to a ministry')}</p>}
      </div>
      <ErrorText>{err}</ErrorText>
      <Btn className="w-full text-lg" icon={Check} disabled={bad || busy || it.available < 1} onClick={submit}>{busy ? T('لحظة…', 'One moment…') : T('تأكيد الطلب', 'Confirm request')}</Btn>
    </Modal>
  );
}
