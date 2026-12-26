import { MarketIcon } from "./MarketIcon";

export function HeartGlyph({
  filled = false,
  size = 18,
}: {
  filled?: boolean;
  size?: number;
}) {
  return <MarketIcon name="heart" filled={filled} size={size} />;
}
