import { z } from "zod";
import { readCareOffers } from "@/lib/data-care365";
import { publicCarePrices } from "@/lib/care365";

export async function GET(request: Request) {
  const id = z.string().uuid().safeParse(new URL(request.url).searchParams.get("device"));
  const headers = { "Cache-Control": "private, no-store" };
  if (!id.success) return Response.json([], { status: 400, headers });
  try {
    return Response.json(publicCarePrices(await readCareOffers(id.data)), { headers });
  } catch {
    return Response.json([], { status: 503, headers });
  }
}
