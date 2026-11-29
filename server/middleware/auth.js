const { supabaseAdmin, verifySession } = require('../auth');

async function requireAuth(req, res, next) {
  try {
    const token = req.cookies?.ucg_session;
    if (!token) return res.status(401).json({ error: 'UNAUTHORIZED' });
    const claims = verifySession(token);
    const { data: user, error } = await supabaseAdmin.from('app_users').select('*').eq('id', claims.sub).maybeSingle();
    if (error || !user) return res.status(401).json({ error: 'UNAUTHORIZED' });
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'UNAUTHORIZED' });
  }
}

module.exports = { requireAuth };
