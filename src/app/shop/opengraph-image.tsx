import { ImageResponse } from "next/og";
import { OG_IMAGE_SIZE } from "@/lib/og-card";

export const alt = "МобіМаркет — магазин перевіреної техніки, аксесуарів та ремонту";
export const size = OG_IMAGE_SIZE;
export const contentType = "image/png";

const STORE_PILLARS = [
  {
    title: "Техніка",
    note: "Тест 13 вузлів · Гарантія 3 міс.",
    accent: "#93C901",
  },
  {
    title: "Аксесуари",
    note: "GaN · Кабелі · Чохли · 5D-скло",
    accent: "#60A5FA",
  },
  {
    title: "Майстерня",
    note: "Ремонт від 30 хв · Трекер",
    accent: "#93C901",
  },
  {
    title: "Trade-In",
    note: "Оцінка за 15 хв · Обмін",
    accent: "#60A5FA",
  },
] as const;

export default function ShopCoverOpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "52px 60px",
          background:
            "linear-gradient(135deg, #071240 0%, #0B1D6B 52%, #1338BE 100%)",
          color: "#FFFFFF",
          fontFamily: "sans-serif",
        }}
      >
        {/* Top Brand Masthead */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "20px" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: "76px",
                height: "76px",
                borderRadius: "22px",
                backgroundColor: "#FFFFFF",
                border: "4px solid #93C901",
                color: "#0B1D6B",
                fontSize: "34px",
                fontWeight: 900,
                letterSpacing: "-0.04em",
              }}
            >
              MM
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
              <span
                style={{
                  fontSize: "42px",
                  fontWeight: 900,
                  letterSpacing: "-0.03em",
                  color: "#FFFFFF",
                }}
              >
                МобіМаркет
              </span>
              <span
                style={{
                  fontSize: "20px",
                  fontWeight: 600,
                  color: "#C7D6FA",
                }}
              >
                Магазин перевіреної техніки та власна майстерня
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
              fontSize: "19px",
              fontWeight: 800,
            }}
          >
            Онлайн-вітрина
          </div>
        </div>

        {/* 4 Storefront Pillars Grid */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "16px",
            width: "100%",
          }}
        >
          {STORE_PILLARS.map((item) => (
            <div
              key={item.title}
              style={{
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                width: "532px",
                padding: "24px 28px",
                borderRadius: "24px",
                backgroundColor: "rgba(255, 255, 255, 0.09)",
                border: "1px solid rgba(255, 255, 255, 0.18)",
                gap: "8px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                }}
              >
                <div
                  style={{
                    width: "10px",
                    height: "10px",
                    borderRadius: "999px",
                    backgroundColor: item.accent,
                  }}
                />
                <span
                  style={{
                    fontSize: "28px",
                    fontWeight: 800,
                    color: "#FFFFFF",
                    letterSpacing: "-0.02em",
                  }}
                >
                  {item.title}
                </span>
              </div>
              <span
                style={{
                  fontSize: "20px",
                  fontWeight: 500,
                  color: "#DBE6FF",
                }}
              >
                {item.note}
              </span>
            </div>
          ))}
        </div>

        {/* Footer Trust Strip */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
            paddingTop: "20px",
            borderTop: "1px solid rgba(255, 255, 255, 0.16)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <div
              style={{
                display: "flex",
                padding: "8px 16px",
                borderRadius: "999px",
                backgroundColor: "rgba(255, 255, 255, 0.12)",
                fontSize: "18px",
                fontWeight: 600,
                color: "#F8FAFC",
              }}
            >
              monobank · 6 платежів
            </div>
            <div
              style={{
                display: "flex",
                padding: "8px 16px",
                borderRadius: "999px",
                backgroundColor: "rgba(255, 255, 255, 0.12)",
                fontSize: "18px",
                fontWeight: 600,
                color: "#F8FAFC",
              }}
            >
              Нова Пошта без передоплати
            </div>
          </div>

          <span
            style={{
              fontSize: "20px",
              fontWeight: 700,
              color: "#93C901",
            }}
          >
            mobimarket / shop
          </span>
        </div>
      </div>
    ),
    size,
  );
}
