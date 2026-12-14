import { Calendar as CalIcon, Clock, MessageSquare } from 'lucide-react';
import { fmtDate, fmtTime, money, itemName, minName } from '../lib/format.js';
import { Status } from './ui.jsx';

export default function OrderCard({ o, showPrice, children }) {
  return (
    <div className="rounded-2xl bg-white border border-line p-4 mb-3">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <p className="font-extrabold text-[17px]">{itemName(o.item)} <span className="text-muted">× {o.quantity}</span></p>
          <p className="text-[15px] text-muted">{o.user?.label} · {minName(o.ministry)}{o.user?.phone && <span dir="ltr"> · {o.user.phone}</span>}</p>
        </div>
        <Status o={o} showPay={showPrice} />
      </div>
      <div className="mt-2 text-[15px] flex flex-wrap gap-x-5 gap-y-1">
        <span className="flex items-center gap-1.5"><CalIcon size={17} className="text-brand" />{fmtDate(o.date)}</span>
        <span className="flex items-center gap-1.5"><Clock size={17} className="text-brand" />{fmtTime(o.start)} – {fmtTime(o.end)}</span>
        {showPrice && o.fee != null && <span className="font-extrabold text-ok">{money(o.fee)}</span>}
      </div>
      {o.notes && <p className="mt-2 text-[15px] text-muted flex gap-1.5"><MessageSquare size={17} className="mt-1 shrink-0" />{o.notes}</p>}
      {children}
    </div>
  );
}
