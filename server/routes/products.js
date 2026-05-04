const express = require('express');
const multer = require('multer');
const { parse } = require('csv-parse/sync');
const { createClient } = require('@supabase/supabase-js');
const auth = require('../middleware/auth');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

// In-memory store for preview sessions (in production use Redis or DB)
const importSessions = new Map();

function supabaseAdmin() {
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
}

router.use(auth);

// GET /api/products
router.get('/', async (req, res) => {
  const sb = supabaseAdmin();
  const { data, error } = await sb
    .from('products')
    .select('*')
    .eq('business_id', req.businessId)
    .eq('active', true)
    .order('name');
  if (error) return res.status(500).json({ success: false, error: error.message });
  res.json({ success: true, data });
});

// POST /api/products
router.post('/', async (req, res) => {
  const { name, cost_price, sale_price, barcode, category, low_stock_threshold } = req.body;
  if (!name || cost_price == null || sale_price == null) {
    return res.status(400).json({ success: false, error: 'name, cost_price and sale_price are required' });
  }
  if (Number(sale_price) < Number(cost_price)) {
    return res.status(400).json({ success: false, error: 'sale_price must be >= cost_price' });
  }
  const sb = supabaseAdmin();
  const { data, error } = await sb.from('products').insert({
    business_id: req.businessId,
    name: String(name).slice(0, 100),
    cost_price: Number(cost_price),
    sale_price: Number(sale_price),
    barcode: barcode || null,
    category: category || null,
    low_stock_threshold: Number(low_stock_threshold) || 5
  }).select().single();
  if (error) return res.status(500).json({ success: false, error: error.message });
  res.status(201).json({ success: true, data });
});

// PUT /api/products/:id
router.put('/:id', async (req, res) => {
  const { name, cost_price, sale_price, barcode, category, low_stock_threshold } = req.body;
  if (sale_price != null && cost_price != null && Number(sale_price) < Number(cost_price)) {
    return res.status(400).json({ success: false, error: 'sale_price must be >= cost_price' });
  }
  const sb = supabaseAdmin();
  const update = {};
  if (name != null) update.name = String(name).slice(0, 100);
  if (cost_price != null) update.cost_price = Number(cost_price);
  if (sale_price != null) update.sale_price = Number(sale_price);
  if (barcode !== undefined) update.barcode = barcode || null;
  if (category !== undefined) update.category = category || null;
  if (low_stock_threshold != null) update.low_stock_threshold = Number(low_stock_threshold);

  const { data, error } = await sb.from('products')
    .update(update)
    .eq('id', req.params.id)
    .eq('business_id', req.businessId)
    .select().single();
  if (error) return res.status(500).json({ success: false, error: error.message });
  if (!data) return res.status(404).json({ success: false, error: 'Not found' });
  res.json({ success: true, data });
});

// DELETE /api/products/:id  (soft delete)
router.delete('/:id', async (req, res) => {
  const sb = supabaseAdmin();
  const { error } = await sb.from('products')
    .update({ active: false })
    .eq('id', req.params.id)
    .eq('business_id', req.businessId);
  if (error) return res.status(500).json({ success: false, error: error.message });
  res.json({ success: true });
});

// GET /api/products/import/template
router.get('/import/template', (_req, res) => {
  const csv = 'product_name,cost_price,sale_price,barcode,category,low_stock_threshold\nStella Artois 4pk,3.70,5.50,5010103001616,Alcohol,6\nRed Bull 250ml,0.80,1.80,90162982,Drinks,10\nCrisps Multipack,0.65,1.20,,Snacks,12\n';
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="stalltrack_template.csv"');
  res.send(csv);
});

// POST /api/products/import/preview
router.post('/import/preview', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, error: 'No file uploaded' });

  let records;
  try {
    records = parse(req.file.buffer.toString('utf8'), {
      columns: true,
      skip_empty_lines: true,
      trim: true
    });
  } catch {
    return res.status(400).json({ success: false, error: 'We couldn\'t read any products from this file. Please download the template and check your column headings match exactly.' });
  }

  if (records.length === 0) {
    return res.status(400).json({ success: false, error: 'The file appears to be empty. Please check it contains product data.' });
  }

  // Fetch existing barcodes for duplicate detection
  const sb = supabaseAdmin();
  const { data: existing } = await sb.from('products')
    .select('barcode')
    .eq('business_id', req.businessId)
    .not('barcode', 'is', null);
  const existingBarcodes = new Set((existing || []).map(p => p.barcode));

  const valid = [];
  const invalid = [];
  let duplicateCount = 0;

  records.forEach((row, idx) => {
    const errors = [];
    const name = (row.product_name || '').trim();
    const costRaw = row.cost_price;
    const saleRaw = row.sale_price;
    const barcode = (row.barcode || '').trim() || null;
    const category = (row.category || '').trim() || null;
    const threshold = parseInt(row.low_stock_threshold) || 5;

    if (!name) errors.push('product_name is required');
    else if (name.length > 100) errors.push('product_name max 100 characters');

    const cost = parseFloat(costRaw);
    const sale = parseFloat(saleRaw);
    if (isNaN(cost)) errors.push('cost_price must be a number');
    if (isNaN(sale)) errors.push('sale_price must be a number');
    if (!isNaN(cost) && !isNaN(sale) && sale < cost) errors.push('sale_price must be >= cost_price');

    if (barcode && existingBarcodes.has(barcode)) {
      duplicateCount++;
      return; // skip silently
    }

    if (errors.length > 0) {
      invalid.push({ row: idx + 2, data: row, errors });
    } else {
      valid.push({ name, cost_price: cost, sale_price: sale, barcode, category, low_stock_threshold: threshold });
    }
  });

  const importId = crypto.randomUUID ? crypto.randomUUID() : Date.now().toString();
  importSessions.set(importId, { businessId: req.businessId, valid });

  res.json({
    success: true,
    data: {
      import_id: importId,
      valid,
      invalid,
      total_rows: records.length,
      valid_count: valid.length,
      invalid_count: invalid.length,
      duplicate_count: duplicateCount
    }
  });
});

// POST /api/products/import/confirm
router.post('/import/confirm', async (req, res) => {
  const { import_id, products } = req.body;

  let valid;
  if (products && Array.isArray(products)) {
    valid = products;
  } else if (import_id) {
    const session = importSessions.get(import_id);
    if (!session || session.businessId !== req.businessId) {
      return res.status(400).json({ success: false, error: 'Import session expired — please re-upload your CSV file' });
    }
    valid = session.valid;
    importSessions.delete(import_id);
  } else {
    return res.status(400).json({ success: false, error: 'import_id or products required' });
  }

  if (!valid || valid.length === 0) return res.status(400).json({ success: false, error: 'Nothing to import' });

  const sb = supabaseAdmin();
  const rows = valid.map(p => ({
    business_id: req.businessId,
    name: p.name,
    cost_price: p.cost_price,
    sale_price: p.sale_price,
    barcode: p.barcode || null,
    category: p.category || null,
    low_stock_threshold: p.low_stock_threshold || 5
  }));

  const { error } = await sb.from('products').insert(rows);
  if (error) return res.status(500).json({ success: false, error: error.message });
  res.json({ success: true, data: { imported: rows.length, skipped: 0 } });
});

module.exports = router;
