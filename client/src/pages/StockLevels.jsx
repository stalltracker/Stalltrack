import { useState, useEffect } from 'react';
import { apiFetch } from '../lib/offline.js';
import PageHeader from '../components/PageHeader.jsx';
import { toast, ToastContainer } from '../components/Toast.jsx';

function badge(p) {
  if (p.stock_qty <= 2) return <span className="badge-red">Critical</span>;
  if (p.stock_qty <= p.low_stock_threshold) return <span className="badge-amber">Low</span>;
  return <span className="badge-green">Good</span>;
}

function sortByStatus(products) {
  const order = p => {
    if (p.stock_qty <= 2) return 0;
    if (p.stock_qty <= p.low_stock_threshold) return 1;
    return 2;
  };
  return [...products].sort((a, b) => order(a) - order(b));
}

export default function StockLevels() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [adjusting, setAdjusting] = useState(null);
  const [delta, setDelta] = useState('');
  const [reason, setReason] = useState('delivery');
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState('all'); // 'all' | 'low'

  async function load() {
    setLoading(true);
    const res = await apiFetch('/api/stock');
    if (res.ok) setProducts(sortByStatus((await res.json()).data || []));
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function saveAdjustment() {
    if (!delta || isNaN(Number(delta))) return;
    setSaving(true);
    const res = await apiFetch('/api/stock/adjust', {
      method: 'POST',
      body: JSON.stringify({
        product_id: adjusting.id,
        delta: Number(delta),
        reason
      })
    });
    setSaving(false);
    if (res.ok) {
      toast('Stock updated');
      setAdjusting(null);
      setDelta('');
      load();
    } else {
      toast((await res.json()).error || 'Failed to update', 'error');
    }
  }

  const displayed = filter === 'low'
    ? products.filter(p => p.stock_qty <= p.low_stock_threshold)
    : products;

  return (
    <>
      <ToastContainer />
      <PageHeader title="Stock Levels" />

      <div className="px-4 py-3 flex gap-2">
        <button
          onClick={() => setFilter('all')}
          className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors
            ${filter === 'all' ? 'bg-brand text-white' : 'bg-gray-100 text-gray-600'}`}
        >All</button>
        <button
          onClick={() => setFilter('low')}
          className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors
            ${filter === 'low' ? 'bg-red-500 text-white' : 'bg-gray-100 text-gray-600'}`}
        >Low &amp; Critical</button>
      </div>

      {loading ? (
        <div className="px-4 space-y-2">
          {[0,1,2,3].map(i => <div key={i} className="card h-14 animate-pulse bg-gray-100" />)}
        </div>
      ) : displayed.length === 0 ? (
        <div className="px-4 py-12 text-center text-gray-400">
          {filter === 'low' ? 'No low stock items — great!' : 'No products found'}
        </div>
      ) : (
        <ul className="px-4 space-y-2 pb-4">
          {displayed.map(p => (
            <li key={p.id}>
              <button
                className="card w-full text-left flex items-center gap-3 active:bg-gray-50"
                onClick={() => { setAdjusting(p); setDelta(''); setReason('delivery'); }}
              >
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-gray-900 truncate">{p.name}</p>
                  {p.category && <p className="text-xs text-gray-400">{p.category}</p>}
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="text-xl font-bold text-gray-900">{p.stock_qty}</p>
                  {badge(p)}
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* Adjust stock modal */}
      {adjusting && (
        <div className="fixed inset-0 bg-black/50 flex items-end z-50" onClick={() => setAdjusting(null)}>
          <div className="bg-white w-full max-w-md mx-auto rounded-t-3xl p-6 space-y-4" onClick={e => e.stopPropagation()}>
            <div>
              <h2 className="text-lg font-bold text-gray-900">{adjusting.name}</h2>
              <p className="text-gray-500 text-sm">Current stock: {adjusting.stock_qty}</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Change (use + or − number, e.g. +10 or -2)
              </label>
              <input
                className="input text-center text-2xl font-bold"
                value={delta}
                onChange={e => setDelta(e.target.value)}
                placeholder="+10"
                autoFocus
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Reason</label>
              <select className="input" value={reason} onChange={e => setReason(e.target.value)}>
                <option value="delivery">Delivery received</option>
                <option value="correction">Stock correction</option>
                <option value="waste">Waste / damage</option>
              </select>
            </div>

            <button onClick={saveAdjustment} className="btn-primary" disabled={saving}>
              {saving ? 'Saving…' : 'Update stock'}
            </button>
            <button onClick={() => setAdjusting(null)} className="btn-secondary">Cancel</button>
          </div>
        </div>
      )}
    </>
  );
}
