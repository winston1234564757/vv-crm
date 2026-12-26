import { ShopGuide, guideMetadata } from "@/components/shop/ShopGuide";

export const metadata = guideMetadata("care");

export default function Page() {
  return <ShopGuide topic="care" />;
}
