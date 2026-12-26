import { MarketIcon } from "@/components/shop/MarketIcon";
import { contactTime, type repairUpdate } from "@/lib/repair-followup";

export function RepairProgress({
  update,
}: {
  update: ReturnType<typeof repairUpdate>;
}) {
  const { booked, part, next, late, agreement } = update;
  if (!booked && !part && !next && !agreement) return null;
  return (
    <div className="mt-5 space-y-3 rounded-2xl bg-[#EDF1FA] p-4 text-sm leading-snug text-[#0B1220]">
      {booked && (
        <p>
          Заявку отримали. Час візиту або передачу пристрою узгодимо з вами.
        </p>
      )}
      {part && (
        <div className="flex items-center gap-2.5">
          <MarketIcon name="repair" size={21} className="shrink-0" />
          <p className="min-w-0 wrap-anywhere">
            Чекаємо на деталь · <strong>{part}</strong>
          </p>
        </div>
      )}
      {next && (
        <div className="flex items-start gap-2.5">
          <MarketIcon name="call" size={21} className="shrink-0" />
          <p>
            {late ? "Запланований час зв’язку минув" : "Наступний зв’язок"}
            <strong className="block">
              <time dateTime={next}>{contactTime(next)}</time> за Києвом
            </strong>
            {late && "Якщо ми ще не зв’язалися, зателефонуйте в сервіс."}
          </p>
        </div>
      )}
      {agreement && (
        <div className="flex items-center gap-2.5">
          <MarketIcon name="cash" size={21} className="shrink-0" />
          <p>{agreement}</p>
        </div>
      )}
    </div>
  );
}
