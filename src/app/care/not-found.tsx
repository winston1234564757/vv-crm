import Link from "next/link";

export default function CareNotFound() {
  return (
    <main className="mx-auto max-w-lg space-y-4 px-4 py-12">
      <h1 className="font-display text-2xl font-bold text-[#0B1220]">Звіт про ремонт не знайдено</h1>
      <p className="text-sm text-[#475569]">Перевірте посилання від МобіМаркет або відскануйте QR ще раз.</p>
      <Link href="/care" className="inline-flex min-h-11 items-center font-semibold text-[#1338BE] underline">
        Повернутися до Care
      </Link>
    </main>
  );
}
