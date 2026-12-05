import Link from "next/link";
import { Activity, ArrowUpRight } from "lucide-react";
import {
  IconCheck,
  IconRepair,
  IconRocket,
  IconSale,
} from "@/components/icons";

interface Pillar {
  title: string;
  metric: string;
  description: string;
  icon: "buy" | "trade" | "repair" | "check";
}

const FOUR_PILLARS: ReadonlyArray<Pillar> = [
  {
    icon: "check",
    title: "Перевірена техніка",
    metric: "13 тестів · 3 міс.",
    description:
      "Апаратна перевірка екрана, тачскріна, камер, звуку, роз'єму зарядки, процесора, зв'язку та реальної ємності АКБ.",
  },
  {
    icon: "repair",
    title: "Чесний ремонт",
    metric: "від 30–60 хв",
    description:
      "Власна майстерня, перевірені комплектуючі з гарантією та живий статус готовності онлайн у /track.",
  },
  {
    icon: "trade",
    title: "Зручний Trade-In",
    metric: "Оцінка 15 хв",
    description:
      "Здайте старий смартфон чи ноутбук і заберіть новішу модель з каталогу, доплативши лише різницю.",
  },
  {
    icon: "buy",
    title: "Безпечна оплата",
    metric: "mono · 6 частин",
    description:
      "Відправка Новою Поштою з оглядом у відділенні без передоплати або офіційна оплата частинами.",
  },
];

const THIRTEEN_POINT_PROTOCOL: ReadonlyArray<string> = [
  "1. Екран та биті пікселі",
  "2. Тачскрін і мультитач",
  "3. Верхній і нижній динаміки",
  "4. Чутливість мікрофонів",
  "5. Основні модулі камер і спалах",
  "6. Фронтальна селфі-камера",
  "7. Порт зарядки (USB-C / струм W)",
  "8. Біометрія (відбиток / обличчя)",
  "9. Вібромотор і відгук",
  "10. Фізичні кнопки корпусу",
  "11. Стрес-тест CPU та нагрів",
  "12. Датчики руху та світла",
  "13. Зв'язок: SIM, Wi-Fi, BT, NFC, GPS",
];

function PillarIcon({ kind }: { kind: Pillar["icon"] }) {
  return (
    <span className="text-[#1338BE]">
      {kind === "buy" && <IconSale size={18} />}
      {kind === "trade" && <IconRocket size={18} />}
      {kind === "repair" && <IconRepair size={18} />}
      {kind === "check" && <IconCheck size={18} />}
    </span>
  );
}

export function TrustStandards() {
  return (
    <section
      id="trust-standards"
      aria-labelledby="trust-standards-heading"
      className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-16"
    >
      <div className="flex flex-col justify-between gap-5 border-t border-[#DDE4F0] pt-10 sm:flex-row sm:items-end lg:pt-14">
        <div className="max-w-2xl">
          <h2
            id="trust-standards-heading"
            className="font-display text-3xl font-bold tracking-tight text-[#0B1220] sm:text-4xl"
          >
            Стандарти довіри МобіМаркет
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#475569] sm:text-base">
            Без котів у мішку: перед продажем кожен пристрій перевіряє наш
            майстер і тестовий стенд по 13 пунктах.
          </p>
        </div>
        <Link
          href="/track"
          className="inline-flex min-h-11 shrink-0 items-center gap-2 self-start rounded-md text-sm font-semibold text-[#1338BE] underline-offset-4 hover:underline"
        >
          <Activity size={17} aria-hidden="true" />
          Перевірити статус
          <ArrowUpRight size={17} aria-hidden="true" />
        </Link>
      </div>
      <div className="mt-8 grid grid-cols-1 gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-4">
        {FOUR_PILLARS.map((pillar) => (
          <div key={pillar.title} className="border-t border-[#DDE4F0] pt-5">
            <div className="flex items-center justify-between gap-3">
              <PillarIcon kind={pillar.icon} />
              <span className="text-xs font-semibold text-[#475569] tabular-nums">
                {pillar.metric}
              </span>
            </div>
            <h3 className="mt-4 font-display text-lg font-bold text-[#0B1220]">
              {pillar.title}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#475569]">
              {pillar.description}
            </p>
          </div>
        ))}
      </div>
      <details className="mt-9 border-y border-[#DDE4F0]">
        <summary className="min-h-14 cursor-pointer py-4 text-sm font-semibold text-[#0B1220] transition-colors hover:text-[#1338BE]">
          Протокол діагностики МобіМаркет: 13 апаратних вузлів
        </summary>
        <p className="mb-5 text-sm text-[#475569]">
          Перевірка + вимірювання реальної ємності АКБ
        </p>
        <ol className="grid gap-x-6 gap-y-3 pb-6 text-sm text-[#475569] sm:grid-cols-2 lg:grid-cols-3">
          {THIRTEEN_POINT_PROTOCOL.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ol>
      </details>
    </section>
  );
}
