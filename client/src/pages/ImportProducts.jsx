import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../lib/offline.js';
import PageHeader from '../components/PageHeader.jsx';

export default function ImportProducts() {
  const navigate = useNavigate();
  const fileRef = useRef(null);
  const [state, setState] = useState('upload'); // 'upload' | 'preview' | 'done'
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [importId, setImportId] = useState(null);
  const [result, setResult] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  async function uploadFile(file) {
    setError('');
    if (!file) return;
    if (!file.name.endsWith('.csv')) {
      setError('Please upload a CSV file. If your spreadsheet is in Excel, save it as CSV first.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('This file is too large. Please split it into smaller files and import in batches.');
      return;
    }

    setLoading(true);
    const formData = new FormData();
    formData.append('file', file);

    const session = (await import('../lib/supabase.js')).supabase.auth.getSession
      ? (await (await import('../lib/supabase.js')).supabase.auth.getSession())?.data?.session
      : null;
    const token = session?.access_token;

    try {
      const res = await fetch(`${import.meta.env.VITE_API_BASE_URL || ''}/api/products/import/preview`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData
      });
      const json = await res.json();
      if (!res.ok) { setError(json.error || 'Upload failed'); setLoading(false); return; }
      setPreview(json.data);
      setImportId(json.data.import_id);
      setState('preview');
    } catch {
      setError('Upload failed. Please check your connection and try again.');
    }
    setLoading(false);
  }

  async function confirmImport() {
    setLoading(true);
    const res = await apiFetch('/api/products/import/confirm', {
      method: 'POST',
      body: JSON.stringify({ import_id: importId, products: preview.valid })
    });
    const json = await res.json();
    setLoading(false);
    if (!res.ok) { setError(json.error || 'Import failed'); return; }
    setResult(json.data);
    setState('done');
  }

  function downloadTemplate() {
    const csv = 'product_name,cost_price,sale_price,barcode,category,low_stock_threshold\nStella Artois 4pk,3.70,5.50,5010103001616,Alcohol,6\nRed Bull 250ml,0.80,1.80,90162982,Drinks,10\nCrisps Multipack,0.65,1.20,,Snacks,12\n';
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'stalltrack_template.csv'; a.click();
    URL.revokeObjectURL(url);
  }

  if (state === 'done') return (
    <>
      <PageHeader title="Import complete" backTo="/products" />
      <div className="px-4 py-8 text-center space-y-4">
        <div className="text-5xl">✅</div>
        <p className="text-xl font-bold text-gray-900">{result?.imported} products imported</p>
        {result?.skipped > 0 && <p className="text-sm text-gray-500">{result.skipped} rows were skipped due to errors</p>}
        <button onClick={() => navigate('/products')} className="btn-primary">View your catalogue</button>
      </div>
    </>
  );

  if (state === 'preview') return (
    <>
      <PageHeader title="Review import" backTo={null} />
      <div className="px-4 py-4 space-y-4">
        <div className="card">
          <p className="text-lg font-bold text-gray-900">
            {preview.valid_count} products ready to import
          </p>
          {preview.invalid_count > 0 && (
            <p className="text-sm text-amber-700 mt-1">
              {preview.invalid_count} rows have errors and will be skipped
            </p>
          )}
          {preview.duplicate_count > 0 && (
            <p className="text-sm text-gray-500 mt-1">
              {preview.duplicate_count} duplicate barcodes will be skipped
            </p>
          )}
        </div>

        {/* Preview table */}
        <div className="card overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="text-left px-3 py-2 font-medium text-gray-600">Name</th>
                <th className="text-right px-3 py-2 font-medium text-gray-600">Cost</th>
                <th className="text-right px-3 py-2 font-medium text-gray-600">Sale</th>
              </tr>
            </thead>
            <tbody>
              {preview.valid.slice(0, 20).map((p, i) => (
                <tr key={i} className="border-b border-gray-50">
                  <td className="px-3 py-2 truncate max-w-[150px]">{p.name}</td>
                  <td className="px-3 py-2 text-right">£{Number(p.cost_price).toFixed(2)}</td>
                  <td className="px-3 py-2 text-right">£{Number(p.sale_price).toFixed(2)}</td>
                </tr>
              ))}
              {preview.valid.length > 20 && (
                <tr><td colSpan={3} className="px-3 py-2 text-gray-400 text-xs">…and {preview.valid.length - 20} more</td></tr>
              )}
            </tbody>
          </table>
        </div>

        {preview.invalid.length > 0 && (
          <div>
            <button
              className="text-sm text-red-600 font-medium"
              onClick={() => setShowErrors(v => !v)}
            >
              {showErrors ? 'Hide' : 'Show'} {preview.invalid.length} errors
            </button>
            {showErrors && (
              <ul className="mt-2 space-y-1">
                {preview.invalid.map((row, i) => (
                  <li key={i} className="text-xs text-red-700 bg-red-50 rounded-lg px-3 py-2">
                    Row {row.row}: {row.errors.join(', ')}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {error && <p className="text-red-600 text-sm">{error}</p>}

        <button onClick={confirmImport} className="btn-primary" disabled={loading || preview.valid_count === 0}>
          {loading ? 'Importing…' : `Import ${preview.valid_count} products`}
        </button>
        <button onClick={() => setState('upload')} className="btn-secondary">Cancel — go back</button>
      </div>
    </>
  );

  return (
    <>
      <PageHeader title="Import from CSV" backTo="/products" />
      <div className="px-4 py-4 space-y-4">
        <div className="text-center">
          <button onClick={downloadTemplate} className="text-brand text-sm font-semibold underline">
            Download template CSV
          </button>
        </div>

        <div
          className={`border-2 border-dashed rounded-2xl p-8 text-center transition-colors
            ${dragOver ? 'border-brand bg-blue-50' : 'border-gray-300 bg-gray-50'}`}
          onDragOver={e => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={e => { e.preventDefault(); setDragOver(false); uploadFile(e.dataTransfer.files[0]); }}
        >
          <div className="text-4xl mb-3">📂</div>
          <p className="font-semibold text-gray-700">Drag your CSV file here</p>
          <p className="text-sm text-gray-400 mt-1">Already have a spreadsheet? Save it as CSV and upload it here.</p>
          <button
            onClick={() => fileRef.current?.click()}
            className="mt-4 px-6 py-2 bg-brand text-white rounded-xl font-medium text-sm"
            disabled={loading}
          >
            {loading ? 'Uploading…' : 'Browse files'}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv"
            className="hidden"
            onChange={e => uploadFile(e.target.files[0])}
          />
        </div>

        <p className="text-xs text-gray-400 text-center">Accepted: .csv files only · Max 5 MB</p>

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3">
            <p className="text-red-700 text-sm">{error}</p>
          </div>
        )}
      </div>
    </>
  );
}
