import { useCallback, useEffect, useRef, useState } from 'react';
import { LayoutGrid, ClipboardList, Receipt, Shield, LogIn, LogOut, User, Trash2 } from 'lucide-react';
import { LANG, setLANG, T, L } from './lib/i18n.js';
import { api, getToken, setToken } from './lib/api.js';
import { uName, minName, itemName, ROLE_LBL } from './lib/format.js';
import Catalog from './pages/Catalog.jsx';
import MyRequests from './pages/MyRequests.jsx';
import Ledger from './pages/Ledger.jsx';
import Admin from './pages/Admin.jsx';
import AuthModal from './components/AuthModal.jsx';
import BookingModal from './components/BookingModal.jsx';
import HistoryModal from './components/HistoryModal.jsx';
import ItemForm from './components/ItemForm.jsx';
import ImportModal from './components/ImportModal.jsx';
import { Modal, Btn, Toast, Spinner } from './components/ui.jsx';

const VIEWS = ['catalog', 'mine', 'ledger', 'admin'];
const viewFromHash = () => { const h = location.hash.slice(1); return VIEWS.includes(h) ? h : 'catalog'; };

export default function App() {
  const [lang, setLang] = useState(LANG); setLANG(lang);
  const [user, setUser] = useState(null), [ready, setReady] = useState(!getToken());
  const [items, setItems] = useState(null), [categories, setCategories] = useState([]);
  const [view, setViewState] = useState(viewFromHash), [modal, setModal] = useState(null), [toast, setToast] = useState(null);
  const tRef = useRef();
  const role = user?.role || 'guest';

  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; }, [lang]);
  const setView = (v) => { setViewState(v); history.replaceState(null, '', v === 'catalog' ? location.pathname : '#' + v); window.scrollTo(0, 0); };
  useEffect(() => { const f = () => setViewState(viewFromHash()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);

  const say = useCallback((m, k = 'ok') => { setToast({ m, k }); clearTimeout(tRef.current); tRef.current = setTimeout(() => setToast(null), 3500); }, []);
  const loadItems = useCallback(() => Promise.all([api('/items'), api('/meta')])
    .then(([r, m]) => { setItems(r.items); setCategories(m.categories); })
    .catch((e) => say(e.message, 'warn')), [say]);

  useEffect(() => {
    if (!getToken()) return;
    api('/auth/me').then((r) => setUser(r.user)).catch(() => setToken(null)).finally(() => { setReady(true); });
  }, []);
  useEffect(() => { if (ready) loadItems(); }, [ready, user?.id, user?.role]);

  const logout = () => { setToken(null); setUser(null); setView('catalog'); say(T('خرجت من حسابك', 'Signed out')); };
  const order = (it) => (user ? setModal({ t: 'book', it }) : setModal({ t: 'auth', after: it }));

  const nav = [['catalog', T('الأدوات', 'Items'), LayoutGrid],
    ...(role === 'servant' ? [['mine', T('طلباتي', 'My requests'), ClipboardList]] : []),
    ...(role === 'coord' ? [['ledger', T('حساب الخدمة', 'Ministry account'), Receipt], ['mine', T('طلباتي', 'My requests'), ClipboardList]] : []),
    ...(role === 'admin' ? [['admin', T('لوحة الإدارة', 'Dashboard'), Shield]] : [])];
  const allowed = nav.map((n) => n[0]);
  const current = allowed.includes(view) ? view : 'catalog';

  const handlers = {
    onOrder: order,
    onEdit: (it) => setModal({ t: 'form', it }),
    onDelete: (it) => setModal({ t: 'del', it }),
    onHistory: (it) => setModal({ t: 'hist', it }),
  };

  return (
    <div className="min-h-screen flex flex-col">
      <header className="bg-brand-800 text-white sticky top-0 z-40">
        <div className="max-w-[1240px] mx-auto px-4 py-2.5 flex flex-wrap items-center gap-x-5 gap-y-2">
          <button onClick={() => setView('catalog')} className="flex items-center gap-3 text-start">
            <img src="/logo.jpg" alt={T('شعار خدمة وسائل الإيضاح', 'Ministry logo')} className="w-12 h-12 rounded-full bg-white" />
            <span><span className="block text-[12px] opacity-80 leading-tight">{T('كنيسة مار مرقس الرسول بالجيزة', 'St. Mark Church – Giza')}</span>
              <span className="block text-lg font-extrabold leading-tight">{T('خدمة وسائل الإيضاح', 'Teaching Aids Ministry')}</span></span>
          </button>
          {nav.length > 1 && <nav className="flex gap-1 overflow-x-auto order-last w-full md:order-none md:w-auto">
            {nav.map(([k, l, Ic]) => <button key={k} onClick={() => setView(k)} aria-current={current === k ? 'page' : undefined}
              className={`shrink-0 min-h-[44px] rounded-xl px-3 font-bold flex items-center gap-2 ${current === k ? 'bg-white/15 text-white' : 'text-white/80 hover:text-white'}`}><Ic size={19} />{l}</button>)}
          </nav>}
          <div className="ms-auto flex flex-wrap items-center gap-2">
            <div className="flex rounded-xl border border-white/25 p-0.5" role="group" aria-label="Language">
              <button onClick={() => setLang('en')} className={`px-3 min-h-[40px] rounded-lg font-bold text-[14px] ${lang === 'en' ? 'bg-white text-brand-800' : ''}`}>English</button>
              <button onClick={() => setLang('ar')} className={`px-3 min-h-[40px] rounded-lg font-bold text-[14px] ${lang === 'ar' ? 'bg-white text-brand-800' : ''}`}>عربي</button>
            </div>
            {user ? <>
              <span className="min-h-[44px] rounded-full border border-white/25 ps-1 pe-3 flex items-center gap-2 text-[14px]">
                <span className="w-9 h-9 rounded-full bg-brand grid place-items-center"><User size={18} /></span>
                <span><b>{uName(user)}</b><span className="block text-[12px] opacity-80 leading-tight">{L(ROLE_LBL[user.role])}{user.ministry != null ? ' · ' + minName(user.ministry) : ''}</span></span>
              </span>
              <button onClick={logout} className="min-h-[44px] rounded-xl border border-white/25 px-3 font-bold flex items-center gap-2 hover:bg-white/10"><LogOut size={18} />{T('خروج', 'Sign out')}</button>
            </> : <button onClick={() => setModal({ t: 'auth' })} className="min-h-[44px] rounded-xl bg-brand hover:bg-brand-700 px-4 font-bold flex items-center gap-2"><LogIn size={20} />{T('دخول / حساب جديد', 'Sign in / Register')}</button>}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {!ready ? <Spinner />
          : current === 'admin' ? <Admin me={user} items={items} say={say} onImport={() => setModal({ t: 'import' })} onAdd={() => setModal({ t: 'form' })} onChanged={loadItems} {...handlers} />
          : current === 'ledger' ? <Ledger user={user} say={say} />
          : current === 'mine' ? <MyRequests user={user} say={say} onChanged={loadItems} />
          : <Catalog items={items} categories={categories} role={role} {...handlers} />}
      </main>

      <footer className="bg-brand-800 text-white/80"><div className="max-w-[1240px] mx-auto px-4 py-4 text-[14px]">{T('كنيسة مار مرقس الرسول بالجيزة – خدمة وسائل الإيضاح', 'St. Mark the Apostle Church in Giza – Teaching Aids Ministry')}</div></footer>

      {modal?.t === 'auth' && <AuthModal onClose={() => setModal(null)} onDone={(u, how) => {
        setUser(u); setReady(true); say(how === 'reg' ? T('تم إنشاء الحساب', 'Account created') : T(`أهلاً ${uName(u)}`, `Welcome ${uName(u)}`));
        const after = modal.after; setModal(after ? { t: 'book', it: after } : null);
      }} />}
      {modal?.t === 'book' && user && <BookingModal it={items?.find((x) => x.id === modal.it.id) || modal.it} user={user} onClose={() => setModal(null)} onBooked={loadItems} />}
      {modal?.t === 'hist' && <HistoryModal it={modal.it} onClose={() => setModal(null)} />}
      {modal?.t === 'form' && <ItemForm it={modal.it} categories={categories} onClose={() => setModal(null)} onSaved={(m) => { setModal(null); say(m); loadItems(); }} />}
      {modal?.t === 'import' && <ImportModal onClose={() => setModal(null)} onDone={loadItems} />}
      {modal?.t === 'del' && <Modal title={T('حذف أداة', 'Delete item')} onClose={() => setModal(null)}>
        <p className="text-lg mb-5">{T('متأكد إنك عايز تحذف', 'Delete')} <b>{itemName(modal.it)}</b>{T('؟ سجلها القديم هيفضل محفوظ.', '? Its history is kept.')}</p>
        <div className="grid grid-cols-2 gap-2">
          <Btn kind="danger" icon={Trash2} onClick={async () => { try { await api(`/admin/items/${modal.it.id}`, { method: 'DELETE' }); setModal(null); say(T('تم حذف الأداة', 'Item deleted')); loadItems(); } catch (e) { say(e.message, 'warn'); } }}>{T('أيوه، احذف', 'Yes, delete')}</Btn>
          <Btn kind="soft" onClick={() => setModal(null)}>{T('لأ، رجوع', 'No, go back')}</Btn>
        </div>
      </Modal>}
      <Toast toast={toast} />
    </div>
  );
}
