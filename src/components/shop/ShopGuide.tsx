import { pickupTerms } from "@/lib/shop-reservation";
import { SHOP_ADDRESS, SHOP_ROUTE, SHOP_HOURS, supportTelegram } from "@/lib/shop-contact";
import Link from "next/link";
import type { Metadata } from "next";
import {
  getPublicShopContacts,
  getPublicStorefrontSettings,
} from "@/lib/data-shop";
import { formatPhoneUk } from "@/lib/utils/phone";
import { uah } from "@/lib/utils/money";
import { MarketIcon, type MarketSymbol } from "./MarketIcon";
import styles from "./ShopGuide.module.css";

const guides = {
  contacts: {
    title: "Контакти",
    icon: "call",
    intro:
      "Допоможемо вибрати техніку, уточнимо ціну ремонту або відкладемо товар до вашого візиту.",
  },
  warranty: {
    title: "Гарантія й обмін",
    icon: "trade",
    intro:
      "Якщо пристрій не підійшов, протягом 14 днів обміняємо його за повною вартістю покупки.",
  },
  delivery: {
    title: "Оплата й доставка",
    icon: "delivery",
    intro:
      "Заберіть покупку в Березівці або замовте Новою поштою. Огляньте товар перед оплатою.",
  },
  diagnostics: {
    title: "Як ми перевіряємо техніку",
    icon: "diag",
    intro:
      "Відкрийте звіт Diag у картці пристрою, щоб побачити результати перевірки саме цього екземпляра.",
  },
  care: {
    title: "МобіМаркет Care",
    icon: "care",
    intro:
      "Ваш цифровий паспорт покупки та сервісу. Для доступу знадобиться персональний QR-код або посилання.",
  },
} satisfies Record<
  string,
  { title: string; icon: MarketSymbol; intro: string }
>;

type Topic = keyof typeof guides;
type Action = [text: string, href: string];
type Section = {
  title: string;
  icon: MarketSymbol;
  body: string;
  links?: Action[];
};
export function guideMetadata(topic: Topic): Metadata {
  const { title, intro: description } = guides[topic];
  const url = "/shop/" + topic;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: "website", locale: "uk_UA" },
    twitter: { title, description, card: "summary" },
  };
}

function GuideLink({
  action,
  hero = false,
}: {
  action: Action;
  hero?: boolean;
}) {
  const [label, href] = action;
  const content = (
    <>
      {label}
      <span aria-hidden="true">↗</span>
    </>
  );
  return href.startsWith("/") ? (
    <Link className={hero ? styles.action : undefined} href={href}>
      {content}
    </Link>
  ) : (
    <a
      className={hero ? styles.action : undefined}
      href={href}
      rel="noopener noreferrer"
    >
      {content}
    </a>
  );
}

function supportLinks(): Action[] {
  const links: Action[] = [];
  const telegram = supportTelegram();
  const instagram = process.env.NEXT_PUBLIC_SUPPORT_INSTAGRAM_URL;
  if (telegram)
    links.push(["Telegram", telegram]);
  if (
    instagram &&
    /^https:\/\/(www\.)?instagram\.com\/[\w.]{1,30}\/?$/.test(instagram)
  )
    links.push(["Instagram", instagram]);
  return links;
}

export async function ShopGuide({ topic }: { topic: Topic }) {
  const { title, intro, icon } = guides[topic];
  const [contacts, settings] = await Promise.all([
    getPublicShopContacts(),
    getPublicStorefrontSettings(),
  ]);
  const number = formatPhoneUk(contacts.phone);
  const call: Action = [number, "tel:" + number.replace(/[^+0-9]/g, "")];
  const direct: Action = ["Зв’язатися з нами", "/shop/contacts"];
  const reserve: Action = ["До каталогу", "/shop/catalog"];
  const repair: Action = ["Записатися на ремонт", "/shop/repair/booking"];
  const status: Action = ["Перевірити статус", "/track"];
  const address = contacts.address.trim();
  const navigation: Action[] = address
    ? [
        [
          "Прокласти маршрут",
          address === SHOP_ADDRESS ? SHOP_ROUTE : "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(address),
        ],
      ]
    : [];
  const threshold = settings.free_shipping_threshold;
  const headlines: Record<Topic, Action> = {
    contacts: call,
    delivery: reserve,
    warranty: direct,
    diagnostics: reserve,
    care: ["Відкрити Care", "/care"],
  };
  const content: Record<Topic, Section[]> = {
    contacts: [
      {
        title: "Магазин і майстерня",
        icon: "pickup",
        body:
          address ||
          "Ми в Березівці. Перед візитом зателефонуйте, підкажемо дорогу.",
        links: navigation,
      },
      {
        title: "Коли ми на місці",
        icon: "call",
        body:
          SHOP_HOURS + ". Перед поїздкою уточніть наявність товару або деталі.",
        links: [call, ...supportLinks()],
      },
      {
        title: "Питання до майстра",
        icon: "repair",
        body: "Назвіть модель і опишіть, що сталося. Якщо вже здали техніку, номер квитанції допоможе знайти ремонт.",
        links: [repair, status],
      },
      {
        title: "Оцінка вашого пристрою",
        icon: "trade",
        body: "Попередню суму зазвичай повідомляємо за 15–30 хвилин у робочий час. Остаточну погодимо після огляду в магазині.",
        links: [["Обмін і викуп", "/shop/trade-in"]],
      },
    ],
    warranty: [
      {
        title: "Як обміняти покупку",
        icon: "trade",
        body: "Зателефонуйте нам, назвіть дату покупки й модель. Підберемо заміну та звіримо різницю в ціні. Для звернення підготуйте товар, комплект і підтвердження покупки.",
        links: [call],
      },
      {
        title: "Якщо виявили несправність",
        icon: "repair",
        body: "Опишіть проблему й узгодьте з нами спосіб передачі. Якщо підтвердиться брак, запропонуємо повне повернення коштів або обмін із перерахунком у ваш бік чи з доплатою.",
      },
      {
        title: "Строк для вашої техніки",
        icon: "phone",
        body: "Для вживаних пристроїв діє індивідуальна гарантія від 30 днів до року. Точний строк дивіться в картці та документах покупки. Стосовно акумулятора перевіримо проблему під час діагностики. Для аксесуарів звірте строк на упаковці.",
        links: [["Як читати звіт", "/shop/diagnostics"]],
      },
      {
        title: "Гарантія на ремонт",
        icon: "care",
        body: "Зазвичай від трьох місяців. Строк залежить від деталі. Після вологи або втручання іншої майстерні він може бути коротшим. Умови обговоримо до початку робіт. На чистку та прошивку даємо три місяці.",
        links: [status],
      },
      {
        title: "Хочете продати свій пристрій?",
        icon: "cash",
        body: "Зворотний викуп оцінюємо окремо за моделлю, роком і станом. Надішліть заявку, щоб отримати індивідуальну пропозицію.",
        links: [["Оцінити для викупу", "/shop/trade-in/evaluate?mode=buyout"]],
      },
    ],
    delivery: [
      {
        title: "Самовивіз у Березівці",
        icon: "pickup",
        body:
          (address ? address + ". " : "") +
          "Менеджер підтвердить наявність. Перевірте пристрій, комплектацію й стан у магазині та оплатіть покупку на місці.",
        links: [direct],
      },
      {
        title: "Нова пошта",
        icon: "delivery",
        body:
          "Відправляємо з післяплатою. У відділенні огляньте товар і звірте комплект до оплати. Вартість доставки та комісію за післяплату визначає перевізник. Уточніть у менеджера точну суму до відправлення." +
          (threshold > 0
            ? " Для замовлень від " +
              uah(threshold) +
              " після знижок доставка безкоштовна. Комісія за післяплату окрема."
            : ""),
      },
      {
        title: "Кур’єр по Березівці",
        icon: "courier",
        body: "Доставка по місту коштує 100 ₴ незалежно від району. Час узгодимо телефоном. Оплатіть готівкою кур’єру або за посиланням від менеджера." +
          (threshold > 0 ? " Від " + uah(threshold) + " після знижок доставка безкоштовна." : ""),
      },
      {
        title: "Як працює бронь",
        icon: "bag",
        body: pickupTerms,
        links: [["Перейти в кошик", "/shop/cart"]],
      },
      {
        title: "Надіслати техніку в ремонт",
        icon: "repair",
        body: "Узгодьте відправлення з майстром. Дорогу до нас оплачуєте ви. Якщо для накладної доступне «Легке повернення», надішлемо назад безкоштовно. В іншому випадку зворотну доставку також оплачуєте ви.",
        links: [repair],
      },
    ],
    diagnostics: [
      {
        title: "Почніть із дати перевірки",
        icon: "report",
        body: "У звіті Diag звірте модель і дату. Результати описують стан пристрою під час тестування. Якщо звіту ще немає, попросіть нас перевірити потрібну функцію.",
        links: [call],
      },
      {
        title: "Пройдено чи пропущено?",
        icon: "diag",
        body: "«Пройдено» означає, що функція спрацювала під час тесту. «Не пройдено» вказує на проблему. «Пропущено» та «Без результату» означають, що підтвердження справності немає.",
      },
      {
        title: "Екран, корпус і батарея",
        icon: "battery",
        body: "Тест сенсора не покаже подряпину на склі. Зіставте результат із фото й описом стану. Якщо показника батареї немає, уточніть його в нас перед покупкою.",
      },
      {
        title: "Діагностика в майстерні",
        icon: "repair",
        body: "У нашій майстерні діагностика безкоштовна. Перед передачею сторонньому сервісу узгодимо умови. Якщо відмовитеся від ремонту в партнера, його діагностика може коштувати до 500 ₴.",
        links: [["Розрахувати ремонт", "/shop/repair#repair-calculator"]],
      },
    ],
    care: [
      {
        title: "Мій паспорт Care",
        icon: "report",
        body: "Скористайтеся QR-кодом із чека або виданим вам посиланням. Відкривайте їх тільки на своєму пристрої. Якщо код загубився, зверніться до магазину.",
        links: [direct],
      },
      {
        title: "Захист Care 365+",
        icon: "care",
        body: "Це додатковий захист до гарантії. Протягом 365 днів від отримання пристрою можна один раз замінити кожну обрану деталь — дисплей або акумулятор. За погоджений клас доплачувати не потрібно. За вищий — лише погоджену різницю.",
      },
      {
        title: "Як додати захист",
        icon: "bag",
        body: "Оберіть деталь під час оформлення пристрою. Якщо для моделі є затверджена ціна, побачите її до підтвердження замовлення. Після видачі додати захист уже не можна.",
      },
      {
        title: "Що у паспорті",
        icon: "care",
        body: "У паспорті можна звірити дані покупки та гарантію, переглянути прив’язаний звіт про ремонт. Доступність залежить від вашого пристрою й оформлення покупки.",
      },
      {
        title: "Потрібна допомога з Android?",
        icon: "phone",
        body: "Зателефонуйте й назвіть модель. Перевіримо доступність паспорта для неї. Для відстеження ремонту можна скористатися номером квитанції.",
        links: [call, status],
      },
    ],
  };
  return (
    <main className={styles.sheet}>
      <Link className={styles.crumb} href="/shop">
        ← До магазину
      </Link>
      <header className={styles.hero}>
        <svg className={styles.pattern} aria-hidden="true">
          <defs>
            <pattern
              id="mm-guide"
              width="102"
              height="62"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(-19)"
            >
              <path
                d="M4 46V16H10L20 35 30 16H36V46M47 46V16H53L63 35 73 16H79V46"
                fill="none"
                stroke="white"
                strokeWidth="8"
                opacity=".15"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#mm-guide)" />
        </svg>
        <div className={styles.art}>
          <MarketIcon name={icon} />
        </div>
        <h1>{title}</h1>
        <p>{intro}</p>
        <GuideLink hero action={headlines[topic]} />
      </header>
      <div className={styles.body}>
        <div>
          {content[topic].map(({ title, body, icon, links }) => (
            <section key={title} className={styles.section}>
              <span className={styles.mark}>
                <MarketIcon name={icon} />
              </span>
              <div>
                <h2>{title}</h2>
                <p>{body}</p>
                {links?.map((action) => (
                  <GuideLink key={action[1]} action={action} />
                ))}
              </div>
            </section>
          ))}
        </div>
        <aside className={styles.aside}>
          <h2>Про магазин</h2>
          <nav aria-label="Інші розділи магазину">
            {Object.entries(guides)
              .filter(([slug]) => slug !== topic)
              .map(([slug, item]) => (
                <Link key={slug} href={"/shop/" + slug}>
                  <MarketIcon name={item.icon} />
                  {item.title}
                  <span aria-hidden="true">→</span>
                </Link>
              ))}
          </nav>
        </aside>
      </div>
    </main>
  );
}
