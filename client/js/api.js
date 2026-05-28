// Cliente API con gestión de JWT en memoria y refresh transparente (E5 §18.2).
const state = { accessToken: null };

export function setToken(t) { state.accessToken = t; }
export function getToken() { return state.accessToken; }

async function request(method, path, body, { retry = true } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (state.accessToken) headers['Authorization'] = `Bearer ${state.accessToken}`;
  const res = await fetch(path, {
    method, headers, credentials: 'same-origin',
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  // Renovación transparente del JWT mediante refresh token (cookie HttpOnly).
  if (res.status === 401 && retry && path !== '/api/auth/refresh' && path !== '/api/auth/me') {
    const ok = await tryRefresh();
    if (ok) return request(method, path, body, { retry: false });
  }

  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    const data = await res.json();
    if (!res.ok) throw Object.assign(new Error(data.message || 'Error'), { code: data.error, status: res.status });
    return data;
  }
  if (!res.ok) throw Object.assign(new Error('Error de red'), { status: res.status });
  return res;
}

async function tryRefresh() {
  try {
    const res = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin' });
    if (!res.ok) return false;
    const data = await res.json();
    state.accessToken = data.accessToken;
    return true;
  } catch { return false; }
}

export const api = {
  get: (p) => request('GET', p),
  post: (p, b) => request('POST', p, b),
  refresh: tryRefresh,
  // Descarga binaria (dataset) respetando el JWT.
  async download(path) {
    const headers = {};
    if (state.accessToken) headers['Authorization'] = `Bearer ${state.accessToken}`;
    let res = await fetch(path, { headers, credentials: 'same-origin' });
    if (res.status === 401 && await tryRefresh()) {
      headers['Authorization'] = `Bearer ${state.accessToken}`;
      res = await fetch(path, { headers, credentials: 'same-origin' });
    }
    if (!res.ok) {
      let msg = 'No autorizado';
      try { msg = (await res.json()).message; } catch {}
      throw new Error(msg);
    }
    const blob = await res.blob();
    const sha = res.headers.get('X-Dataset-SHA256');
    return { blob, sha, filename: (res.headers.get('Content-Disposition') || '').match(/filename="(.+?)"/)?.[1] || 'dataset.csv' };
  },
};
