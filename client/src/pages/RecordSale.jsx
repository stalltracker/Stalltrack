import { useState, useEffect } from 'react';
import { apiFetch, queueSale } from '../lib/offline.js';
import { usePendingSync } from '../hooks/usePendingSync.js';
import PageHeader from '../components/PageHeader.jsx';
import { toast, ToastContainer } from '../components/Toast.jsx';

export default function RecordSale() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [qty, setQty] = useState(1);
  const [confirming, setConfirming] = useState(false);
  const { refresh } = usePendingSync();

  useEffect(() => {
    apiFetch('/api/products').then(async r => {
      if (r.ok) setProducts((await r.json()).data || []);
      setLoading(false);
    });
  }, []);

  const filtered = products.filter(p =>
    p.name.toLowerCase().includes(search.toLowerCase()) ||
    (p.category || '').toLowerCase().includes(search.toLowerCase())
  );

  async function confirmSale() {
    setConfirming(true);
    const payload = {
      product_id: selected.id,
      quantity: qty,
      sale_price: selected.sale_price,
      cost_price: selected.cost_price,
      source: 'manual'
    };

    try {
      const res = await apiFetch('/api/sales', { method: 'POST', body: JSON.stringify(payload) });
      if (res.ok) {
        toast(`Sold ${qty}× ${selected.name}`);
        setProducts(prev => prev.map(p =>
          p.id === selected.id ? { ...p, stock_qty: p.stock_qty - qty } : p
        ));
      } else {
        toast((await res.json()).error || 'Failed to record sale', 'error');
      }
    } catch {
      await queueSale(payload);
      await refresh();
      toast('Saved offline — will sync when connected', 'info');
      setProducts(prev => prev.map(p =>
        p.id === selected.id ? { ...p, stock_qty: p.stock_qty - qty } : p
      ));
    }
    setSelected(null);
    setQty(1);
    setConfirming(false);
  }

  function stockBadge(p) {
    if (p.stock_qty <= 2) return <span className="badge-red">Critical</span>;
    if (p.stock_qty <= p.low_stock_threshold) return <span className="badge-amber">Low</span>;
    return null;
  }

  const inStock = filtered.filter(p => p.stock_qty > 0);
  const outOfStock = filtered.filter(p => p.stock_qty === 0);

  return (
    <>
      <ToastContainer />
      <PageHeader title="Record Sale" />

      <div className="px-4 py-3">
        <input
          className="input"
          placeholder="Search products…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          autoFocus
        />
      </div>

      {loading ? (
        <div className="px-4 grid grid-cols-2 gap-3">
          {[0,1,2,3].map(i => <div key={i} className="card h-28 animate-pulse bg-gray-50" />)}
        </div>
      ) : (
        <div className="px-4 pb-6">
          {inStock.length === 0 && outOfStock.length === 0 && (
            <div className="py-16 text-center">
              <p className="text-gray-400 font-medium">No products found</p>
            </div>
          )}

          {inStock.length > 0 && (
            <div className="grid grid-cols-2 gap-3 mb-4">
              {inStock.map(p => (
                <button
                  key={p.id}
                  onClick={() => { setSelected(p); setQty(1); }}
                  className="card text-left active:scale-[0.97] transition-all hover:shadow-card-md"
                >
                  <div className="w-8 h-8 bg-brand-50 rounded-xl flex items-center justify-center mb-2">
                    <span className="text-brand font-bold text-xs">{p.name.charAt(0).toUpperCase()}</span>
                  </div>
                  <p className="font-semibold text-gray-900 truncate text-sm leading-tight">{p.name}</p>
                  <p className="text-brand font-bold text-lg mt-1">£{Number(p.sale_price).toFixed(2)}</p>
                  <div className="flex items-center justify-between mt-1.5">
                    <span className="text-xs text-gray-400">{p.stock_qty} left</span>
                    {stockBadge(p)}
                  </div>
                </button>
              ))}
            </div>
          )}

          {outOfStock.length > 0 && (
            <>
              <p className="section-title mt-2">Out of stock</p>
              <div className="grid grid-cols-2 gap-3">
                {outOfStock.map(p => (
                  <div key={p.id} className="card opacity-40">
                    <div className="w-8 h-8 bg-gray-100 rounded-xl flex items-center justify-center mb-2">
                      <span className="text-gray-400 font-bold text-xs">{p.name.charAt(0).toUpperCase()}</span>
                    </div>
                    <p className="font-semibold text-gray-500 truncate text-sm">{p.name}</p>
                    <p className="text-gray-400 font-bold text-lg mt-1">£{Number(p.sale_price).toFixed(2)}</p>
                    <span className="text-xs text-gray-400 mt-1.5 block">0 left</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Sale modal */}
      {selected && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-end z-50" onClick={() => setSelected(null)}>
          <div
            className="bg-white w-full max-w-md mx-auto rounded-t-3xl p-6 space-y-5 shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto -mt-1" />
            <div>
              <h2 className="text-xl font-bold text-gray-900">{selected.name}</h2>
              <p className="text-gray-400 text-sm mt-0.5">£{Number(selected.sale_price).toFixed(2)} each · {selected.stock_qty} in stock</p>
            </div>

            <div className="flex items-center gap-4 justify-center py-2">
              <button
                onClick={() => setQty(q => Math.max(1, q - 1))}
                className="w-12 h-12 rounded-2xl border-2 border-gray-200 text-2xl font-bold flex items-center justify-center active:bg-gray-50 transition-colors"
              >−</button>
              <span className="text-5xl font-bold w-16 text-center text-gray-900">{qty}</span>
              <button
                onClick={() => setQty(q => Math.min(selected.stock_qty, q + 1))}
                className="w-12 h-12 rounded-2xl border-2 border-brand text-brand text-2xl font-bold flex items-center justify-center active:bg-brand-50 transition-colors"
              >+</button>
            </div>

            <div className="bg-brand-50 rounded-2xl px-4 py-3 text-center">
              <p className="text-sm text-brand-400 font-medium">Total</p>
              <p className="text-3xl font-bold text-brand">£{(Number(selected.sale_price) * qty).toFixed(2)}</p>
            </div>

            <button onClick={confirmSale} className="btn-primary" disabled={confirming}>
              {confirming ? 'Recording…' : 'Confirm sale'}
            </button>
            <button onClick={() => setSelected(null)} className="btn-secondary">Cancel</button>
          </div>
        </div>
      )}
    </>
  );
}
