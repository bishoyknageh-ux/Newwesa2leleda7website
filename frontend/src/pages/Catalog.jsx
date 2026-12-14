import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { T } from '../lib/i18n.js';
import { norm } from '../../../shared/text.js';
import ItemCard from '../components/ItemCard.jsx';
import { Spinner } from '../components/ui.jsx';

export default function Catalog({ items, categories, role, onOrder, onEdit, onDelete, onHistory }) {
  const [q, setQ] = useState(''), [cat, setCat] = useState('all'), [onlyAvail, setOnlyAvail] = useState(false);
  const [limit, setLimit] = useState(48);
  const shown = useMemo(() => (items || []).filter((it) => (cat === 'all' || it.category === cat) && (!onlyAvail || it.available > 0)
    && (!q || norm(`${it.name_ar} ${it.name_en} ${it.category}`).includes(norm(q)))), [items, q, cat, onlyAvail]);
  return (
    <section className="max-w-[1240px] mx-auto px-4 py-5">
      <div className="flex flex-col sm:flex-row gap-3 mb-3">
        <div className="relative flex-1">
          <Search className="absolute top-1/2 -translate-y-1/2 start-4 text-muted" />
          <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setLimit(48); }} placeholder={T('دوّر بالاسم…', 'Search by name…')} aria-label={T('بحث', 'Search')}
            className="w-full rounded-xl bg-white border border-line ps-12 pe-4 min-h-[52px] outline-none focus:border-brand" />
        </div>
        <select value={cat} onChange={(e) => { setCat(e.target.value); setLimit(48); }} aria-label={T('التصنيف', 'Category')} className="rounded-xl bg-white border border-line px-4 min-h-[52px] sm:w-72 outline-none focus:border-brand">
          <option value="all">{T('كل التصنيفات', 'All categories')}</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
        <label className="flex items-center gap-2 font-bold cursor-pointer min-h-[44px]">
          <input type="checkbox" checked={onlyAvail} onChange={() => setOnlyAvail(!onlyAvail)} className="w-5 h-5 accent-[#C0602E]" />{T('المتاح بس', 'Available only')}
        </label>
        {items && <span className="text-muted">{T(`${shown.length} أداة`, `${shown.length} items`)}</span>}
      </div>
      {!items ? <Spinner /> : shown.length ? <>
        <div className="grid gap-5 grid-cols-[repeat(auto-fill,minmax(min(100%,270px),1fr))]">
          {shown.slice(0, limit).map((it) => <ItemCard key={it.id} it={it} role={role} onOrder={onOrder} onEdit={onEdit} onDelete={onDelete} onHistory={onHistory} />)}
        </div>
        {shown.length > limit && <div className="text-center mt-6"><button onClick={() => setLimit(limit + 48)} className="min-h-[48px] rounded-xl px-6 font-bold bg-white border-2 border-line hover:bg-sand">{T(`عرض أكتر (${shown.length - limit} كمان)`, `Show more (${shown.length - limit} more)`)}</button></div>}
      </> : <div className="text-center py-16 text-muted"><Search size={40} className="mx-auto mb-2" /><p className="text-lg font-bold">{T('مفيش نتايج', 'No results')}</p></div>}
    </section>
  );
}
