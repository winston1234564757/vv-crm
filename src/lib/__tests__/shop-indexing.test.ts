import { afterEach, describe, expect, it, vi } from "vitest";
import sitemap from "@/app/sitemap";
import robots from "@/app/robots";
import { getSiteUrl } from "../site-url";

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        order: async () => ({data:[{id:table+"-test",updated_at:null}],error:null}),
      };
      return query;
    },
  }),
}));

afterEach(() => vi.unstubAllEnvs());

describe("shop index URLs", () => {
  it.each([
    ["", "market.example", "https://market.example"],
    ["https://custom.example/", "market.example", "https://custom.example"],
    ["", "", "https://mobimarket-ua.vercel.app"],
  ])("resolves the canonical origin for %s and %s", async (custom, vercel, origin) => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", custom);
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", vercel);
    vi.stubEnv("VERCEL_URL", vercel ? "staged.example" : "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.invalid");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "mock");
    const urls = (await sitemap()).map(entry => entry.url);
    expect(getSiteUrl().origin).toBe(origin);
    expect(robots().sitemap).toBe(origin+"/sitemap.xml");
    expect(urls).toEqual(expect.arrayContaining([
      origin+"/shop",origin+"/shop/device/devices-test",origin+"/shop/accessory/accessories-test",
    ]));
    expect(urls.every(url => new URL(url).origin === origin)).toBe(true);
    expect(new Set(urls).size).toBe(urls.length);
  });
});
