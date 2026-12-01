/** The invite being accepted, kept while the person signs in. It lives only in this tab. */
const KEY = 'diary.invite';

export const pendingInvite = {
  get(): string | null { try { return sessionStorage.getItem(KEY); } catch { return null; } },
  set(token: string) { try { sessionStorage.setItem(KEY, token); } catch { /* storage blocked */ } },
  clear() { try { sessionStorage.removeItem(KEY); } catch { /* storage blocked */ } },
};
