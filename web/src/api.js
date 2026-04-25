// Thin API wrapper. All calls go through `/api/*` which Vite proxies in dev.

async function request(method, path, body, extraHeaders = {}) {
  const res = await fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json', ...extraHeaders },
    body: body ? JSON.stringify(body) : undefined
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${res.status} ${res.statusText}: ${text}`);
  }
  return res.json();
}

export const api = {
  health: () => request('GET', '/api/health'),
  rules: () => request('GET', '/api/meta/rules'),
  roles: () => request('GET', '/api/meta/roles'),

  listCases: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request('GET', `/api/cases${qs ? `?${qs}` : ''}`);
  },
  getCase: (id) => request('GET', `/api/cases/${id}`),
  createCase: (payload) => request('POST', '/api/cases', payload),
  setClassification: (id, payload) => request('PATCH', `/api/cases/${id}/classification`, payload),
  setFields: (id, payload) => request('PATCH', `/api/cases/${id}/fields`, payload),
  acknowledge: (id, payload) => request('POST', `/api/cases/${id}/acknowledge-exceptions`, payload),
  approve: (id, payload) => request('POST', `/api/cases/${id}/approve`, payload),
  reject: (id, payload) => request('POST', `/api/cases/${id}/reject`, payload),

  search: (q) => request('GET', `/api/search?q=${encodeURIComponent(q)}`),
  reports: () => request('GET', '/api/reports'),
  audit: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request('GET', `/api/audit${qs ? `?${qs}` : ''}`);
  }
};
