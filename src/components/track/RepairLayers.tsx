import { useId } from "react";
import type { PhoneModuleNode } from "@/lib/repair-modules";

export function deviceShape(title: string) {
  if (
    /ноут|laptop|macbook|thinkpad|ideapad|vivobook|zenbook|latitude|pavilion|elitebook|aspire|legion|inspiron|probook|chromebook|ноутбук/i.test(
      title,
    )
  )
    return "laptop";
  if (/планшет|ipad|tablet|\bpad\b|galaxy tab|redmi pad/i.test(title))
    return "tablet";
  return "phone";
}

type Shape = ReturnType<typeof deviceShape>;

/** An illustrative exploded view, independent of a manufacturer's specific chassis. */
export function RepairLayers({
  node,
  shape,
}: {
  node: PhoneModuleNode;
  shape: Shape;
}) {
  const prefix = useId().replaceAll(":", "");
  const paint = (name: string) => "url(#" + prefix + name + ")";
  const lime = "#bcf328";
  const tone = (part: PhoneModuleNode, fallback: string) =>
    node === part ? lime : fallback;
  const screen = node === "display" || node === "software";
  const laptop = shape === "laptop";
  return (
    <svg viewBox="0 0 310 262" aria-hidden="true" fill="none">
      <defs>
        <linearGradient id={prefix + "metal"} x2="0.8" y2="1">
          {["#edf7ff", "#6c83ab", "#ccdeff", "#414e73", "#879fc1"].map(
            (c, i) => (
              <stop key={c} offset={i / 4} stopColor={c} />
            ),
          )}
        </linearGradient>
        <linearGradient id={prefix + "glass"} x2="0.85" y2="1">
          <stop stopColor="#548fff" />
          <stop offset=".46" stopColor="#1742df" />
          <stop offset="1" stopColor="#071348" />
        </linearGradient>
        <linearGradient id={prefix + "cell"} x2="1" y2="1">
          <stop stopColor="#465477" />
          <stop offset="1" stopColor="#0b1531" />
        </linearGradient>
        <pattern
          id={prefix + "keys"}
          width="12"
          height="10"
          patternUnits="userSpaceOnUse"
        >
          <rect width="10" height="8" rx="1.5" fill="#19274a" />
        </pattern>
        <g id={prefix + "lens"}>
          <circle
            r="12"
            fill="#050b1b"
            stroke={tone("camera", paint("metal"))}
            strokeWidth="2"
          />
          <circle r="7" stroke="#293e73" strokeWidth="3" />
          <circle cx="-2" cy="-3" r="2.6" fill="#6787bb" />
        </g>
        <g id={prefix + "wall"}>
          <rect width="102" height="210" rx="13" fill={paint("glass")} />
          <path d="M0 72L102 12V50L0 180Z" fill="#87abff" opacity=".42" />
          <path d="M0 142L102 72V126L0 190Z" fill="#031961" opacity=".58" />
          <path d="M0 180L102 51V69L0 190Z" fill={screen ? lime : "#6387ff"} />
          <path d="M0 199L102 74V88L4 207Z" fill="#fff" opacity=".22" />
        </g>
      </defs>
      <ellipse
        cx="155"
        cy="227"
        rx="114"
        ry="15"
        fill="#020920"
        opacity=".36"
      />
      {laptop ? (
        <g transform="translate(51 29)">
          <rect
            width="210"
            height="134"
            rx="10"
            fill="#071126"
            stroke={tone("display", paint("metal"))}
            strokeWidth="4"
          />
          <use
            href={"#" + prefix + "wall"}
            transform="translate(7 9) scale(1.92 .56)"
          />
          <circle cx="105" cy="5" r="2.4" fill={tone("camera", "#677998")} />
          <path
            d="M0 140H210L246 194Q248 202 236 202H-26Q-36 202 -35 194Z"
            fill={paint("metal")}
            stroke={tone("back_glass", "#839ad1")}
            strokeWidth="2"
          />
          <path
            d="M9 144H201L218 175H-10Z"
            fill={paint("keys")}
            stroke={tone("board", "#506688")}
            strokeWidth="2"
          />
          {node === "battery" ? (
            <g fill={lime}>
              {[0, 1, 2, 3].map((i) => (
                <rect
                  key={i}
                  x={12 + i * 47}
                  y="177"
                  width="44"
                  height="16"
                  rx="3"
                />
              ))}
            </g>
          ) : (
            <path d="M69 178H141L147 194H63Z" fill="#7286ab" />
          )}
          <path d="M-35 194H246" stroke="#313d62" strokeWidth="3" />
          <path
            d="M-17 174L-25 187"
            stroke={tone("charging_port", "#233b66")}
            strokeWidth="5"
          />
          <path
            d="M0 164L10 145M210 164L200 145"
            stroke={tone("speaker", "#334564")}
            strokeWidth="4"
          />
        </g>
      ) : (
        <g
          transform={
            shape === "tablet" ? "translate(-21 14) scale(1.15 .9)" : undefined
          }
        >
          <g transform="matrix(.88 .29 -.30 .84 90 9)">
            <rect
              x="-4"
              y="3"
              width="114"
              height="222"
              rx="20"
              fill="#35487a"
              stroke="#8fadd8"
            />
            <rect
              width="112"
              height="222"
              rx="19"
              fill={tone("back_glass", paint("metal"))}
              stroke="#c2d7ff"
            />
            <rect x="6" y="7" width="44" height="77" rx="14" fill="#14213d" />
            <use href={"#" + prefix + "lens"} x="25" y="27" />
            <use href={"#" + prefix + "lens"} x="25" y="62" />
          </g>
          <g transform="matrix(.88 .29 -.30 .84 148 16)">
            <rect
              x="-5"
              y="4"
              width="114"
              height="222"
              rx="19"
              fill={paint("metal")}
              stroke="#829cc5"
            />
            <rect
              width="112"
              height="222"
              rx="18"
              fill="#091329"
              stroke="#bdd2f4"
              strokeWidth="1.5"
            />
            <path
              d="M9 13H99V71H48V78H9Z"
              fill="#155b5a"
              stroke={tone("board", "#5f9caa")}
              strokeWidth="2"
            />
            <rect
              x="40"
              y="22"
              width="34"
              height="35"
              rx="4"
              fill={tone("board", paint("metal"))}
            />
            <use href={"#" + prefix + "lens"} x="23" y="28" />
            <use href={"#" + prefix + "lens"} x="23" y="57" />
            {Array.from({ length: 8 }, (_, i) => (
              <path
                key={i}
                d={`M${40 + i * 5} 60v7`}
                stroke="#d2a958"
                strokeWidth="2"
              />
            ))}
            <rect
              x="9"
              y="82"
              width="91"
              height="103"
              rx="5"
              fill={tone("battery", paint("cell"))}
              stroke="#7c93b2"
            />
            <path
              d="M41 114L24 138H36L30 155L49 130H38Z"
              fill={node === "battery" ? "#132a58" : "#a3b5d0"}
            />
            <path d="M54 62V103H67V195" stroke="#d37b2a" strokeWidth="6" />
            <path d="M54 62V103H67V195" stroke="#ffc871" strokeWidth="1" />
            <rect
              x="10"
              y="191"
              width="74"
              height="21"
              rx="4"
              fill={tone("charging_port", "#166064")}
            />
            <rect
              x="42"
              y="208"
              width="27"
              height="12"
              rx="3"
              fill={tone("charging_port", paint("metal"))}
            />
            <rect
              x="35"
              y="4"
              width="43"
              height="5"
              rx="2"
              fill={tone("speaker", "#bacde4")}
            />
            <rect
              x="12"
              y="195"
              width="22"
              height="12"
              rx="2"
              fill={tone("speaker", "#0d1a2f")}
            />
          </g>
          <g
            transform="matrix(.88 .29 -.30 .84 208 23)"
            opacity={screen || node === "other" ? 1 : 0.48}
          >
            <rect
              x="-4"
              y="3"
              width="114"
              height="222"
              rx="19"
              fill={paint("metal")}
            />
            <rect
              width="112"
              height="222"
              rx="18"
              fill="#040a1a"
              stroke={screen ? lime : "#b0c6e5"}
              strokeWidth={screen ? 3 : 1.5}
            />
            <use
              href={"#" + prefix + "wall"}
              x="5"
              y="6"
              opacity={screen ? 1 : 0.57}
            />
            <circle cx="56" cy="14" r="4" fill="#050e28" />
            <path
              d="M38 209H74"
              stroke="white"
              strokeWidth="2"
              strokeLinecap="round"
            />
            {node === "software" && (
              <path
                d="M30 99L20 111L30 121M80 99L90 111L80 121M50 132L62 89"
                stroke="white"
                strokeWidth="5"
              />
            )}
          </g>
        </g>
      )}
    </svg>
  );
}
