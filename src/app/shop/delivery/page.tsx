import { ShopGuide, guideMetadata } from "@/components/shop/ShopGuide";

export const metadata = guideMetadata("delivery");

export default function Page() {
  return <ShopGuide topic="delivery" />;
}
