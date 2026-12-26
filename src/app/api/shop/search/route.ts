import { NextResponse, type NextRequest } from "next/server";
import { getPublicShopCatalog } from "@/lib/data-shop";
import { searchPublicShopCatalog } from "@/lib/shop-search";

const MAX_QUERY_LENGTH = 80;
const SEARCH_RESULT_LIMIT = 8;

const PUBLIC_SEARCH_CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
} as const;

/**
 * Public catalog search endpoint for storefront autocomplete and instant search.
 */
export async function GET(request: NextRequest) {
  try {
    const rawQuery = request.nextUrl.searchParams.get("q") ?? "";
    const q = rawQuery.trim().slice(0, MAX_QUERY_LENGTH);

    if (q.length < 2) {
      return NextResponse.json(
        { items: [] },
        { status: 200, headers: PUBLIC_SEARCH_CACHE_HEADERS },
      );
    }

    const catalog = await getPublicShopCatalog();
    const items = searchPublicShopCatalog(catalog, q, SEARCH_RESULT_LIMIT);

    if (catalog.incomplete) {
      return NextResponse.json(
        items.length ? { items } : { error: "Каталог тимчасово недоступний" },
        { status: items.length ? 200 : 503, headers: { "Cache-Control": "no-store" } },
      );
    }

    return NextResponse.json(
      { items },
      { status: 200, headers: PUBLIC_SEARCH_CACHE_HEADERS },
    );
  } catch (error) {
    console.error("Error in GET /api/shop/search:", error);
    return NextResponse.json(
      { error: "Не вдалося виконати пошук по каталогу" },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
