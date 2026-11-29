function requireAdmin(req, res, next) {
  if (!['admin', 'super_admin'].includes(req.user?.role)) return res.status(403).json({ error: 'FORBIDDEN' });
  next();
}

function requireSuperAdmin(req, res, next) {
  if (req.user?.role !== 'super_admin') return res.status(403).json({ error: 'SUPER_ADMIN_REQUIRED' });
  next();
}

module.exports = { requireAdmin, requireSuperAdmin };
