// Run with: node --env-file=.env.local scripts/seed-shop-hero.mjs
// Adds missing launch campaigns; existing edits and all other banners are preserved.
import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import ts from "typescript";

const source = await readFile(
  new URL("../src/lib/shop-hero-presets.ts", import.meta.url),
  "utf8",
);
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext },
}).outputText;
const { SHOP_HERO_PRESETS } = await import(
  `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`
);
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key)
  throw new Error("Supabase URL and service role key are required.");
const client = createClient(url, key, { auth: { persistSession: false } });

const { error } = await client.from("shop_banners").upsert(
  SHOP_HERO_PRESETS.map((banner) => ({ ...banner, is_active: true })),
  { onConflict: "id", ignoreDuplicates: true },
);
if (error) throw new Error(error.message);

const { data: settings, error: readError } = await client
  .from("settings")
  .select("value")
  .eq("key", "storefront_config")
  .maybeSingle();
if (readError) throw new Error(readError.message);
const prior =
  settings?.value &&
  typeof settings.value === "object" &&
  !Array.isArray(settings.value)
    ? settings.value
    : {};
const { error: settingsError } = await client
  .from("settings")
  .upsert(
    {
      key: "storefront_config",
      value: { ...prior, keep_default_hero_slides: false },
    },
    { onConflict: "key" },
  );
if (settingsError) throw new Error(settingsError.message);

const { data, error: verifyError } = await client
  .from("shop_banners")
  .select("id,title,is_active,theme,priority")
  .in(
    "id",
    SHOP_HERO_PRESETS.map((banner) => banner.id),
  )
  .order("priority");
if (verifyError) throw new Error(verifyError.message);
console.log(
  JSON.stringify({ campaigns: data, standardFallback: false }, null, 2),
);
