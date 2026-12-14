// Small fetch wrapper for the backend. The login token is kept in localStorage.
const KEY = 'wsa2l_token';
export const getToken = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const setToken = (t) => { try { t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY); } catch { /* ignore */ } };

export async function api(path, { method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const t = getToken();
  if (t) headers.Authorization = `Bearer ${t}`;
  let res;
  try {
    res = await fetch(`/api${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error('مفيش اتصال بالإنترنت، جرّب تاني');
  }
  let data = {};
  try { data = await res.json(); } catch { /* empty */ }
  if (!res.ok) {
    if (res.status === 401 && data.error !== 'BAD_LOGIN') setToken(null);
    const e = new Error(data.message || 'حصلت مشكلة، جرّب تاني');
    e.status = res.status; e.code = data.error;
    throw e;
  }
  return data;
}
