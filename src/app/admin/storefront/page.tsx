import type { Metadata } from "next";
import { getStorefrontAdminData } from "@/lib/data-storefront-admin";
import { requirePageRole } from "@/lib/utils/rbac";
import {
  StorefrontAdminClient,
  type StorefrontTabKey,
} from "./StorefrontAdminClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Вітрина і Промо | VV CRM",
};

const VALID_TABS: ReadonlySet<StorefrontTabKey> = new Set([
  "banners",
  "promos",
  "bundles",
  "trade-in",
  "reviews",
  "care",
]);

function resolveInitialTab(rawTab: string | string[] | undefined): StorefrontTabKey {
  const value = Array.isArray(rawTab) ? rawTab[0] : rawTab;
  if (value && VALID_TABS.has(value as StorefrontTabKey)) {
    return value as StorefrontTabKey;
  }
  return "banners";
}

export default async function StorefrontAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  await requirePageRole(["owner", "manager"]);

  const [data, resolvedSearchParams] = await Promise.all([
    getStorefrontAdminData(),
    searchParams,
  ]);

  const initialTab = resolveInitialTab(resolvedSearchParams.tab);

  return <StorefrontAdminClient initialData={data} initialTab={initialTab} />;
}
