// The existing store line and opening hours are shared by every public shop surface.
export const SHOP_ADDRESS = "м. Березівка, пров. Шевченка, 2";
export const SHOP_ROUTE = "https://www.google.com/maps/dir//МобіМаркет,+Березівка,+Одеська+область/@47.2009654,30.9065203,17z/data=!4m7!1m0!1m5!1m1!1s0x40cf45409e67f247:0xf66d79ac16968272!2m2!1d30.9065203!2d47.2009654";
export const SHOP_PHONE = "+380 96 795 34 88";
export const SHOP_HOURS = "Пн – Сб 09:00–18:00 · Нд — вихідний";

export function publicStorePhone(input: string) {
  const digits = input.replace(/\D/g, "");
  if (!/^(?:38)?0\d{9}$/.test(digits) || /(\d)\1{8}$/.test(digits))
    return SHOP_PHONE;
  return input.trim();
}

export function publicStoreAddress(input: string) {
  const address = input.trim();
  if (/хрещатик[\s,]+1\s*$/iu.test(address) && /київ/iu.test(address))
    return "";
  if (/березівка/iu.test(address) && /шевченка[ ,]+[24]$/iu.test(address)) return SHOP_ADDRESS;
  return address;
}

export function supportTelegram() {
  const url = process.env.NEXT_PUBLIC_SUPPORT_TELEGRAM_URL?.trim();
  return url && /^https:\/\/t\.me\/[\w]{4,32}\/?$/.test(url) ? url : null;
}

export function storeSupportLinks(phone: string) {
  return { telHref: "tel:" + publicStorePhone(phone).replace(/[^\d+]/g, ""), tgHref: supportTelegram() };
}
