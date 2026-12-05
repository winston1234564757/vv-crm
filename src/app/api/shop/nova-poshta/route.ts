import { NextResponse, type NextRequest } from "next/server";
import {
  getNovaPoshtaWarehouses,
  searchNovaPoshtaCities,
} from "@/lib/services/nova-poshta";

const MAX_QUERY_LENGTH = 80;
const UUID_OR_REF_REGEX = /^[a-zA-Z0-9-]{8,64}$/;

const CITIES_CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
} as const;

const WAREHOUSES_CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=86400",
} as const;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
} as const;

/**
 * Публічний endpoint для підказок міст і відділень/поштоматів Нової Пошти на вітрині `/shop/checkout`.
 * API-ключ `NOVA_POSHTA_API_KEY` використовується виключно на сервері.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const action = searchParams.get("action");
  const query = (searchParams.get("q") ?? "").trim().slice(0, MAX_QUERY_LENGTH);

  try {
    if (action === "cities") {
      const cities = await searchNovaPoshtaCities(query, 20);
      if (cities === null) {
        return NextResponse.json(
          {
            error: "Сервіс Нової Пошти тимчасово недоступний. Введіть адресу вручну.",
            fallbackRequired: true,
          },
          { status: 503, headers: NO_STORE_HEADERS },
        );
      }

      return NextResponse.json(
        { items: cities },
        { status: 200, headers: CITIES_CACHE_HEADERS },
      );
    }

    if (action === "warehouses") {
      const cityRef = (searchParams.get("cityRef") ?? "").trim();
      if (!UUID_OR_REF_REGEX.test(cityRef)) {
        return NextResponse.json(
          { error: "Некоректний ідентифікатор міста" },
          { status: 400, headers: NO_STORE_HEADERS },
        );
      }

      const warehouses = await getNovaPoshtaWarehouses(cityRef, query, 100);
      if (warehouses === null) {
        return NextResponse.json(
          {
            error: "Не вдалося завантажити відділення. Введіть адресу вручну.",
            fallbackRequired: true,
          },
          { status: 503, headers: NO_STORE_HEADERS },
        );
      }

      return NextResponse.json(
        { items: warehouses },
        { status: 200, headers: WAREHOUSES_CACHE_HEADERS },
      );
    }

    return NextResponse.json(
      { error: "Невідома дія. Використовуйте action=cities або action=warehouses" },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    console.error("Error in GET /api/shop/nova-poshta:", error);
    return NextResponse.json(
      {
        error: "Помилка звернення до сервісу Нової Пошти",
        fallbackRequired: true,
      },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
