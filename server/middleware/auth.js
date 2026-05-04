const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

module.exports = async function auth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, error: 'Missing token' });
  }
  const token = authHeader.slice(7);
  const { data: { user }, error } = await supabase.auth.getUser(token);
  if (error || !user) {
    return res.status(401).json({ success: false, error: 'Invalid token' });
  }

  // Fetch the business_id for this user — limit(1) avoids errors when duplicates exist
  const { data: biz } = await supabase
    .from('businesses')
    .select('id')
    .eq('owner_id', user.id)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!biz) {
    // Auto-create a business for first-time users
    const { data: newBiz, error: createError } = await supabase
      .from('businesses')
      .insert({ owner_id: user.id, name: 'My Business', currency: 'GBP' })
      .select('id')
      .single();
    if (createError) return res.status(500).json({ success: false, error: 'Failed to initialise business' });
    req.user = user;
    req.businessId = newBiz.id;
  } else {
    req.user = user;
    req.businessId = biz.id;
  }

  next();
};
