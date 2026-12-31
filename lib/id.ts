/** Make a short, unique, URL-safe id. Works in browsers and in Node tests. */
export function makeId(prefix = 'id'): string {
  const uuid =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}_${uuid.replace(/-/g, '').slice(0, 12)}`;
}
