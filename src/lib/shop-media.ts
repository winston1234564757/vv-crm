/**
 * Raw diagnostic exports can contain IMEI, serials and other service-only fields.
 * Only structured public diagnostic results belong on the storefront.
 */
export function isDiagnosticExport(source: unknown): boolean {
  if (typeof source !== "string") return false;
  let url = source;
  for (let pass = 0; pass < 3; pass++) {
    if (/mobimarket-diag-|diag-cert-/i.test(url)) return true;
    if (!url.includes("%")) break;
    try { url = decodeURIComponent(url); }
    catch { return true; }
  }
  return false;
}
