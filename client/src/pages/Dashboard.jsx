import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../lib/offline.js';
import { usePendingSync } from '../hooks/usePendingSync.js';
import { supabase } from '../lib/supabase.js';
import { ToastContainer } from '../components/Toast.jsx';

export default function Dashboard() {
  const navigate = useNavigate();
  const { pendingCount } = usePendingSync();
  const [summary, setSummary] = useState(null);
  const [lowStock, setLowStock] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [sumRes, lowRes] = await Promise.all([
          apiFetch('/api/sales/summary'),
          apiFetch('/api/stock?low=true')
        ]);
        if (sumRes.ok) setSummary((await sumRes.json()).data);
        if (lowRes.ok) setLowStock((await lowRes.json()).data || []);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  async function signOut() {
    await supabase.auth.signOut();
  }

  const fmt = (n) => n != null ? `£${Number(n).toFixed(2)}` : '£0.00';

  const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <>
      <ToastContainer />

      {/* Hero header */}
      <div className="hero-gradient px-5 pt-12 pb-8">
        <div className="flex items-start justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight">StallTrack</h1>
            <p className="text-blue-200 text-sm mt-0.5">{today}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => navigate('/products')}
              className="text-xs font-semibold px-3 py-2 bg-white/15 text-white rounded-xl border border-white/20 active:bg-white/25 transition-colors"
            >
              Products
            </button>
            <button
              onClick={signOut}
              className="text-xs font-semibold px-3 py-2 bg-white/10 text-white/70 rounded-xl active:bg-white/20 transition-colors"
            >
              Sign out
            </button>
          </div>
        </div>

        {/* Metric cards inside hero */}
        {loading ? (
          <div className="grid grid-cols-3 gap-3">
            {[0,1,2].map(i => <div key={i} className="h-20 bg-white/10 rounded-2xl animate-pulse" />)}
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-3">
            <MetricCard label="Revenue" value={fmt(summary?.revenue_today)} color="blue" />
            <MetricCard label="Profit" value={fmt(summary?.profit_today)} color="green" />
            <MetricCard label="Units" value={summary?.units_today ?? 0} color="purple" />
          </div>
        )}
      </div>

      <div className="px-4 py-5 space-y-4">
        {/* Pending sync banner */}
        {pendingCount > 0 && (
          <div className="flex items-center gap-3 bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3">
            <div className="w-2 h-2 bg-amber-500 rounded-full flex-shrink-0 animate-pulse" />
            <span className="text-sm text-amber-800 font-medium">
              {pendingCount} sale{pendingCount > 1 ? 's' : ''} queued — will sync when online
            </span>
          </div>
        )}

        {/* Low stock alert */}
        {lowStock.length > 0 && (
          <button className="w-full text-left" onClick={() => navigate('/stock')}>
            <div className="bg-red-50 border border-red-100 rounded-2xl p-4">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 bg-red-100 rounded-lg flex items-center justify-center">
                    <svg className="w-3.5 h-3.5 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                  </div>
                  <span className="text-sm font-semibold text-red-800">
                    {lowStock.length} low stock item{lowStock.length > 1 ? 's' : ''}
                  </span>
                </div>
                <svg className="w-4 h-4 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              </div>
              <ul className="space-y-0.5 pl-8">
                {lowStock.slice(0, 3).map(p => (
                  <li key={p.id} className="text-xs text-red-700">
                    {p.name} — {p.stock_qty} left
                  </li>
                ))}
                {lowStock.length > 3 && (
                  <li className="text-xs text-red-400 font-medium">+{lowStock.length - 3} more…</li>
                )}
              </ul>
            </div>
          </button>
        )}

        {/* Quick actions */}
        <div>
          <p className="section-title">Quick actions</p>
          <div className="grid grid-cols-2 gap-3">
            <ActionCard
              onClick={() => navigate('/sale')}
              color="blue"
              icon={<CartIcon />}
              label="Record Sale"
              sub="Tap to sell"
            />
            <ActionCard
              onClick={() => navigate('/stock')}
              color="slate"
              icon={<BoxIcon />}
              label="Stock"
              sub="View levels"
            />
          </div>
        </div>
      </div>
    </>
  );
}

function MetricCard({ label, value, color }) {
  const colors = {
    blue:   'bg-white/15 border-white/10',
    green:  'bg-white/15 border-white/10',
    purple: 'bg-white/15 border-white/10',
  };
  return (
    <div className={`${colors[color]} border rounded-2xl p-3 backdrop-blur-sm`}>
      <p className="text-[10px] font-semibold text-blue-200 uppercase tracking-widest mb-1">{label}</p>
      <p className="text-xl font-bold text-white leading-tight">{value}</p>
    </div>
  );
}

function ActionCard({ onClick, icon, label, sub, color }) {
  const colors = {
    blue:  'bg-brand text-white shadow-blue',
    slate: 'bg-white text-gray-800 shadow-card border border-gray-100',
  };
  const subColors = { blue: 'text-blue-200', slate: 'text-gray-400' };

  return (
    <button
      onClick={onClick}
      className={`${colors[color]} rounded-2xl p-5 flex flex-col gap-3 text-left active:opacity-90 active:scale-[0.98] transition-all`}
    >
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${color === 'blue' ? 'bg-white/20' : 'bg-brand-50'}`}>
        <span className={color === 'blue' ? 'text-white' : 'text-brand'}>{icon}</span>
      </div>
      <div>
        <p className="font-bold text-base leading-tight">{label}</p>
        <p className={`text-xs mt-0.5 ${subColors[color]}`}>{sub}</p>
      </div>
    </button>
  );
}

function CartIcon() {
  return (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
    </svg>
  );
}

function BoxIcon() {
  return (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
    </svg>
  );
}
