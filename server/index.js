require('dotenv').config({ path: '.env' });

const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const { authenticateWithAd } = require('./ldap');
const { supabaseAdmin, syncUser, createSession, isInitialAdmin } = require('./auth');
const { requireAuth } = require('./middleware/auth');
const { requireAdmin, requireSuperAdmin } = require('./middleware/admin');

const app = express();
const port = Number(process.env.PORT || 3000);
app.use(cors({ origin: process.env.CORS_ORIGIN || 'http://localhost:5173', credentials: true }));
app.use(express.json({ limit: '12mb' }));
app.use(cookieParser());

const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: process.env.COOKIE_SECURE === 'true', maxAge: 8 * 60 * 60 * 1000 };

app.post('/api/auth/login', async (req, res) => {
  try {
    const adUser = await authenticateWithAd(req.body?.login, req.body?.password);
    const user = await syncUser(adUser);
    res.cookie('ucg_session', createSession(user), cookieOptions);
    res.json({ user });
  } catch (error) {
    const status = ['LOGIN_REQUIRED', 'PASSWORD_REQUIRED', 'AD_AUTH_FAILED', 'AD_USER_NOT_FOUND', 'AD_ACCOUNT_DISABLED'].includes(error.message) ? 401 : 500;
    res.status(status).json({ error: error.message || 'AUTH_FAILED' });
  }
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie('ucg_session', cookieOptions);
  res.status(204).end();
});

app.get('/api/auth/me', requireAuth, (req, res) => res.json({ user: req.user }));

app.get('/api/admin/users', requireAuth, requireAdmin, async (req, res) => {
  const { data, error } = await supabaseAdmin.from('app_users').select('*').order('display_name');
  if (error) return res.status(500).json({ error: 'USERS_LOAD_FAILED' });
  res.json({ users: data });
});

app.patch('/api/admin/users/:id/role', requireAuth, requireAdmin, async (req, res) => {
  if (!['user', 'admin'].includes(req.body?.role)) return res.status(400).json({ error: 'INVALID_ROLE' });
  if (req.user.id === req.params.id) return res.status(400).json({ error: 'CANNOT_CHANGE_OWN_ROLE' });
  const { data: target, error: targetError } = await supabaseAdmin.from('app_users').select('id, sam_account_name, role').eq('id', req.params.id).maybeSingle();
  if (targetError || !target) return res.status(404).json({ error: 'USER_NOT_FOUND' });
  if (isInitialAdmin(target.sam_account_name)) return res.status(403).json({ error: 'INITIAL_ADMIN_PROTECTED' });
  if (req.user.role === 'admin' && (target.role !== 'user' || req.body.role !== 'admin')) return res.status(403).json({ error: 'SUPER_ADMIN_REQUIRED' });
  const { data, error } = await supabaseAdmin.from('app_users').update({ role: req.body.role }).eq('id', req.params.id).select('*').single();
  if (error) return res.status(500).json({ error: 'ROLE_UPDATE_FAILED' });
  res.json({ user: data });
});

app.delete('/api/admin/users/:id', requireAuth, requireSuperAdmin, async (req, res) => {
  if (req.user.id === req.params.id) return res.status(400).json({ error: 'CANNOT_DELETE_SELF' });
  const { data: target, error: targetError } = await supabaseAdmin.from('app_users').select('sam_account_name').eq('id', req.params.id).maybeSingle();
  if (targetError || !target) return res.status(404).json({ error: 'USER_NOT_FOUND' });
  if (isInitialAdmin(target.sam_account_name)) return res.status(403).json({ error: 'INITIAL_ADMIN_PROTECTED' });
  const { error } = await supabaseAdmin.from('app_users').delete().eq('id', req.params.id);
  if (error) return res.status(500).json({ error: 'USER_DELETE_FAILED' });
  res.status(204).end();
});

const assetTables = new Set(['it_assets', 'equipment_assets']);
function getAssetTable(value) {
  if (!assetTables.has(value)) throw new Error('INVALID_ASSET_TABLE');
  return value;
}

function sendSupabaseError(res, context, error, status = 500) {
  console.error(`[${context}]`, error);
  return res.status(status).json({
    error: error?.message || 'Supabase operation failed',
    details: error?.details || null,
    hint: error?.hint || null,
    code: error?.code || null
  });
}

function normalizeAssetRows(rows, includeId) {
  return rows.map((row) => {
    const normalized = {
      serial: String(row?.serial ?? row?.serial_number ?? '').trim(),
      category: String(row?.category || '').trim(),
      model: String(row?.model || '').trim(),
      notes: String(row?.notes || '').trim(),
      comment: String(row?.comment || '').trim(),
      photo_url: row?.photo_url || null,
      price: Number(String(row?.price ?? '').replace(/\s+/g, '')) || 0,
      quantity: row?.quantity === '' || row?.quantity === null || row?.quantity === undefined ? 1 : Number(row.quantity),
      location_id: Number(row?.location_id)
    };
    if (!normalized.location_id) throw new Error('INVALID_LOCATION_ID');
    if (!normalized.category) throw new Error('CATEGORY_REQUIRED');
    if (!Number.isFinite(normalized.price) || normalized.price < 0) throw new Error('INVALID_PRICE');
    if (!Number.isFinite(normalized.quantity) || normalized.quantity < 0) throw new Error('INVALID_QUANTITY');
    if (includeId) {
      const id = Number(row?.id);
      if (!Number.isFinite(id) || id <= 0) throw new Error('INVALID_ASSET_ID');
      normalized.id = id;
    }
    return normalized;
  });
}

function exposeAssetRows(rows = []) {
  return rows.map((row) => ({
    ...row,
    price: Number(String(row?.price ?? '').replace(/\s+/g, '')) || 0,
    comment: String(row?.comment || '')
  }));
}

app.get('/api/locations/:id/assets', requireAuth, async (req, res) => {
  const locationId = Number(req.params.id);
  if (!Number.isSafeInteger(locationId) || locationId <= 0) return res.status(400).json({ error: 'INVALID_LOCATION_ID' });
  try {
    const [itResult, equipmentResult] = await Promise.all([
      supabaseAdmin.from('it_assets').select('*').eq('location_id', locationId).order('id', { ascending: true }),
      supabaseAdmin.from('equipment_assets').select('*').eq('location_id', locationId).order('id', { ascending: true })
    ]);
    if (itResult.error) return sendSupabaseError(res, 'load IT assets', itResult.error);
    if (equipmentResult.error) return sendSupabaseError(res, 'load equipment assets', equipmentResult.error);
    return res.json({ itAssets: exposeAssetRows(itResult.data), equipmentAssets: exposeAssetRows(equipmentResult.data) });
  } catch (error) {
    return sendSupabaseError(res, 'load location assets', error);
  }
});

app.post('/api/admin/locations', requireAuth, requireAdmin, async (req, res) => {
  const name = String(req.body?.name || '').trim();
  const address = String(req.body?.address || '').trim();
  if (!name) return res.status(400).json({ error: 'LOCATION_NAME_REQUIRED' });
  const { data, error } = await supabaseAdmin.from('locations').insert({ name, address }).select().single();
  if (error) return sendSupabaseError(res, 'create location', error);
  res.status(201).json({ location: data });
});

app.delete('/api/admin/locations/:id', requireAuth, requireAdmin, async (req, res) => {
  const locationId = Number(req.params.id);
  if (!Number.isFinite(locationId)) return res.status(400).json({ error: 'INVALID_LOCATION_ID' });
  for (const table of assetTables) {
    const { error } = await supabaseAdmin.from(table).delete().eq('location_id', locationId);
    if (error) return sendSupabaseError(res, `delete ${table} for location`, error);
  }
  const { error } = await supabaseAdmin.from('locations').delete().eq('id', locationId);
  if (error) return sendSupabaseError(res, 'delete location', error);
  res.status(204).end();
});

app.delete('/api/admin/assets/:table/:id', requireAuth, requireAdmin, async (req, res) => {
  let table;
  try { table = getAssetTable(req.params.table); } catch (error) { return res.status(400).json({ error: error.message }); }
  const { error } = await supabaseAdmin.from(table).delete().eq('id', req.params.id);
  if (error) return sendSupabaseError(res, `delete ${table} asset`, error);
  res.status(204).end();
});

app.post('/api/admin/assets/batch', requireAuth, requireAdmin, async (req, res) => {
  let table;
  try { table = getAssetTable(req.body?.table); } catch (error) { return res.status(400).json({ error: error.message }); }
  const rawNewRows = Array.isArray(req.body?.newRows) ? req.body.newRows : [];
  const rawExistingRows = Array.isArray(req.body?.existingRows) ? req.body.existingRows : [];
  let newRows;
  let existingRows;
  try {
    newRows = normalizeAssetRows(rawNewRows, false);
    existingRows = normalizeAssetRows(rawExistingRows, true);
  } catch (error) {
    return sendSupabaseError(res, 'normalize asset payload', error, 400);
  }
  const locationIds = [...new Set([...newRows, ...existingRows].map((row) => row.location_id))];
  if (locationIds.length !== 1) return res.status(400).json({ error: 'SINGLE_LOCATION_REQUIRED' });
  const locationId = locationIds[0];
  try {
    if (newRows.length) {
      const { error } = await supabaseAdmin.from(table).insert(newRows);
      if (error) return sendSupabaseError(res, `insert ${table}`, error);
    }
    if (existingRows.length) {
      const { error } = await supabaseAdmin.from(table).upsert(existingRows, { onConflict: 'id' });
      if (error) return sendSupabaseError(res, `update ${table}`, error);
    }
    const { data, error } = await supabaseAdmin.from(table).select('*').eq('location_id', locationId).order('id', { ascending: true });
    if (error) return sendSupabaseError(res, `load saved ${table}`, error);
    return res.json({ rows: exposeAssetRows(data) });
  } catch (error) {
    return sendSupabaseError(res, `save ${table}`, error);
  }
});

app.post('/api/admin/assets/photo', requireAuth, requireAdmin, async (req, res) => {
  let table = null;
  if (req.body?.table) {
    try { table = getAssetTable(req.body.table); } catch (error) { return res.status(400).json({ error: error.message }); }
  }
  const fileName = String(req.body?.fileName || '').replace(/[^a-zA-Z0-9._-]/g, '_');
  const fileData = String(req.body?.fileData || '');
  if (!fileName || !fileData) return res.status(400).json({ error: 'PHOTO_DATA_REQUIRED' });
  const base64 = fileData.replace(/^data:[^;]+;base64,/, '');
  const { error: uploadError } = await supabaseAdmin.storage.from('equipment-photos').upload(fileName, Buffer.from(base64, 'base64'), { contentType: req.body?.contentType || 'application/octet-stream', upsert: true });
  if (uploadError) return sendSupabaseError(res, 'upload photo', uploadError);
  const { data: publicData } = supabaseAdmin.storage.from('equipment-photos').getPublicUrl(fileName);
  if (table && req.body?.id) {
    const { error } = await supabaseAdmin.from(table).update({ photo_url: publicData.publicUrl }).eq('id', req.body.id);
    if (error) return sendSupabaseError(res, `update ${table} photo`, error);
  }
  res.json({ publicUrl: publicData.publicUrl, fileName });
});

app.delete('/api/admin/assets/photo', requireAuth, requireAdmin, async (req, res) => {
  let table = null;
  if (req.body?.table) {
    try { table = getAssetTable(req.body.table); } catch (error) { return res.status(400).json({ error: error.message }); }
  }
  const fileName = String(req.body?.fileName || '');
  if (!fileName) return res.status(400).json({ error: 'PHOTO_NAME_REQUIRED' });
  const { error: removeError } = await supabaseAdmin.storage.from('equipment-photos').remove([fileName]);
  if (removeError) return sendSupabaseError(res, 'remove photo', removeError);
  if (table && req.body?.id) {
    const { error } = await supabaseAdmin.from(table).update({ photo_url: null }).eq('id', req.body.id);
    if (error) return sendSupabaseError(res, `clear ${table} photo`, error);
  }
  res.status(204).end();
});

const distPath = path.join(__dirname, '..', 'dist');
const staticMiddleware = express.static(distPath);
app.use((req, res, next) => {
  if (req.path === '/api' || req.path.startsWith('/api/')) return next();
  return staticMiddleware(req, res, next);
});
app.get(/^\/(?!api(?:\/|$)).*/, (req, res) => {
  res.sendFile(path.join(distPath, 'index.html'));
});

app.listen(port, () => console.log(`Auth server listening on port ${port}`));
