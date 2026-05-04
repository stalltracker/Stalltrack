const express = require('express');
const { createClient } = require('@supabase/supabase-js');
const auth = require('../middleware/auth');

const router = express.Router();

function sb() {
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
}

router.use(auth);

// GET /api/stock
router.get('/', async (req, res) => {
  const { low } = req.query;
  const supabase = sb();
  let query = supabase
    .from('products')
    .select('id, name, stock_qty, low_stock_threshold, category, cost_price, sale_price')
    .eq('business_id', req.businessId)
    .eq('active', true)
    .order('stock_qty');

  if (low === 'true') {
    // Supabase doesn't support column comparison filters directly, fetch all and filter
    const { data, error } = await query;
    if (error) return res.status(500).json({ success: false, error: error.message });
    const filtered = (data || []).filter(p => p.stock_qty <= p.low_stock_threshold);
    return res.json({ success: true, data: filtered });
  }

  const { data, error } = await query;
  if (error) return res.status(500).json({ success: false, error: error.message });
  res.json({ success: true, data });
});

// POST /api/stock/adjust
router.post('/adjust', async (req, res) => {
  const { product_id, delta, reason, notes } = req.body;
  if (!product_id || delta == null || delta === 0) {
    return res.status(400).json({ success: false, error: 'product_id and non-zero delta required' });
  }

  const supabase = sb();
  const d = Number(delta);

  // Verify product belongs to this business
  const { data: product, error: pErr } = await supabase
    .from('products')
    .select('id, stock_qty')
    .eq('id', product_id)
    .eq('business_id', req.businessId)
    .single();

  if (pErr || !product) return res.status(404).json({ success: false, error: 'Product not found' });

  const fn = d > 0 ? 'increment_stock' : 'decrement_stock';
  const { error: stockErr } = await supabase.rpc(fn, {
    p_product_id: product_id,
    p_quantity: Math.abs(d)
  });
  if (stockErr) return res.status(500).json({ success: false, error: stockErr.message });

  const { data: adj, error: adjErr } = await supabase.from('stock_adjustments').insert({
    business_id: req.businessId,
    product_id,
    delta: d,
    reason: reason || 'correction',
    notes: notes || null
  }).select().single();

  if (adjErr) return res.status(500).json({ success: false, error: adjErr.message });
  res.status(201).json({ success: true, data: adj });
});

module.exports = router;
