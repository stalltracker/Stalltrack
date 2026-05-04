const express = require('express');
const { createClient } = require('@supabase/supabase-js');

const router = express.Router();

function sb() {
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
}

async function matchProduct(supabase, businessId, name) {
  const { data: products } = await supabase
    .from('products')
    .select('id, name, sale_price, cost_price, stock_qty')
    .eq('business_id', businessId)
    .eq('active', true);

  if (!products?.length) return null;

  const lower = name.toLowerCase();

  // 1. Exact match
  let match = products.find(p => p.name.toLowerCase() === lower);
  if (match) return match;

  // 2. One contains the other
  match = products.find(p => p.name.toLowerCase().includes(lower) || lower.includes(p.name.toLowerCase()));
  if (match) return match;

  // 3. Word overlap
  const words = lower.split(/\s+/).filter(w => w.length > 2);
  match = products.find(p => {
    const pWords = p.name.toLowerCase().split(/\s+/).filter(w => w.length > 2);
    return words.filter(w => pWords.includes(w)).length >= 2;
  });
  return match || null;
}

// POST /api/webhooks/sumup
router.post('/sumup', express.json(), async (req, res) => {
  const payload = req.body;
  const transactionId = payload?.id || payload?.transaction_id;
  const amount = payload?.amount;
  const itemName = payload?.product_name || payload?.description || 'Unknown';

  if (!transactionId) return res.status(400).json({ success: false, error: 'Missing transaction id' });

  const supabase = sb();

  // Identify business by SumUp merchant — for now look for a match on external_ref
  // In production you'd map merchant code to business_id
  const { data: existingSale } = await supabase
    .from('sales')
    .select('id')
    .eq('external_ref', transactionId)
    .maybeSingle();

  if (existingSale) return res.json({ success: true, duplicate: true });

  // Match product (best-effort — log if no match)
  // Without merchant→business mapping we can't fully automate; return 200 to ack
  res.json({ success: true, message: 'Webhook received. Configure merchant mapping to enable auto-capture.' });
});

// POST /api/webhooks/square
router.post('/square', express.json(), async (req, res) => {
  const payload = req.body;
  const paymentId = payload?.data?.object?.payment?.id;

  if (!paymentId) return res.status(400).json({ success: false, error: 'Missing payment id' });

  res.json({ success: true, message: 'Webhook received. Configure merchant mapping to enable auto-capture.' });
});

module.exports = router;
