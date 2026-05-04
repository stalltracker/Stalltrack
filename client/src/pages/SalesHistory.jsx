import { useState, useEffect } from 'react';
import { apiFetch } from '../lib/offline.js';
import PageHeader from '../components/PageHeader.jsx';

export default function SalesHistory() {
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  async function load() {
    setLoading(true);
    const params = new URLSearchParams();
    if (dateFrom) params.set('from', dateFrom);
    if (dateTo) params.set('to', dateTo);
    const res = await apiFetch(`/api/sales?${params}`);
    if (res.ok) setSales((await res.json()).data || []);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  function fmt(n) { return `£${Number(n).toFixed(2)}`; }
  function fmtDate(s) {
    return new Date(s).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  return (
    <>
      <PageHeader title="Sales History" backTo="/" />

      <div className="px-4 py-3 flex gap-2 items-end">
        <div className="flex-1">
          <label className="block text-xs text-gray-500 mb-1">From</label>
          <input type="date" className="input text-sm" value={dateFrom} onChange={e => setDateFrom(e.target.value)} />
        </div>
        <div className="flex-1">
          <label className="block text-xs text-gray-500 mb-1">To</label>
          <input type="date" className="input text-sm" value={dateTo} onChange={e => setDateTo(e.target.value)} />
        </div>
        <button onClick={load} className="px-4 py-3 bg-brand text-white rounded-xl text-sm font-semibold">
          Filter
        </button>
      </div>

      {loading ? (
        <div className="px-4 space-y-2">
          {[0,1,2,3].map(i => <div key={i} className="card h-14 animate-pulse bg-gray-100" />)}
        </div>
      ) : sales.length === 0 ? (
        <div className="px-4 py-12 text-center text-gray-400">No sales found</div>
      ) : (
        <ul className="px-4 space-y-2 pb-4">
          {sales.map(s => (
            <li key={s.id} className="card flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-gray-900 truncate">{s.products?.name || 'Unknown product'}</p>
                <p className="text-xs text-gray-400">{fmtDate(s.created_at)} · {s.source}</p>
              </div>
              <div className="text-right flex-shrink-0">
                <p className="font-semibold text-gray-900">{fmt(s.sale_price * s.quantity)}</p>
                <p className="text-xs text-green-600">+{fmt(s.profit)} profit</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
