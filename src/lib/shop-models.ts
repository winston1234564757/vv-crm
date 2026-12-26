/** A slash-separated legacy SKU may omit a repeated family ("iPhone 13 / 13 Pro"). */
export function compatibilityModels(raw?: string | null): string[] {
  const models = new Set<string>();
  let family = "";
  for (const segment of (raw ?? "").split(/[/,|;\n]+/)) {
    const value = segment.trim().replace(/\s+/g, " ");
    if (!value) continue;
    const name = /^\d/.test(value) && family ? family + value : value;
    family = name.match(/^(.+?\s)(?=\d)/)?.[1] ?? "";
    models.add(name);
  }
  return [...models];
}

function identity(raw: string): string {
  return raw.toLowerCase().normalize("NFKC")
    .replace(/\+/g, " plus ")
    .replace(/[-_()]/g, " ")
    .replace(/\s+/g, " ").trim()
    .replace(/^(\w+)\s+\1\s+/, "$1 ")
    .replace(/^xiaomi (redmi|poco)\b/, "$1")
    .replace(/^apple (iphone|ipad)\b/, "$1")
    .replace(/^samsung galaxy /, "samsung ")
    .replace(/^galaxy /, "samsung ")
    .replace(/\b(pro|max|plus|ultra|lite|mini)\s*(?=max\b)/, "$1 ")
    .replace(/(\d)(pro|max|plus|ultra|lite|mini)\b/g, "$1 $2");
}

/** Exact version is required even when the screens share a diagonal. */
export function matchesListedModel(target: string, listed: string | null | undefined): boolean {
  const key = identity(target);
  if (!key || !/[a-zа-яіїє]/i.test(key) || !/\d/.test(key)) return false;
  return compatibilityModels(listed).some(name => identity(name) === key);
}
