const { createClient } = require('@supabase/supabase-js');

function sb() {
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
}

async function getOwnerPhone(businessId) {
  const supabase = sb();
  const { data } = await supabase
    .from('businesses')
    .select('phone, owner_id')
    .eq('id', businessId)
    .single();
  return data?.phone || null;
}

async function sendLowStockAlert(businessId, productName, qty) {
  if (!process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN) return;

  const phone = await getOwnerPhone(businessId);
  if (!phone) return;

  const message = `StallTrack: ${productName} is running low — only ${qty} left. Time to reorder!`;

  // Twilio WhatsApp send
  const url = `https://api.twilio.com/2010-04-01/Accounts/${process.env.TWILIO_ACCOUNT_SID}/Messages.json`;
  const body = new URLSearchParams({
    From: process.env.TWILIO_WHATSAPP_FROM,
    To: `whatsapp:${phone}`,
    Body: message
  });

  const creds = Buffer.from(`${process.env.TWILIO_ACCOUNT_SID}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64');
  await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Basic ${creds}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString()
  });
}

module.exports = { sendLowStockAlert };
