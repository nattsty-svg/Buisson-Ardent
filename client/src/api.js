const BASE = '/api';

function getToken() {
  return localStorage.getItem('token');
}

async function request(path, options = {}) {
  const token = getToken();
  const res = await fetch(BASE + path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Erreur serveur');
  return data;
}

export const api = {
  login: (email, password) => request('/login', { method: 'POST', body: { email, password } }),
  me: () => request('/me'),
  changePassword: (current, newPassword) => request('/me/password', { method: 'PUT', body: { current, newPassword } }),

  members: {
    list: () => request('/members'),
    create: (data) => request('/members', { method: 'POST', body: data }),
    update: (id, data) => request(`/members/${id}`, { method: 'PUT', body: data }),
    resetPassword: (id, password) => request(`/members/${id}/reset-password`, { method: 'PUT', body: { password } }),
    deactivate: (id) => request(`/members/${id}`, { method: 'DELETE' }),
  },

  meetings: {
    list: () => request('/meetings'),
    create: (data) => request('/meetings', { method: 'POST', body: data }),
    update: (id, data) => request(`/meetings/${id}`, { method: 'PUT', body: data }),
    delete: (id) => request(`/meetings/${id}`, { method: 'DELETE' }),
  },

  quetes: {
    save: (data) => request('/quetes', { method: 'POST', body: data }),
    validate: (id, validated) => request(`/quetes/${id}/validate`, { method: 'PUT', body: { validated } }),
    summary: () => request('/quetes/summary'),
  },

  participations: {
    list: (params = {}) => {
      const q = new URLSearchParams(params).toString();
      return request(`/participations${q ? '?' + q : ''}`);
    },
    create: (data) => request('/participations', { method: 'POST', body: data }),
    update: (id, data) => request(`/participations/${id}`, { method: 'PUT', body: data }),
    validate: (id, validated) => request(`/participations/${id}/validate`, { method: 'PUT', body: { validated } }),
    delete: (id) => request(`/participations/${id}`, { method: 'DELETE' }),
    generate: (month) => request('/participations/generate', { method: 'POST', body: { month } }),
    memberStats: (id) => request(`/stats/member/${id}`),
  },

  stats: () => request('/stats'),
};
