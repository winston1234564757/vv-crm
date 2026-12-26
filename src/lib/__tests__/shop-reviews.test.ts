import { beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/shop/review-image/route";
import { saveReview } from "../actions/shop-reviews";
import { publicStory, storyFields, storyImage } from "../shop-reviews";

const id = "11111111-1111-4111-8111-111111111111";
const fields = {
  category: "repair",
  alt: "Тестове зображення",
  position: "4",
  source: "https://www.instagram.com/p/Qa_Test/",
};
const row = {
  ...fields,
  id,
  visible: true,
  redacted: true,
  consent: true,
  revoked_at: null,
  created_by: "staff",
  updated_by: "staff",
};
const mock = vi.hoisted(() => ({
  role: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
  download: vi.fn(),
  insert: vi.fn(),
  update: vi.fn(),
  check: vi.fn(),
  revalidate: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: mock.revalidate }));
vi.mock("@/lib/utils/rbac", () => ({ requireRole: mock.role }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    storage: { from: () => mock },
    from: () => ({
      select() {
        return this;
      },
      insert: mock.insert,
      update(value: unknown) {
        mock.update(value);
        return this;
      },
      eq(name: string, value: unknown) {
        mock.check(name, value);
        return this;
      },
      is(name: string, value: unknown) {
        mock.check(name, value);
        return this;
      },
      maybeSingle() {
        return {
          data: { id: "11111111-1111-4111-8111-111111111111" },
          error: null,
        };
      },
    }),
  }),
}));
beforeEach(() => {
  vi.resetAllMocks();
  mock.role.mockResolvedValue({ user: { id } });
});
function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}
describe("Shop review stories", () => {
  it("only shares approved story fields and never forwards private columns", () => {
    expect(publicStory(row)).toEqual({
      id,
      category: fields.category,
      alt: fields.alt,
      source: fields.source,
    });
    for (const patch of [
      { consent: false },
      { visible: false },
      { redacted: false },
      { revoked_at: "2026-12-14" },
      { id: "../image" },
    ]) {
      expect(publicStory({ ...row, ...patch })).toBeNull();
    }
  });
  it("restricts the optional source to an Instagram page without query parameters", () => {
    expect(storyFields.safeParse(fields).success).toBe(true);
    for (const source of [
      "https://instagram.com.example.com/name",
      "https://instagram.com/name?token=123",
      "javascript:alert(1)",
    ]) {
      expect(storyFields.safeParse({ ...fields, source }).success).toBe(false);
      expect(publicStory({ ...row, source })?.source).toBeNull();
    }
  });
  it("requires both attestations before upload and only stores a metadata-free draft", async () => {
    const data = form({ ...fields, action: "create", consent: "on" });
    const input = await sharp({
      create: { width: 90, height: 160, channels: 3, background: "blue" },
    })
      .jpeg()
      .withMetadata()
      .toBuffer();
    data.set(
      "file",
      new Blob([new Uint8Array(input)], { type: "image/jpeg" }),
      "test.jpg",
    );
    expect((await saveReview(data)).success).toBe(false);
    expect(mock.upload).not.toHaveBeenCalled();
    data.set("redacted", "on");
    mock.upload.mockResolvedValue({ error: null });
    mock.insert.mockResolvedValue({ error: null });
    expect((await saveReview(data)).success).toBe(true);
    expect(mock.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        created_by: id,
        visible: false,
        consent: true,
        redacted: true,
      }),
    );
    const metadata = await sharp(mock.upload.mock.calls[0][1]).metadata();
    expect(metadata.format).toBe("webp");
    expect(metadata.exif).toBeUndefined();
    mock.insert.mockResolvedValueOnce({ error: { code: "QA" } });
    expect((await saveReview(data)).success).toBe(false);
    expect(mock.remove).toHaveBeenCalledWith([mock.upload.mock.calls[1][0]]);
  });
  it("tracks versions and hides on edit, hide or revocation", async () => {
    for (const action of ["publish", "hide", "update", "revoke"]) {
      const result = await saveReview(
        form({ ...fields, id, version: "3", action }),
      );
      expect(result.success).toBe(true);
      expect(mock.update).toHaveBeenLastCalledWith(
        expect.objectContaining({ visible: action === "publish", version: 4 }),
      );
      expect(mock.check).toHaveBeenCalledWith("version", 3);
      expect(mock.check).toHaveBeenCalledWith("revoked_at", null);
    }
    expect(mock.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        revoked_at: expect.any(String),
        consent: false,
      }),
    );
    expect(mock.revalidate).toHaveBeenCalledWith("/shop", "layout");
  });
  it("checks access before downloading and disables caching", async () => {
    const get = (preview = false) =>
      GET(new NextRequest("https://qa.local" + storyImage(id, preview)));
    mock.role.mockRejectedValueOnce(new Error("No access"));
    expect((await get(true)).status).toBe(404);
    expect(mock.download).not.toHaveBeenCalled();
    mock.download.mockResolvedValue({ data: new Blob() });
    const response = await get();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    for (const column of ["consent", "visible", "redacted"])
      expect(mock.check).toHaveBeenCalledWith(column, true);
    expect(mock.check).toHaveBeenCalledWith("revoked_at", null);
  });
});
