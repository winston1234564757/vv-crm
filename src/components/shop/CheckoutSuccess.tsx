"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { readReceipt, type Receipt } from "@/lib/checkout-receipt";
import { StorefrontTaskPage } from "./StorefrontTaskPage";
import { OrderConfirmationView } from "./StorefrontFormShared";

const subscribe = () => () => {};
export function SavedConfirmation({ receiptKey }: { receiptKey: string }) {
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const receipt = mounted && readReceipt(receiptKey);
  if (receipt) return <CheckoutSuccess receipt={receipt} />;
  return (
    <StorefrontTaskPage title="Підтвердження замовлення" backHref="/shop" backLabel="До магазину">
      {mounted ? <div role="status">
        <p>У цій вкладці немає збереженого підтвердження. Якщо ви вже оформили замовлення, перевірте статус перед повторною покупкою.</p>
        <Link className="mm-btn-pill mt-5" href="/track">Перевірити статус</Link>
      </div> : <p role="status">Відкриваємо підтвердження…</p>}
    </StorefrontTaskPage>
  );
}

export function CheckoutSuccess({receipt}: {receipt: Receipt}) {
  const {order, delivery, payment, free, extended, care} = receipt;
  return (
    <StorefrontTaskPage title="Замовлення прийнято" backHref="/shop" backLabel="До магазину"
      subtitle="Збережіть особисте посилання на статус замовлення">
      <div className="mx-auto max-w-2xl" role="status">
            <div className="mm-bezel">
              <div className="mm-bezel-core p-6 sm:p-8">
                <OrderConfirmationView
                  order={order}
                  title="Що далі?"
                  description={
                    delivery === "berezivka"
                      ? (free
                          ? "Доставка по Березівці безкоштовна. "
                          : "Доставка по Березівці вже входить у суму. ") +
                        (payment === "manager_link"
                          ? "Менеджер узгодить час і надішле посилання для оплати."
                          : "Менеджер узгодить час. Оплатіть готівкою кур’єру при отриманні.")
                      : delivery === "nova_poshta"
                        ? "Менеджер перевірить комплектацію та надішле номер накладної. " +
                          (free
                            ? "Доставку оплачує МобіМаркет."
                            : "Доставку оплачуєте ви за тарифом Нової пошти.") +
                          " Комісія за післяплату окрема."
                        : extended
                          ? "Запит на бронювання отримано. Менеджер підтвердить наявність і зв’яжеться щодо внеску 1 000 грн. Після підтвердження оплати внесок увійде у вартість покупки."
                          : "Менеджер зв’яжеться з вами та підтвердить час видачі. З моменту підтвердження триматимемо товар для вас 24 години."
                  }
                />
                {care && <p className="mt-3 rounded-xl bg-[#eef3ff] p-4 text-sm text-[#0b1d6b]">
                  Care 365+ враховано в сумі. Менеджер підтвердить вибір до видачі. Захист почне діяти від дня отримання.
                </p>}
              </div>
            </div>

      </div>
    </StorefrontTaskPage>
  );
}
