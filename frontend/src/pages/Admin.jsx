import { useEffect, useState } from 'react';
import { Plus, FileSpreadsheet, ClipboardList, Package, Receipt, Users, RotateCcw, XCircle, History, Pencil, Trash2, Check, KeyRound } from 'lucide-react';
import { T, L } from '../lib/i18n.js';
import { api } from '../lib/api.js';
import { money, itemName, minName, uName, ROLE_LBL } from '../lib/format.js';
import { MINISTRIES, TITLES } from '../../../shared/text.js';
import { PLACEHOLDER } from '../lib/placeholder.js';
import OrderCard from '../components/OrderCard.jsx';
import { Btn, Modal, Field, ErrorText, Spinner, inputCls } from '../components/ui.jsx';

function ActiveOrders({ say, onChanged }) {
  const [status, setStatus] = useState('active'), [orders, setOrders] = useState(null);
  const load = () => { setOrders(null); api(`/admin/orders?status=${status}`).then((r) => setOrders(r.orders)).catch((e) => say(e.message, 'warn')); };
  useEffect(load, [status]);
  const act = async (o, kind) => {
    try { await api(kind === 'return' ? `/admin/orders/${o.id}/return` : `/orders/${o.id}/cancel`, { method: 'PATCH' }); say(kind === 'return' ? T('اترجعت ورجعت للمخزن', 'Returned and restocked') : T('اتلغى الطلب', 'Request cancelled')); load(); onChanged(); }
    catch (e) { say(e.message, 'warn'); }
  };
  return <>
    <div className="flex gap-2 mb-4 overflow-x-auto">{[['active', T('معاهم دلوقتي', 'Out now')], ['returned', T('اترجعت', 'Returned')], ['cancelled', T('اتلغت', 'Cancelled')]].map(([k, l]) =>
      <button key={k} onClick={() => setStatus(k)} className={`shrink-0 min-h-[44px] rounded-full px-4 font-bold border-2 ${status === k ? 'bg-brand-800 border-brand-800 text-white' : 'bg-white border-line'}`}>{l}</button>)}</div>
    {!orders ? <Spinner /> : orders.length ? <div className="grid lg:grid-cols-2 gap-x-4">{orders.map((o) =>
      <OrderCard key={o.id} o={o} showPrice>{o.status === 'active' && <div className="mt-3 flex flex-wrap gap-2">
        <Btn kind="ok" icon={RotateCcw} onClick={() => act(o, 'return')}>{T('اترجعت (رجّعها للمخزن)', 'Mark returned (restock)')}</Btn>
        <Btn kind="ghost" icon={XCircle} className="!text-bad" onClick={() => act(o, 'cancel')}>{T('إلغاء', 'Cancel')}</Btn>
      </div>}</OrderCard>)}</div> : <p className="text-muted">{T('مفيش طلبات هنا.', 'Nothing here.')}</p>}
  </>;
}

function ItemsTable({ items, onEdit, onDelete, onHistory }) {
  if (!items) return <Spinner />;
  return (
    <div className="bg-white rounded-2xl border border-line overflow-x-auto">
      <table className="w-full text-[16px] min-w-[820px]">
        <thead><tr className="bg-sand text-muted">{[T('الأداة', 'Item'), T('التصنيف', 'Category'), T('المتاح / الكلي', 'Avail / Total'), T('السعر', 'Fee'), ''].map((h, k) => <th key={k} className="text-start p-3 font-bold">{h}</th>)}</tr></thead>
        <tbody>{items.map((it) =>
          <tr key={it.id} className="border-t border-line">
            <td className="p-3"><div className="flex items-center gap-3"><img src={it.images[0] || PLACEHOLDER} alt="" loading="lazy" className="w-14 aspect-[4/3] object-cover rounded-lg" /><b>{itemName(it)}</b></div></td>
            <td className="p-3">{it.category}</td>
            <td className="p-3"><span className={`font-extrabold ${it.available ? 'text-ok' : 'text-bad'}`}>{it.available}</span> / {it.total_quantity}</td>
            <td className="p-3 whitespace-nowrap">{money(it.price)}</td>
            <td className="p-3"><div className="flex gap-2 justify-end">
              <Btn kind="ghost" icon={History} className="!min-h-[44px]" onClick={() => onHistory(it)}>{T('السجل', 'History')}</Btn>
              <Btn kind="ghost" icon={Pencil} className="!min-h-[44px]" onClick={() => onEdit(it)}>{T('تعديل', 'Edit')}</Btn>
              <Btn kind="ghost" icon={Trash2} className="!min-h-[44px] !text-bad" onClick={() => onDelete(it)}>{T('حذف', 'Delete')}</Btn>
            </div></td>
          </tr>)}</tbody>
      </table>
    </div>
  );
}

function Billing({ say }) {
  const [rows, setRows] = useState(null);
  const load = () => api('/admin/billing').then((r) => setRows(r.billing)).catch((e) => say(e.message, 'warn'));
  useEffect(() => { load(); }, []);
  const settle = async (m) => { try { await api(`/admin/billing/${m}/settle`, { method: 'POST' }); say(T(`تم تسجيل سداد ${MINISTRIES[m][0]}`, `Marked ${MINISTRIES[m][1]} as paid`)); load(); } catch (e) { say(e.message, 'warn'); } };
  if (!rows) return <Spinner />;
  return rows.length ? <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">{rows.map((b) =>
    <div key={b.ministry} className="bg-white rounded-2xl border border-line p-4">
      <p className="font-extrabold text-lg">{minName(b.ministry)}</p>
      <p className="text-muted text-[15px] mb-2">{T('أمين الخدمة:', 'Coordinator:')} {b.coordinators.join('، ') || T('لم يُحدد', 'Not set')}</p>
      <p className="text-3xl font-extrabold text-amber-700 mb-1">{money(b.due)}</p>
      <p className="text-sm text-muted mb-3">{b.count} {T('طلب غير مسدد', 'unpaid')}</p>
      <Btn kind="ok" icon={Check} className="w-full" onClick={() => settle(b.ministry)}>{T('تم السداد', 'Mark as paid')}</Btn>
    </div>)}</div> : <p className="text-muted">{T('كل الحسابات مسددة.', 'All accounts settled.')}</p>;
}

function UsersTable({ me, say }) {
  const [users, setUsers] = useState(null), [pw, setPw] = useState(null);
  const load = () => api('/admin/users').then((r) => setUsers(r.users)).catch((e) => say(e.message, 'warn'));
  useEffect(() => { load(); }, []);
  const patch = async (u, body) => {
    try { const r = await api(`/admin/users/${u.id}`, { method: 'PATCH', body }); setUsers((us) => us.map((x) => (x.id === u.id ? { ...x, ...r.user } : x))); say(T('اتحفظ', 'Saved')); }
    catch (e) { say(e.message, 'warn'); }
  };
  if (!users) return <Spinner />;
  const sel = inputCls + ' !min-h-[44px] !px-2';
  return <>
    <div className="bg-white rounded-2xl border border-line overflow-x-auto">
      <table className="w-full text-[16px] min-w-[860px]">
        <thead><tr className="bg-sand text-muted">{[T('الاسم', 'Name'), T('الموبايل', 'Phone'), T('اللقب', 'Title'), T('الخدمة', 'Ministry'), T('الصلاحية', 'Role'), ''].map((h, k) => <th key={k} className="text-start p-3 font-bold">{h}</th>)}</tr></thead>
        <tbody>{users.map((u) =>
          <tr key={u.id} className="border-t border-line">
            <td className="p-3 font-bold">{uName(u)}</td><td className="p-3" dir="ltr">{u.phone}</td>
            <td className="p-3"><select className={sel} value={u.title ?? ''} onChange={(e) => patch(u, { title: e.target.value === '' ? null : +e.target.value })}><option value="">—</option>{TITLES.map((t, i) => <option key={i} value={i}>{L(t)}</option>)}</select></td>
            <td className="p-3"><select className={sel} value={u.ministry ?? ''} onChange={(e) => patch(u, { ministry: e.target.value === '' ? null : +e.target.value })}><option value="">—</option>{MINISTRIES.map((m, i) => <option key={i} value={i}>{L(m)}</option>)}</select></td>
            <td className="p-3"><select className={sel} value={u.role} disabled={u.id === me.id} onChange={(e) => patch(u, { role: e.target.value })}>{Object.keys(ROLE_LBL).map((r) => <option key={r} value={r}>{L(ROLE_LBL[r])}</option>)}</select></td>
            <td className="p-3"><Btn kind="ghost" icon={KeyRound} className="!min-h-[44px]" onClick={() => setPw({ u, v: '' })}>{T('كلمة سر جديدة', 'New password')}</Btn></td>
          </tr>)}</tbody>
      </table>
    </div>
    <p className="text-muted text-[14px] mt-2">{T('أمين الخدمة: غيّر صلاحيته لـ «أمين خدمة» واختار خدمته. الأسعار بتظهر لأمين الخدمة وخدام وسائل الإيضاح بس.', 'To make a coordinator, set the role to “Coordinator” and pick the ministry.')}</p>
    {pw && <Modal title={T('كلمة سر جديدة لـ ', 'New password for ') + uName(pw.u)} onClose={() => setPw(null)}>
      <Field label={T('كلمة السر الجديدة (6 حروف أو أكتر)', 'New password (6+ characters)')}><input className={inputCls} value={pw.v} onChange={(e) => setPw({ ...pw, v: e.target.value })} autoComplete="new-password" /></Field>
      <Btn className="w-full" icon={Check} disabled={pw.v.length < 6} onClick={async () => { try { await api(`/admin/users/${pw.u.id}/reset-password`, { method: 'POST', body: { password: pw.v } }); say(T('اتغيرت كلمة السر – ابعتها له', 'Password changed')); setPw(null); } catch (e) { say(e.message, 'warn'); } }}>{T('حفظ', 'Save')}</Btn>
    </Modal>}
  </>;
}

export default function Admin({ me, items, say, onAdd, onEdit, onDelete, onImport, onHistory, onChanged }) {
  const [tab, setTab] = useState('orders');
  const tabs = [['orders', T('الطلبات', 'Bookings'), ClipboardList], ['items', T('الأدوات', 'Items'), Package], ['billing', T('حسابات الخدمات', 'Ministry accounts'), Receipt], ['users', T('المستخدمين', 'Users'), Users]];
  return (
    <section className="max-w-[1240px] mx-auto px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 className="text-2xl font-extrabold">{T('لوحة الإدارة', 'Dashboard')}</h2>
        <div className="flex flex-wrap gap-2"><Btn icon={Plus} onClick={onAdd}>{T('إضافة أداة', 'Add item')}</Btn><Btn kind="dark" icon={FileSpreadsheet} onClick={onImport}>{T('رفع من Excel', 'Upload Excel')}</Btn></div>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-2 mb-4">{tabs.map(([k, l, Ic]) =>
        <button key={k} onClick={() => setTab(k)} className={`shrink-0 min-h-[48px] rounded-xl px-4 font-bold flex items-center gap-2 border-2 ${tab === k ? 'bg-brand-800 text-white border-brand-800' : 'bg-white border-line'}`}><Ic size={20} />{l}{k === 'items' && items && <span className={`rounded-full px-2 text-sm ${tab === k ? 'bg-white/20' : 'bg-sand'}`}>{items.length}</span>}</button>)}</div>
      {tab === 'orders' && <ActiveOrders say={say} onChanged={onChanged} />}
      {tab === 'items' && <ItemsTable items={items} onEdit={onEdit} onDelete={onDelete} onHistory={onHistory} />}
      {tab === 'billing' && <Billing say={say} />}
      {tab === 'users' && <UsersTable me={me} say={say} />}
    </section>
  );
}
