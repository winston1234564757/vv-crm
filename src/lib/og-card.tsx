import { ImageResponse } from "next/og";

export interface OgCardOptions {
  badge: string;
  title: string;
  subtitle: string;
  pills: ReadonlyArray<string>;
  urlPath: string;
}

export const OG_IMAGE_SIZE = {
  width: 1200,
  height: 630,
} as const;

/**
 * Renders a branded 1200x630 OpenGraph preview card for MobiMarket storefront routes.
 */
export function renderShopOgCard({
  badge,
  title,
  subtitle,
  pills,
  urlPath,
}: OgCardOptions): ImageResponse {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          background:
            "linear-gradient(135deg, #071240 0%, #0B1D6B 48%, #1338BE 100%)",
          color: "#FFFFFF",
          fontFamily: "sans-serif",
          position: "relative",
        }}
      >
        {/* Top Row: Brand Mark + Route Badge */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: "64px",
                height: "64px",
                borderRadius: "18px",
                backgroundColor: "#FFFFFF",
                border: "3px solid #93C901",
                color: "#0B1D6B",
                fontSize: "28px",
                fontWeight: 900,
                letterSpacing: "-0.04em",
              }}
            >
              MM
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span
                style={{
                  fontSize: "30px",
                  fontWeight: 800,
                  letterSpacing: "-0.02em",
                  color: "#FFFFFF",
                }}
              >
                МобіМаркет
              </span>
              <span
                style={{
                  fontSize: "17px",
                  fontWeight: 500,
                  color: "#C7D6FA",
                }}
              >
                техніка • аксесуари • майстерня
              </span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              padding: "10px 22px",
              borderRadius: "999px",
              backgroundColor: "#93C901",
              color: "#0B1220",
              fontSize: "20px",
              fontWeight: 800,
            }}
          >
            {badge}
          </div>
        </div>

        {/* Center: Main Title & Subtitle */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "18px",
            maxWidth: "1020px",
          }}
        >
          <div
            style={{
              fontSize: "56px",
              fontWeight: 900,
              lineHeight: 1.12,
              letterSpacing: "-0.03em",
              color: "#FFFFFF",
            }}
          >
            {title}
          </div>
          <div
            style={{
              fontSize: "26px",
              fontWeight: 500,
              lineHeight: 1.38,
              color: "#DBE6FF",
            }}
          >
            {subtitle}
          </div>
        </div>

        {/* Bottom Row: Key Fact Pills + Route Path */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
            paddingTop: "24px",
            borderTop: "1px solid rgba(255, 255, 255, 0.16)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            {pills.map((pill) => (
              <div
                key={pill}
                style={{
                  display: "flex",
                  alignItems: "center",
                  padding: "10px 18px",
                  borderRadius: "999px",
                  backgroundColor: "rgba(255, 255, 255, 0.12)",
                  border: "1px solid rgba(255, 255, 255, 0.2)",
                  color: "#F8FAFC",
                  fontSize: "19px",
                  fontWeight: 600,
                }}
              >
                {pill}
              </div>
            ))}
          </div>

          <div
            style={{
              fontSize: "20px",
              fontWeight: 700,
              color: "#93C901",
            }}
          >
            {urlPath}
          </div>
        </div>
      </div>
    ),
    OG_IMAGE_SIZE,
  );
}
