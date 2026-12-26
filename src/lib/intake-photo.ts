export const photoCookie = "mm_intake";
export const photoEndpoint = "/api/shop/intake-photo";
export const intakePhotoLimit = 4;
export type IntakeKind = "repair" | "trade";
export function intakePath(url: string, kind: IntakeKind): string | null {
  const prefix = photoEndpoint + "?path=" + kind + "/";
  if (!url.startsWith(prefix)) return null;
  const suffix = url.slice(prefix.length);
  return /^[a-f0-9]{64}\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.webp$/.test(
    suffix,
  )
    ? kind + "/" + suffix
    : null;
}
