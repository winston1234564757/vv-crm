import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import sharp from "sharp";
import { intakePath, photoCookie, photoEndpoint } from "@/lib/intake-photo";
import { ownerFolder } from "@/lib/intake-session";
import { requireRole } from "@/lib/utils/rbac";

const MAX_FILE_SIZE_BYTES = 8 * 1024 * 1024; // 8 МБ
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);

function extractClientIp(request: NextRequest): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp) return firstIp;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export async function POST(request: NextRequest) {
  try {
    const adminClient = createAdminClient();
    const clientIp = extractClientIp(request);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: allowed, error: rateError } = await (adminClient as any).rpc(
      "check_public_rate_limit",
      {
        p_key: `intake_upload:${clientIp}`,
        p_window_seconds: 600,
        p_max_hits: 20,
      },
    );

    if (rateError || allowed !== true) {
      return NextResponse.json(
        { error: "Забагато завантажень фото. Спробуйте за кілька хвилин." },
        { status: 429 },
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Файл зображення не передано" },
        { status: 400 },
      );
    }

    if (file.size <= 0) {
      return NextResponse.json({ error: "Файл порожній" }, { status: 400 });
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: "Розмір одного фото не може перевищувати 8 МБ" },
        { status: 400 },
      );
    }

    const mimeType = file.type.toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      return NextResponse.json(
        {
          error: "Дозволені лише зображення у форматах JPG, PNG, WebP або HEIC",
        },
        { status: 400 },
      );
    }

    const kind = formData.get("kind") === "repair" ? "repair" : "trade";
    const secret = request.cookies.get(photoCookie)?.value || randomUUID();
    const objectPath =
      kind + "/" + ownerFolder(secret) + "/" + randomUUID() + ".webp";
    let buffer: Buffer;
    try {
      // Re-encode the pixels, dropping EXIF, geolocation and the original file name.
      buffer = await sharp(Buffer.from(await file.arrayBuffer()), {
        limitInputPixels: 64000000,
      })
        .rotate()
        .resize({
          width: 2048,
          height: 2048,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 88 })
        .toBuffer();
    } catch {
      return NextResponse.json(
        { error: "Не вдалося прочитати фото. Спробуйте JPG, PNG або WebP." },
        { status: 400 },
      );
    }
    const { error } = await adminClient.storage
      .from("shop_intake")
      .upload(objectPath, buffer, {
        contentType: "image/webp",
        cacheControl: "0",
        upsert: false,
      });
    if (error)
      return NextResponse.json(
        {
          error: "Фото не збережено. Спробуйте ще раз або продовжте без фото.",
        },
        { status: 503 },
      );
    const response = NextResponse.json(
      { url: photoEndpoint + "?path=" + objectPath },
      { status: 201 },
    );
    response.cookies.set(photoCookie, secret, {
      httpOnly: true,
      secure: request.nextUrl.protocol === "https:",
      sameSite: "lax",
      path: "/",
    });
    return response;
  } catch {
    return NextResponse.json(
      { error: "Не вдалося зберегти фото." },
      { status: 400 },
    );
  }
}

export async function GET(request: NextRequest) {
  const path = request.nextUrl.searchParams.get("path") ?? "";
  const kind = path.startsWith("repair/") ? "repair" : "trade";
  const missing = () =>
    new Response(null, {
      status: 404,
      headers: { "Cache-Control": "private, no-store" },
    });
  if (!intakePath(photoEndpoint + "?path=" + path, kind)) return missing();
  const secret = request.cookies.get(photoCookie)?.value;
  if (!secret || path.split("/")[1] !== ownerFolder(secret)) {
    try {
      await requireRole(
        kind === "repair"
          ? ["owner", "manager", "technician"]
          : ["owner", "manager"],
      );
    } catch {
      return missing();
    }
  }
  const { data, error } = await createAdminClient()
    .storage.from("shop_intake")
    .download(path);
  if (error || !data) return missing();
  return new Response(data, {
    headers: {
      "Content-Type": "image/webp",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
