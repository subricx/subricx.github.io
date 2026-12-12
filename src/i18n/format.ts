/** Interpolate {name} params; picks key_one when count === 1 and that key exists. */
export function format(table: Record<string, string>, key: string, params?: Record<string, string | number>): string {
  let s = table[key];
  if (params && params.count === 1 && table[`${key}_one`]) s = table[`${key}_one`];
  if (s === undefined) return key;
  return s.replace(/\{(\w+)\}/g, (_, k) => (params && params[k] !== undefined ? String(params[k]) : `{${k}}`));
}
