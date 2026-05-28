// Estado global mínimo de la SPA.
import { setToken } from './api.js';

export const store = {
  user: null,            // { id, role, label, username }
  instrumentId: null,    // instrumento asignado al estudiante (vía token)

  setSession(accessToken, user, instrumentId) {
    setToken(accessToken);
    this.user = user;
    if (instrumentId) this.instrumentId = instrumentId;
    try { sessionStorage.setItem('sed_user', JSON.stringify(user)); } catch {}
  },
  clear() {
    setToken(null);
    this.user = null;
    this.instrumentId = null;
    try { sessionStorage.removeItem('sed_user'); } catch {}
  },
  isAdmin() { return this.user?.role === 'ROLE_PILOT_ADMIN'; },
  isStudent() { return this.user?.role === 'ROLE_STUDENT'; },
};
