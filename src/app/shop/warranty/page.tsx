import { ShopGuide, guideMetadata } from "@/components/shop/ShopGuide";

export const metadata = guideMetadata("warranty");

export default function Page() {
  return <ShopGuide topic="warranty" />;
}
