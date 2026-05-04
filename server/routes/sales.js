const express = require('express');
const { createClient } = require('@supabase/supabase-js');
const auth = require('../middleware/auth');

const router = express.Router();

function sb() {
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
}

router.use(auth);

// POST /api/sales
router.post('/', async (req, res) => {
  const { product_id, quantity, sale_price, cost_price, source = 'manual', external_ref } = req.body;

  if (!product_id || !quantity || sale_price == null || cost_price == null) {
    return res.status(400).json({ success: false, error: 'product_id, quantity, sale_price, cost_price required' });
  }
  if (quantity < 1) return res.status(400).json({ success: false, error: 'quantity must be >= 1' });

  const supabase = sb();

  // Idempotency check for webhook sales
  if (external_ref) {
    const { data: existing } = await supabase
      .from('sales')
      .select('id')
      .eq('external_ref', external_ref)
      .eq('business_id', req.businessId)
      .maybeSingle();
    if (existing) return res.json({ success: true, data: existing, duplicate: true });
  }

  // Verify product belongs to this business and has enough stock
  const { data: product, error: pErr } = await supabase
    .from('products')
    .select('id, stock_qty, low_stock_threshold, name')
    .eq('id', product_id)
    .eq('business_id', req.businessId)
    .single();

  if (pErr || !product) return res.status(404).json({ success: false, error: 'Product not found' });
  if (product.stock_qty < quantity) {
    return res.status(400).json({ success: false, error: `Only ${product.stock_qty} in stock` });
  }

  // Insert sale
  const { data: sale, error: sErr } = await supabase.from('sales').insert({
    business_id: req.businessId,
    product_id,
    quantity,
    sale_price: Number(sale_price),
    cost_price: Number(cost_price),
    source,
    external_ref: external_ref || null
  }).select().single();
  if (sErr) return res.status(500).json({ success: false, error: sErr.message });

  // Decrement stock atomically
  const { error: stockErr } = await supabase.rpc('decrement_stock', {
    p_product_id: product_id,
    p_quantity: quantity
  });
  if (stockErr) return res.status(500).json({ success: false, error: stockErr.message });

  // Insert stock adjustment record
  await supabase.from('stock_adjustments').insert({
    business_id: req.businessId,
    product_id,
    delta: -quantity,
    reason: 'sale'
  });

  // Check for low stock alert (fire-and-forget)
  const newQty = product.stock_qty - quantity;
  if (newQty <= product.low_stock_threshold) {
    require('../services/notificationService').sendLowStockAlert(req.businessId, product.name, newQty)
      .catch(err => console.error('Low stock alert failed:', err));
  }

  res.status(201).json({ success: true, data: sale });
});

// GET /api/sales
router.get('/', async (req, res) => {
  const { from, to } = req.query;
  const supabase = sb();
  let query = supabase
    .from('sales')
    .select('*, products(name)')
    .eq('business_id', req.businessId)
    .order('created_at', { ascending: false })
    .limit(200);

  if (from) query = query.gte('created_at', new Date(from).toISOString());
  if (to) {
    const toDate = new Date(to);
    toDate.setDate(toDate.getDate() + 1);
    query = query.lt('created_at', toDate.toISOString());
  }

  const { data, error } = await query;
  if (error) return res.status(500).json({ success: false, error: error.message });
  res.json({ success: true, data });
});

// GET /api/sales/summary
router.get('/summary', async (req, res) => {
  const supabase = sb();
  const now = new Date();

  const startOfDay = new Date(now); startOfDay.setHours(0,0,0,0);
  const startOfWeek = new Date(now); startOfWeek.setDate(now.getDate() - now.getDay()); startOfWeek.setHours(0,0,0,0);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  async function totals(from) {
    const { data } = await supabase
      .from('sales')
      .select('quantity, sale_price, cost_price, profit')
      .eq('business_id', req.businessId)
      .gte('created_at', from.toISOString());
    const rows = data || [];
    return {
      revenue: rows.reduce((s, r) => s + Number(r.sale_price) * r.quantity, 0),
      profit: rows.reduce((s, r) => s + Number(r.profit), 0),
      units: rows.reduce((s, r) => s + r.quantity, 0)
    };
  }

  const [day, week, month] = await Promise.all([
    totals(startOfDay),
    totals(startOfWeek),
    totals(startOfMonth)
  ]);

  res.json({
    success: true,
    data: {
      revenue_today: day.revenue,
      profit_today: day.profit,
      units_today: day.units,
      revenue_week: week.revenue,
      profit_week: week.profit,
      units_week: week.units,
      revenue_month: month.revenue,
      profit_month: month.profit,
      units_month: month.units
    }
  });
});

module.exports = router;
