import { readCarePrices } from "@/lib/data-care365";
import { CareOptions } from "./CareOptions";

export async function Care365Prices({id}: {id: string}) {
  return <CareOptions id={id} prices={await readCarePrices(id)} />;
}
