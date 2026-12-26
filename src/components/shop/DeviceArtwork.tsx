import { useId } from "react";
import { MarketIcon, type MarketSymbol } from "./MarketIcon";
import styles from "./DeviceArtwork.module.css";

// A generic MM silhouette only. Never substitute another unit's photograph.
export function DeviceArtwork({symbol, failed = false}: {symbol: MarketSymbol; failed?: boolean}) {
  const id = useId().replaceAll(":","");
  const laptop = symbol === "laptop";
  const tablet = symbol === "tablet";
  const width = laptop ? 142 : tablet ? 100 : 70;
  const height = laptop ? 90 : tablet ? 132 : 142;
  const x = (200-width)/2;
  const y = (164-height)/2;
  const radius = laptop ? 6 : tablet ? 11 : 15;
  return <div className={styles.art} data-kind={symbol}>
    {symbol === "printer" ? <MarketIcon name="printer" size={52}/> :
    <svg viewBox="0 0 200 168" aria-hidden="true" className={styles.drawing}>
      <defs>
        <clipPath id={id+"-screen"}>
          <rect x={x+4} y={y+4} width={width-8} height={height-8} rx={radius-3}/>
        </clipPath>
        <linearGradient id={id+"-blue"} x2="0.35" y2="1">
          <stop stopColor="#376aff"/><stop offset="1" stopColor="#0b1d6b"/>
        </linearGradient>
      </defs>
      <g transform={laptop ? "translate(0 -4)" : tablet ? "rotate(8 100 82)" : "rotate(-11 100 82)"}>
        <rect x={x+3} y={y+2} width={width} height={height} rx={radius} fill="#7184b9"/>
        <rect x={x} y={y} width={width} height={height} rx={radius} fill="#071844" stroke="#0b1d6b"/>
        <g clipPath={"url(#"+id+"-screen)"}>
          <rect x={x} y={y} width={width} height={height} fill={"url(#"+id+"-blue)"}/>
          <path d="M-20 125 146-21 220 13 40 160Z" fill="#1338be"/>
          <path d="M15 192 162 62 138 157Z" fill="#2860ed"/>
          <path d="M38 200 195 61 195 97 73 200Z" fill="#b2ea18"/>
          <path d="M11 32V12H16.2L21.5 22.8L26.8 12H32V32H27.4V19.7L23 28.4H20L15.6 19.7V32H11Z" transform="translate(68 60)" fill="#b2ea18"/>
          <path d="M32 32V12H37.2L42.5 22.8L47.8 12H53V32H48.4V19.7L44 28.4H41L36.6 19.7V32H32Z" transform="translate(68 60)" fill="white"/>
        </g>
        <circle cx="100" cy={y+(laptop?2:9)} r={laptop?1:2.4} fill={laptop?"#8292bd":"#071844"}/>
        {laptop ? <>
          <path d="M29 126H171L191 138H9Z" fill="#a4b5d8"/>
          <path d="M9 138H191Q189 144 181 144H19Q11 144 9 138" fill="#0b1d6b"/>
          <path d="M84 138H116L113 140H87Z" fill="#7184b9"/>
        </> : <path d={"M88 "+(y+height-8)+"h24"} stroke="white" strokeWidth="2" strokeLinecap="round"/>}
      </g>
    </svg>}
    <div className={styles.caption}>{failed ? "Фото недоступне" : "Поки без фото"}</div>
  </div>;
}
