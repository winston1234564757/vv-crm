import Link from "next/link";
import { MarketIcon } from "./MarketIcon";
import styles from "./TrustStandards.module.css";

const steps = [
  ["care", "Обмін протягом 14 днів", "Якщо пристрій не підійшов, зарахуємо повну вартість товару.", "/shop/warranty"],
  ["repair", "Ремонт за погодженою ціною", "Спершу пояснимо, що зламалося і скільки коштуватиме ремонт.", "/shop/repair"],
  ["trade", "Оцінка для Trade-In", "За 15–30 хвилин перевіримо пристрій і запропонуємо суму обміну.", "/shop/trade-in"],
  ["delivery", "Огляд до оплати", "Перевірте покупку в магазині або у відділенні Нової пошти.", "/shop/delivery"],
] as const;
const checks = [
  "Екран і пікселі", "Сенсор і мультитач", "Динаміки", "Мікрофони",
  "Основні камери та спалах", "Фронтальна камера", "Порт і швидкість заряджання",
  "Біометрія", "Вібрація", "Кнопки", "Процесор і нагрів", "Датчики руху та світла", "Мережа, Wi-Fi, Bluetooth, NFC та GPS",
];

export function TrustStandards() {
  return (
    <section id="trust-standards" aria-labelledby="trust-standards-heading" className={styles.section}>
      <div className={styles.heading}>
        <h2 id="trust-standards-heading" className="font-display">Як працює МобіМаркет</h2>
        <Link href="/track"><MarketIcon name="diag" size={21}/>Перевірити статус</Link>
      </div>
      <div className={styles.layout}>
        <div className={styles.feature}>
          <div className={styles.stamp}><MarketIcon name="report" size={23}/>МобіМаркет Diag</div>
          <svg aria-hidden="true" viewBox="0 0 136 152" className={styles.art}>
            <g transform="rotate(13 68 76)" strokeWidth="3.5" strokeLinejoin="round">
              <rect x="29" y="10" width="80" height="134" rx="15" fill="#071b69" stroke="#071b69"/>
              <rect x="25" y="6" width="80" height="134" rx="15" fill="#eef3ff" stroke="#071b69"/>
              <rect x="31" y="12" width="68" height="122" rx="10" fill="#173ec4" stroke="#071b69"/>
              <circle cx="65" cy="20" r="3" fill="#071b69"/>
              <path d="M54 126H76" stroke="white" strokeLinecap="round"/>
              <path d="M39 58V44H53M77 44H91V58M39 84V98H53M77 98H91V84" stroke="#fff" fill="none"/>
              <path d="M12 72H48L58 57 69 85 78 69 83 72H121" fill="none" stroke="#bbf429" strokeWidth="6"/>
            </g>
          </svg>
          <h3 className="font-display">Перевірка смартфона</h3>
          <p>У звіті Diag видно, які тести пройшов саме ваш пристрій і що залишилося без перевірки.</p>
          <Link href="/shop/diagnostics" className={styles.guide}>Як читати звіт <span aria-hidden="true">↗</span></Link>
        </div>
        <div className={styles.list}>
          {steps.map(([icon,title,body,href])=>(
            <Link href={href} key={href}>
              <MarketIcon name={icon} size={33}/>
              <div><h3 className="font-display">{title}</h3><p>{body}</p></div>
              <span aria-hidden="true">↗</span>
            </Link>
          ))}
        </div>
      </div>
      <details className={styles.protocol}>
        <summary><MarketIcon name="diag" size={24}/>13 пунктів перевірки смартфона</summary>
        <ol>{checks.map(item=><li key={item}>{item}</li>)}</ol>
        <p>Набір тестів залежить від моделі. Стан батареї уточнюємо окремо. Якщо в картці ще немає звіту, попросіть майстра перевірити потрібну функцію.</p>
      </details>
    </section>
  );
}
