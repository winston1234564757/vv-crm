import { ShopGuide, guideMetadata } from "@/components/shop/ShopGuide";

export const metadata = guideMetadata("diagnostics");

export default function Page() {
  return <ShopGuide topic="diagnostics" />;
}
