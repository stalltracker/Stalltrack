import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../lib/offline.js';
import PageHeader from '../components/PageHeader.jsx';
import { toast, ToastContainer } from '../components/Toast.jsx';

function ProductForm({ product, onSave, onCancel }) {
  const [form, setForm] = useState(
    product || { name: '', cost_price: '', sale_price: '', barcode: '', category: '', low_stock_threshold: '5' }
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function set(k, v) { setForm(f => ({ ...f, [k]: v })); }

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (Number(form.sale_price) < Number(form.cost_price)) {
      setError('Sale price must be at least the cost price');
      return;
    }
    setSaving(true);
    const method = product ? 'PUT' : 'POST';
    const path = product ? `/api/products/${product.id}` : '/api/products';
    const res = await apiFetch(path, { method, body: JSON.stringify({
      name: form.name,
      cost_price: Number(form.cost_price),
      sale_price: Number(form.sale_price),
      barcode: form.barcode || null,
      category: form.category || null,
      low_stock_threshold: Number(form.low_stock_threshold) || 5
    })});
    setSaving(false);
    if (!res.ok) { setError((await res.json()).error || 'Failed to save'); return; }
    onSave();
  }

  return (
    <form onSubmit={submit} className="px-4 py-4 space-y-4">
      <div>
        <label className="block text-sm font-semibold text-gray-700 mb-1.5">Product name *</label>
        <input className="input" value={form.name} onChange={e => set('name', e.target.value)} required maxLength={100} placeholder="e.g. Red Bull 250ml" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1.5">Cost price (£) *</label>
          <input className="input" type="number" step="0.01" min="0" value={form.cost_price} onChange={e => set('cost_price', e.target.value)} required placeholder="0.00" />
        </div>
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1.5">Sale price (£) *</label>
          <input className="input" type="number" step="0.01" min="0" value={form.sale_price} onChange={e => set('sale_price', e.target.value)} required placeholder="0.00" />
        </div>
      </div>
      <div>
        <label className="block text-sm font-semibold text-gray-700 mb-1.5">Barcode <span className="text-gray-400 font-normal">(optional)</span></label>
        <input className="input" value={form.barcode} onChange={e => set('barcode', e.target.value)} placeholder="EAN-13 or UPC" />
      </div>
      <div>
        <label className="block text-sm font-semibold text-gray-700 mb-1.5">Category <span className="text-gray-400 font-normal">(optional)</span></label>
        <input className="input" value={form.category} onChange={e => set('category', e.target.value)} placeholder="e.g. Drinks, Snacks" />
      </div>
      <div>
        <label className="block text-sm font-semibold text-gray-700 mb-1.5">Low stock alert at</label>
        <input className="input" type="number" min="0" value={form.low_stock_threshold} onChange={e => set('low_stock_threshold', e.target.value)} />
      </div>
      {error && (
        <div className="bg-red-50 border border-red-100 rounded-2xl px-4 py-3">
          <p className="text-red-600 text-sm">{error}</p>
        </div>
      )}
      <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save product'}</button>
      <button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>
    </form>
  );
}

export default function Products() {
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState('list');
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState('');
  const [loadError, setLoadError] = useState('');

  async function load() {
    setLoading(true);
    setLoadError('');
    try {
      const res = await apiFetch('/api/products');
      const json = await res.json();
      if (res.ok) setProducts(json.data || []);
      else setLoadError(json.error || `Error ${res.status}`);
    } catch {
      setLoadError('Could not reach server — is it running?');
    }
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function deleteProduct(id) {
    if (!window.confirm('Delete this product?')) return;
    const res = await apiFetch(`/api/products/${id}`, { method: 'DELETE' });
    if (res.ok) { toast('Product deleted'); load(); }
    else toast('Failed to delete', 'error');
  }

  const filtered = products.filter(p =>
    p.name.toLowerCase().includes(search.toLowerCase()) ||
    (p.category || '').toLowerCase().includes(search.toLowerCase())
  );

  if (mode === 'add') return (
    <>
      <PageHeader title="Add product" backTo={null} />
      <ProductForm onSave={() => { setMode('list'); load(); toast('Product added'); }} onCancel={() => setMode('list')} />
    </>
  );

  if (mode === 'edit') return (
    <>
      <PageHeader title="Edit product" backTo={null} />
      <ProductForm product={selected} onSave={() => { setMode('list'); load(); toast('Product updated'); }} onCancel={() => setMode('list')} />
    </>
  );

  return (
    <>
      <ToastContainer />
      <PageHeader
        title="Products"
        backTo="/"
        action={
          <div className="flex gap-2">
            <button
              onClick={() => navigate('/products/import')}
              className="text-xs font-semibold px-3 py-2 border border-gray-200 text-gray-600 rounded-xl bg-white shadow-sm active:bg-gray-50"
            >
              Import CSV
            </button>
            <button
              onClick={() => setMode('add')}
              className="text-xs font-semibold px-3 py-2 bg-brand text-white rounded-xl shadow-blue active:opacity-90"
            >
              + Add
            </button>
          </div>
        }
      />

      <div className="px-4 pt-3 pb-2">
        <input className="input" placeholder="Search products…" value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      {loadError && (
        <div className="mx-4 mb-2 bg-red-50 border border-red-100 rounded-2xl px-4 py-3">
          <p className="text-red-600 text-sm font-medium">{loadError}</p>
        </div>
      )}

      {loading ? (
        <div className="px-4 space-y-3 py-2">
          {[0,1,2].map(i => <div key={i} className="card h-16 animate-pulse bg-gray-50" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="px-4 py-16 text-center">
          <div className="w-16 h-16 bg-brand-50 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-brand" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
            </svg>
          </div>
          <p className="text-gray-500 font-medium mb-1">{products.length === 0 ? 'No products yet' : 'No matches'}</p>
          <p className="text-gray-400 text-sm mb-6">{products.length === 0 ? 'Add your first product to get started' : 'Try a different search'}</p>
          {products.length === 0 && (
            <>
              <button onClick={() => navigate('/products/import')} className="btn-primary mb-3">
                Import from CSV
              </button>
              <button onClick={() => setMode('add')} className="btn-secondary">
                Add manually
              </button>
            </>
          )}
        </div>
      ) : (
        <ul className="px-4 space-y-2 pb-4 pt-1">
          {filtered.map(p => (
            <li key={p.id} className="card flex items-center gap-3">
              <div className="w-10 h-10 bg-brand-50 rounded-xl flex items-center justify-center flex-shrink-0">
                <span className="text-brand font-bold text-sm">{p.name.charAt(0).toUpperCase()}</span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-gray-900 truncate">{p.name}</p>
                <p className="text-xs text-gray-400 mt-0.5">
                  Cost £{Number(p.cost_price).toFixed(2)} · Sale £{Number(p.sale_price).toFixed(2)}
                  {p.category ? <span className="text-brand-400"> · {p.category}</span> : ''}
                </p>
              </div>
              <div className="flex items-center gap-1 flex-shrink-0">
                <span className="text-sm font-semibold text-gray-600 mr-1">{p.stock_qty}</span>
                <button
                  onClick={() => { setSelected(p); setMode('edit'); }}
                  className="btn-ghost text-xs"
                >
                  Edit
                </button>
                <button onClick={() => deleteProduct(p.id)} className="btn-danger text-xs">Del</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
