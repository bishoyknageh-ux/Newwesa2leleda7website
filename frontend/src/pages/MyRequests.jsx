import { useEffect, useState } from 'react';
import { XCircle } from 'lucide-react';
import { T } from '../lib/i18n.js';
import { api } from '../lib/api.js';
import { ymd, addDays } from '../lib/format.js';
import OrderCard from '../components/OrderCard.jsx';
import { Btn, Spinner, ErrorText } from '../components/ui.jsx';

export default function MyRequests({ user, say, onChanged }) {
  const [orders, setOrders] = useState(null), [err, setErr] = useState('');
  const load = () => api('/orders/mine').then((r) => setOrders(r.orders)).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  const cancel = async (o) => {
    try { await api(`/orders/${o.id}/cancel`, { method: 'PATCH' }); say(T('اتلغى الطلب ورجعت الأداة للمتاح', 'Request cancelled')); load(); onChanged(); }
    catch (e) { say(e.message, 'warn'); }
  };
  const tomorrow = ymd(addDays(1));
  return (
    <section className="max-w-[900px] mx-auto px-4 py-6">
      <h2 className="text-2xl font-extrabold mb-4">{T('طلباتي', 'My requests')}</h2>
      <ErrorText>{err}</ErrorText>
      {!orders && !err ? <Spinner /> : orders?.length ? orders.map((o) =>
        <OrderCard key={o.id} o={o} showPrice={user.role !== 'servant'}>
          {o.status === 'active' && o.date >= tomorrow && <div className="mt-3"><Btn kind="ghost" icon={XCircle} className="!text-bad" onClick={() => cancel(o)}>{T('إلغاء الطلب', 'Cancel request')}</Btn></div>}
        </OrderCard>)
        : orders && <p className="text-muted text-center py-10">{T('لسه مطلبتش حاجة.', 'No requests yet.')}</p>}
    </section>
  );
}
