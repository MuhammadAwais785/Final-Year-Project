export function createClientId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** The phone's own calendar day, so daily counts reset at the child's midnight. */
export const dayOf = (now) => {
  const d = new Date(now);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};
