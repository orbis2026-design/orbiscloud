export type OrbisIdentity = {
  uuid: string;
  ign: string;
  discordId: string;
};

const KEY = "orbis_store_identity";

export function getIdentity(): OrbisIdentity | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(KEY);
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as OrbisIdentity;
    if (!v?.uuid || !v?.ign) return null;
    return v;
  } catch {
    return null;
  }
}

export function setIdentity(id: OrbisIdentity) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEY, JSON.stringify(id));
}

export function clearIdentity() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(KEY);
}
