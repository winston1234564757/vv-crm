/**
 * Порівняння українських номерів, записаних по-різному.
 *
 * У базі номери лежать так, як їх набрали: `0982180430`, `+380982180430`,
 * `38 (098) 218-04-30`. Це той самий абонент, але рядки різні, тож пошук по
 * точному збігу його не знаходить — і користувач починає заводити клієнта
 * заново, впираючись в унікальний індекс на телефон.
 *
 * Спільний у всіх записах — хвіст із дев'яти цифр (код оператора + номер).
 * Порівнюємо саме його.
 */
export function phoneKey(phone: string | null | undefined): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  return digits.length >= 9 ? digits.slice(-9) : "";
}

/** Чи вказують два записи на один номер. Порожні ніколи не збігаються. */
export function samePhone(a: string | null | undefined, b: string | null | undefined): boolean {
  const ka = phoneKey(a);
  return ka !== "" && ka === phoneKey(b);
}

/**
 * Форматує український номер у читабельний вигляд `+380 XX XXX XX XX`.
 * Якщо рядок не відповідає 9-значному UA-хвосту — повертає очищений оригінал.
 */
export function formatPhoneUk(phone: string | null | undefined): string {
  const raw = (phone ?? "").trim();
  if (!raw) return "";
  const tail = phoneKey(raw);
  if (tail.length !== 9) return raw;
  return `+380 ${tail.slice(0, 2)} ${tail.slice(2, 5)} ${tail.slice(5, 7)} ${tail.slice(7, 9)}`;
}
