const FILTER_ESCAPES = { '\\': '\\5c', '*': '\\2a', '(': '\\28', ')': '\\29', '\u0000': '\\00' };

function escapeFilter(value) {
  return String(value).replace(/[\\*()\u0000]/g, (character) => FILTER_ESCAPES[character]);
}

function normalizeLogin(login) {
  const value = String(login || '').trim();
  if (!value) throw new Error('LOGIN_REQUIRED');
  const atIndex = value.indexOf('@');
  const samAccountName = atIndex === -1 ? value : value.slice(0, atIndex);
  const upn = atIndex === -1 ? `${value}@${process.env.LDAP_DOMAIN}` : value;
  return { samAccountName, upn };
}

async function authenticateWithAd(login, password) {
  if (!password) throw new Error('PASSWORD_REQUIRED');
  const { Client } = await import('ldapts');
  const normalized = normalizeLogin(login);
  const client = new Client({ url: process.env.LDAP_URL, timeout: 10000, connectTimeout: 10000 });
  try {
    await client.bind(normalized.upn, password);
    const filter = `(&(objectCategory=person)(|(sAMAccountName=${escapeFilter(normalized.samAccountName)})(userPrincipalName=${escapeFilter(normalized.upn)})))`;
    const result = await client.search(process.env.LDAP_BASE_DN, {
      scope: 'sub',
      filter,
      attributes: ['sAMAccountName', 'userPrincipalName', 'displayName', 'mail', 'department', 'title', 'userAccountControl']
    });
    const entry = result.searchEntries[0];
    if (!entry) throw new Error('AD_USER_NOT_FOUND');
    if ((Number(entry.userAccountControl || 0) & 0x2) === 0x2) throw new Error('AD_ACCOUNT_DISABLED');
    return {
      samAccountName: String(entry.sAMAccountName || normalized.samAccountName),
      upn: String(entry.userPrincipalName || normalized.upn),
      displayName: entry.displayName || null,
      mail: entry.mail || null,
      department: entry.department || null,
      title: entry.title || null
    };
  } catch (error) {
    if (['AD_USER_NOT_FOUND', 'AD_ACCOUNT_DISABLED'].includes(error.message)) throw error;
    throw new Error('AD_AUTH_FAILED');
  } finally {
    await client.unbind().catch(() => {});
  }
}

module.exports = { authenticateWithAd };
