import { useEffect, useState } from 'react';
import { Calendar as CalIcon, Clock } from 'lucide-react';
import { T } from '../lib/i18n.js';
import { api } from '../lib/api.js';
import { fmtDate, fmtShort, fmtTime, fmtDur, money, itemName, minName } from '../lib/format.js';
import { Modal, Status, Spinner, ErrorText } from './ui.jsx';

/** Who took this item, from which ministry, when and for how long. */
export default function HistoryModal({ it, onClose }) {
  const [hs, setHs] = useState(null), [err, setErr] = useState('');
  useEffect(() => { api(`/items/${it.id}/history`).then((r) => setHs(r.orders)).catch((e) => setErr(e.message)); }, [it.id]);
  const units = (hs || []).reduce((s, o) => s + o.quantity, 0), out = (hs || []).filter((o) => o.status === 'active').reduce((s, o) => s + o.quantity, 0);
  return (
    <Modal wide title={T('سجل الأداة: ', 'History: ') + itemName(it)} onClose={onClose}>
      <ErrorText>{err}</ErrorText>
      {!hs && !err ? <Spinner /> : hs && <>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          {[[T('مرات الحجز', 'Times booked'), hs.length], [T('إجمالي القطع', 'Total units'), units], [T('معاها دلوقتي', 'Out now'), out], [T('آخر حجز', 'Last booking'), hs[0] ? fmtShort(hs[0].date) : '—']].map(([l, v]) =>
            <div key={l} className="rounded-2xl bg-sand border border-line p-3"><p className="text-[14px] text-muted">{l}</p><p className="text-2xl font-extrabold">{v}</p></div>)}
        </div>
        {hs.length ? <div className="space-y-2">{hs.map((o) =>
          <div key={o.id} className="rounded-2xl border border-line p-3 grid gap-1 sm:grid-cols-[1.3fr_1.4fr_auto] sm:items-center">
            <div><p className="font-extrabold">{o.user?.label}</p><p className="text-[14px] text-muted">{minName(o.ministry)}</p></div>
            <div className="text-[15px]">
              <p className="flex items-center gap-1.5"><CalIcon size={16} className="text-brand" />{fmtDate(o.date)}</p>
              <p className="flex items-center gap-1.5"><Clock size={16} className="text-brand" />{fmtTime(o.start)} – {fmtTime(o.end)} <span className="text-muted">({fmtDur(o.end - o.start)})</span></p>
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:justify-end"><span className="font-bold">× {o.quantity}</span>{o.fee != null && <span className="font-bold text-ok">{money(o.fee)}</span>}<Status o={o} showPay={false} /></div>
          </div>)}</div>
          : <p className="text-muted text-center py-8">{T('الأداة دي لسه محدش طلبها.', 'No one has booked this item yet.')}</p>}
      </>}
    </Modal>
  );
}
