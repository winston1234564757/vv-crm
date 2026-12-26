import { compatibilityModels } from "./shop-models";

// Catalog and autocomplete use this matcher. Compatibility for a specific case or
// screen protector is checked separately by matchesListedModel.
const aliases: Record<string,string> = {
  "редмі":"redmi","редми":"redmi","редмi":"redmi","редміноут":"redmi note","рн":"redmi note",
  "самсунг":"samsung","самсунґ":"samsung","галаксі":"galaxy","галакси":"galaxy",
  "сяомі":"xiaomi","сяоми":"xiaomi","ксіомі":"xiaomi","ксяомі":"xiaomi",
  "поко":"poco","ноут":"note","ноте":"note","нот":"note","про":"pro","плюс":"plus",
  "ультра":"ultra","макс":"max","лайт":"lite","айфон":"iphone","айпад":"ipad",
  "гб":"gb","тб":"tb","вт":"w","тайп":"type","чехол":"чохол","зарядка":"зарядний",
  "телефон":"смартфон","акб":"акумулятор",
};
export function normalizeShopText(raw?:string|null) {
  return (raw??"").normalize("NFKC").toLowerCase()
    .replace(/['’ʼ]/g,"").replace(/\+/g," plus ")
    .replace(/\b(rn|redminote)(?=\d|\b)/g,"redmi note ")
    .replace(/(\p{L})(\d)/gu,"$1 $2").replace(/(\d)(\p{L})/gu,"$1 $2")
    .replace(/(\d) т(?=\s|$)/gu,"$1 t")
    .replace(/\bpromax\b/g,"pro max")
    .replace(/(?:^|[^\p{L}])([асеітм])(?=\s+\d)/gu,(_,letter:string)=>" "+({а:"a",с:"s",е:"e",і:"i",т:"t",м:"m"} as Record<string,string>)[letter])
    .split(/[^\p{L}\p{N}]+/u).filter(Boolean)
    .map(word=>Object.hasOwn(aliases,word)?aliases[word]:word).join(" ");
}

export function matchesShopQuery(query:string, fields:ReadonlyArray<string|null|undefined>) {
  if(!query.trim())return true;
  const tokens=normalizeShopText(query).split(" ").filter(Boolean);
  if(!tokens.length)return false;
  // A suffix belongs to its model number. A stray "t" in Type-C is not a 9T.
  const model = /\b(redmi|poco|iphone) (note )?(\d+)(?: ([a-z]))?\b(?: ([45]) g\b)?/.exec(tokens.join(" "));
  if (model) {
    const [, family, note, index, suffix, network] = model;
    const prefix = family + " " + (note ?? "") + index;
    const end = suffix ? " " + suffix + "\\b" : "(?! [a-z]\\b)";
    const radio = network ? " " + network + " g\\b" : "";
    const pattern = new RegExp("\\b" + prefix + "\\b" + end + radio);
    if (!fields.some(field => pattern.test(normalizeShopText(field)))) return false;
  }
  const words=normalizeShopText(fields.filter(Boolean).join(" ")).split(" ");
  const text=words.join(" ");
  return tokens.every((token,i)=>{
    // Keep A54 apart from S54, and Note 12 apart from 128 GB of storage.
    if (/^[a-z]$/.test(token) && /^\d+$/.test(tokens[i+1]??""))
      return words.some((w,j)=>w===token && words[j+1]===tokens[i+1]);
    if (/^\d+$/.test(token))return words.includes(token);
    if(token==="зарядний" && words.some(w=>w.startsWith("заряд")))return true;
    if(token==="xiaomi" && words.some(w=>w==="redmi"||w==="poco"))return true;
    if(token==="galaxy" && words.includes("samsung"))return true;
    if(token==="samsung" && words.includes("galaxy"))return true;
    if (token==="note" && words.includes("ноутбук"))return true;
    if(token.length===1)return words.includes(token);
    return text.includes(token);
  });
}

/** Keep discovery broad for devices, but do not offer a different variant of a fitted accessory. */
export function matchesAccessoryVariant(query: string, listed?: string | null) {
  if (!listed) return true;
  const canonical = (value: string) => normalizeShopText(value)
    .replace(/\b(?:samsung galaxy|samsung|galaxy) (?=[asmz] \d)/g, "")
    .replace(/\b(?:xiaomi )?redmi /g, "redmi ");
  const variant = /\b(?:(?:redmi(?: note)?|iphone|oneplus|poco(?: [a-z])?|pixel) |[asmz] )\d+(?: [a-z]\b)?(?: (?:pro|max|plus|mini|ultra|lite|fe|neo|se))*(?: [45] g\b)?/;
  const requested = canonical(query).match(variant)?.[0];
  if (!requested) return true;
  const explicitRadio = / [45] g$/.test(requested);
  return compatibilityModels(listed).some(entry => {
    const model = canonical(entry).match(variant)?.[0];
    return model && (explicitRadio ? model : model.replace(/ [45] g$/, "")) === requested;
  });
}
