import { expect, it, vi } from "vitest";
import { getPublicShopCatalog } from "@/lib/data-shop";

const state = vi.hoisted(() => ({ offline: true, reads: 0 }));

vi.mock("next/cache", () => ({
  unstable_cache: (load: () => Promise<unknown>) => {
    let value: unknown;
    return async () => {
      if (!value) value = await load();
      return value;
    };
  },
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    rpc: async () => ({ data: {}, error: null }),
    from(table: string) {
      state.reads++;
      const failed = table === "devices" && state.offline;
      return {
        select() { return this; },
        order() { return this; },
        limit() { return this; },
        eq() { return this; },
        error: failed ? { message: "timeout" } : null,
        data: failed ? null : table === "devices" ? [{
          id: "device", device_diagnostics: [
            { passed_count: 2, skipped_count: 11, failed_count: 0, tester_name: "internal" },
          ],
        }] : table === "services" ? [{ id: "service", name: "Ремонт" }] : [],
      };
    },
  }),
}));

it("keeps successful sections, retries a failed catalog read and caches only the recovered result", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const interrupted = await getPublicShopCatalog();
    expect(interrupted.incomplete).toBe(true);
    expect(interrupted.services[0].name).toBe("Ремонт");
    state.offline = false;
    const recovered = await getPublicShopCatalog();
    expect(recovered.incomplete).toBeUndefined();
    expect(recovered.devices[0].diagnostic).toEqual({ passed: 2, skipped: 11, failed: 0 });
    expect(JSON.stringify(recovered)).not.toContain("internal");
    await getPublicShopCatalog();
    expect(state.reads).toBe(6);
  } finally {
    log.mockRestore();
  }
});
