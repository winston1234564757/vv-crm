"use client";

import { ShopPhotoBanner } from "./ShopPhotoBanner";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useCart } from "./CartProvider";
import { MarketIcon } from "./MarketIcon";
import styles from "./ServiceLanding.module.css";

const steps = [
  ["Опишіть пристрій", "Вкажіть модель, пам’ять і стан. Додайте фото корпусу, екрана та помітних пошкоджень."],
  ["Дізнайтеся ціну", "Зазвичай за 15–30 хвилин у робочий час повідомляємо попередню суму. Після огляду пояснимо, як стан вплинув на ціну."],
  ["Оберіть, як розрахуватися", "Зарахуємо вартість пристрою в оплату іншого або одразу виплатимо гроші, зазвичай готівкою."],
];

export function TradeInPageClient() {
  const { openTradeIn } = useCart();
  return (
    <main className={styles.page}>
      <ShopPhotoBanner photo="exchange" title={<>Обміняти<br />чи продати?</>} text="Оцінимо ваш пристрій за 15–30 хв у робочий час" />
      <div className={styles.choices}>
        <button type="button" onClick={() => openTradeIn()}>
          <MarketIcon name="trade" size={32} /><span>Оцінити для обміну<small>Trade-In з доплатою різниці</small></span><ArrowRight />
        </button>
        <Link href="/shop/trade-in/evaluate?mode=buyout">
          <MarketIcon name="cash" size={32} /><span>Оцінити для викупу<small>Гроші одразу після огляду</small></span><ArrowRight />
        </Link>
      </div>
      <section className={styles.conditions}>
        <h2>Що приймаємо</h2>
        <ul>
          <li><MarketIcon name="phone" />Смартфони й планшети <b>від 2020 року</b></li>
          <li><MarketIcon name="laptop" />Ноутбуки <b>від 2015 року</b></li>
        </ul>
        <p>Подряпини й розбитий екран допустимі. Пристрої після потрапляння вологи та техніку на запчастини не приймаємо.</p>
      </section>
      <section className={styles.steps}>
        <h2>Як проходить оцінка</h2>
        <ol>{steps.map(([title, text], i) => (
          <li key={title}><b>{i + 1}</b><h3>{title}</h3><p>{text}</p></li>
        ))}</ol>
        <p>Перед візитом збережіть резервну копію. Після погодження ціни вийдіть з облікових записів і видаліть особисті дані.</p>
      </section>
    </main>
  );
}
