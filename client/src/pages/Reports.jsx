import { useState, useEffect } from 'react';
import { apiFetch } from '../lib/offline.js';
import PageHeader from '../components/PageHeader.jsx';
import { useNavigate } from 'react-router-dom';

export default function Reports() {
  const navigate = useNavigate();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch('/api/sales/summary').then(async r => {
      if (r.ok) setSummary((await r.json()).data);
      setLoading(false);
    });
  }, []);

  const fmt = n => n != null ? `£${Number(n).toFixed(2)}` : '£0.00';

  return (
    <>
      <PageHeader title="Reports" />
      <div className="px-4 py-4 space-y-4">
        {loading ? (
          <div className="space-y-3">
            {[0,1,2].map(i => <div key={i} className="card h-20 animate-pulse bg-gray-100" />)}
          </div>
        ) : (
          <>
            <div className="card">
              <h2 className="font-semibold text-gray-700 mb-3">Today</h2>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div><p className="text-xl font-bold">{fmt(summary?.revenue_today)}</p><p className="text-xs text-gray-400">Revenue</p></div>
                <div><p className="text-xl font-bold">{fmt(summary?.profit_today)}</p><p className="text-xs text-gray-400">Profit</p></div>
                <div><p className="text-xl font-bold">{summary?.units_today ?? 0}</p><p className="text-xs text-gray-400">Units</p></div>
              </div>
            </div>
            <div className="card">
              <h2 className="font-semibold text-gray-700 mb-3">This week</h2>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div><p className="text-xl font-bold">{fmt(summary?.revenue_week)}</p><p className="text-xs text-gray-400">Revenue</p></div>
                <div><p className="text-xl font-bold">{fmt(summary?.profit_week)}</p><p className="text-xs text-gray-400">Profit</p></div>
                <div><p className="text-xl font-bold">{summary?.units_week ?? 0}</p><p className="text-xs text-gray-400">Units</p></div>
              </div>
            </div>
            <div className="card">
              <h2 className="font-semibold text-gray-700 mb-3">This month</h2>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div><p className="text-xl font-bold">{fmt(summary?.revenue_month)}</p><p className="text-xs text-gray-400">Revenue</p></div>
                <div><p className="text-xl font-bold">{fmt(summary?.profit_month)}</p><p className="text-xs text-gray-400">Profit</p></div>
                <div><p className="text-xl font-bold">{summary?.units_month ?? 0}</p><p className="text-xs text-gray-400">Units</p></div>
              </div>
            </div>
          </>
        )}
        <button onClick={() => navigate('/history')} className="btn-secondary">View full sales history</button>
      </div>
    </>
  );
}
