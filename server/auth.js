const jwt = require('jsonwebtoken');
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const supabaseAdmin = createClient(supabaseUrl, process.env.SUPABASE_SERVICE_ROLE_KEY);

function initialAdmins() {
  return new Set((process.env.INITIAL_ADMINS || '').split(',').map((value) => value.trim().toLowerCase()).filter(Boolean));
}

function isInitialAdmin(samAccountName) {
  return initialAdmins().has(String(samAccountName || '').toLowerCase());
}

async function syncUser(adUser) {
  const forcedSuperAdmin = isInitialAdmin(adUser.samAccountName);
  const { data: existing, error: lookupError } = await supabaseAdmin.from('app_users').select('*').eq('sam_account_name', adUser.samAccountName).maybeSingle();
  if (lookupError) throw lookupError;
  const payload = {
    sam_account_name: adUser.samAccountName,
    upn: adUser.upn,
    display_name: adUser.displayName,
    mail: adUser.mail,
    department: adUser.department,
    title: adUser.title,
    last_login_at: new Date().toISOString()
  };
  if (forcedSuperAdmin || !existing) payload.role = forcedSuperAdmin ? 'super_admin' : 'user';
  const { data, error } = await supabaseAdmin.from('app_users').upsert(payload, { onConflict: 'sam_account_name' }).select('*').single();
  if (error) throw error;
  return data;
}

function createSession(user) {
  return jwt.sign({ sub: user.id, upn: user.upn, role: user.role }, process.env.SESSION_SECRET, { expiresIn: '8h' });
}

function verifySession(token) {
  return jwt.verify(token, process.env.SESSION_SECRET);
}

module.exports = { supabaseAdmin, syncUser, createSession, verifySession, isInitialAdmin };
