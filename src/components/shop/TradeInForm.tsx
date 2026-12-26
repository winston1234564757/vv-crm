"use client";

import {
  equipment,
  yearIssue,
  handoverStates,
  screenStates,
  functionStates,
  repairStates,
  type Equipment,
} from "@/lib/trade-assessment";
import { checkoutKey } from "@/lib/shop-confirmation";
import { MarketIcon } from "./MarketIcon";
import Link from "next/link";
import { useId, useRef, useState, type FormEvent } from "react";
import { StorefrontTaskPage } from "./StorefrontTaskPage";
import { useShopDraft, clearShopDraft } from "./useShopDraft";
import { AnimatePresence, motion } from "framer-motion";
import { IntakePhotos } from "./IntakePhotos";
import { IconCheck, IconSpinner } from "@/components/icons";
import {
  FormErrorBanner,
  focusFirstShopFormError,
  HoneypotInput,
  MessengerSelector,
  normalizePhoneInput,
} from "@/components/shop/StorefrontFormShared";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import type { ExchangeOption } from "@/lib/trade-review";
import { Select } from "@/components/ui/Select";
import { uah } from "@/lib/utils/money";
import { Textarea } from "@/components/ui/Textarea";
import { submitTradeInRequest } from "@/lib/actions/shop";
import { cn } from "@/lib/utils/cn";
import { parseError } from "@/lib/utils/errors";
import {
  parseTradeInInput,
  type TradeInFieldErrors,
} from "@/lib/validation/trade-in";
import type { PreferredMessenger } from "@/types/orders";

type TradeInConditionGrade = "like_new" | "good" | "fair" | "needs_repair";

const CONDITION_GRADE_OPTIONS: ReadonlyArray<{
  value: TradeInConditionGrade;
  label: string;
  hint: string;
}> = [
  { value: "like_new", label: "Як новий", hint: "Без помітних слідів" },
  { value: "good", label: "Хороший", hint: "Мінімальні сліди" },
  { value: "fair", label: "Є сліди", hint: "Потертості чи подряпини" },
  {
    value: "needs_repair",
    label: "Потребує ремонту",
    hint: "Сколи або несправності",
  },
] as const;

function formatTradeInConditionNote(
  conditionGrade: TradeInConditionGrade | "",
  conditionNote: string,
  desiredDeviceText: string,
  buyout: boolean,
): string | null {
  const parts: string[] = [buyout ? "Викуп за гроші" : "Trade-In"];

  if (conditionGrade) {
    const gradeSpec = CONDITION_GRADE_OPTIONS.find(
      (option) => option.value === conditionGrade,
    );
    if (gradeSpec) {
      parts.push(`Стан: ${gradeSpec.label} (${gradeSpec.hint.toLowerCase()})`);
    }
  }

  const cleanDesired = desiredDeviceText.trim();
  if (cleanDesired) {
    parts.push(`Бажаний обмін: ${cleanDesired}`);
  }

  const cleanNote = conditionNote.trim();
  if (cleanNote) {
    parts.push(cleanNote);
  }

  const combined = parts.join("\n").trim();
  return combined.length > 0 ? combined : null;
}

interface SubmittedTradeIn {
  id: string;
  deviceModel: string;
  storage: string | null;
  desiredDeviceText: string | null;
}

function TradeInConfirmationView({
  submission,
}: {
  submission: SubmittedTradeIn;
}) {
  const shortRef = submission.id.slice(0, 8).toUpperCase();

  return (
    <div className="flex flex-col items-center py-2 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-success-subtle text-success">
        <IconCheck size={24} />
      </div>

      <Badge tone="success" className="mt-3 tabular-nums">
        Заявка #{shortRef}
      </Badge>

      <h3 className="mt-3 font-display text-xl font-semibold tracking-tight text-ink">
        Заявку на оцінку прийнято
      </h3>

      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted">
        Зазвичай повідомляємо попередню суму за 15–30 хв у робочий час.
        Остаточну ціну погодимо після огляду в магазині.
      </p>

      <div className="mt-5 w-full rounded-[var(--radius-lg)] border border-border bg-surface p-4 text-left">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-muted">Номер заявки</span>
          <span className="font-display text-sm font-bold text-ink tabular-nums">
            #{shortRef}
          </span>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-3 border-t border-border-subtle pt-2.5">
          <span className="text-xs text-muted">Ваш пристрій</span>
          <span className="text-right text-xs font-semibold text-ink">
            {[submission.deviceModel, submission.storage]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </div>

        {submission.desiredDeviceText && (
          <div className="mt-2.5 flex items-center justify-between gap-3 border-t border-border-subtle pt-2.5">
            <span className="text-xs text-muted">Бажаний обмін</span>
            <span className="text-right text-xs font-medium text-ink">
              {submission.desiredDeviceText}
            </span>
          </div>
        )}

        <div className="mt-2.5 flex items-center justify-between gap-3 border-t border-border-subtle pt-2.5">
          <span className="text-xs text-muted">Код запиту</span>
          <span className="text-[11px] text-muted tabular-nums">
            {submission.id}
          </span>
        </div>
      </div>

      <div className="mt-6 flex w-full justify-center">
        <Link href="/shop" className="mm-btn-pill justify-between px-5 text-sm">
          <span>До магазину</span>
          <span className="mm-btn-pill-arrow" aria-hidden="true">
            ↗
          </span>
        </Link>
      </div>
    </div>
  );
}

const steps = [
  "Ваш пристрій",
  "Стан пристрою",
  "Фото й недоліки",
  "Умови оцінки",
  "Як з вами зв’язатися",
];

function Choices({
  title,
  options,
  selected,
  choose,
}: {
  title: string;
  options: Record<string, string>;
  selected: string;
  choose: (key: string) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-semibold text-[#0B1220]">
        {title}
      </legend>
      <div className="flex flex-wrap gap-2">
        {Object.entries(options).map(([key, label]) => (
          <label
            key={key}
            className={cn(
              "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition-colors focus-within:ring-2 focus-within:ring-[#1338be]",
              key === selected
                ? "border-[#1338BE] bg-[#EFF3FF] text-[#1338BE]"
                : "border-[#DDE4F0] bg-white text-[#364660]",
            )}
          >
            <input
              type="radio"
              name={title}
              checked={key === selected}
              className="sr-only"
              onChange={() => choose(key)}
            />
            {key === selected && <IconCheck size={15} />}
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function TradeInPageForm({
  desiredDeviceId,
  options,
  buyout,
}: {
  options: ExchangeOption[];
  buyout: boolean;
  desiredDeviceId: string | null;
}) {
  const draftScope = buyout
    ? "trade-in:buyout"
    : `trade-in:${desiredDeviceId ?? "custom"}`;
  const formId = useId();
  const conditionGroupLabelId = useId();

  const [category, setCategory] = useShopDraft<Equipment>(
    draftScope,
    "category",
    "phone",
  );
  const laptop = category === "laptop";
  const tablet = category === "tablet";
  const deviceScope = draftScope + ":device:" + category;
  const [processor, setProcessor] = useShopDraft(deviceScope, "processor", "");
  const [ram, setRam] = useShopDraft(deviceScope, "ram", "");
  const [graphics, setGraphics] = useShopDraft(deviceScope, "graphics", "");
  const [display, setDisplay] = useShopDraft(deviceScope, "display", "");
  const [runtime, setRuntime] = useShopDraft(deviceScope, "runtime", "");
  const [inputs, setInputs] = useShopDraft(deviceScope, "inputs", "");

  const [deviceModel, setDeviceModel] = useShopDraft(
    deviceScope,
    "deviceModel",
    "",
  );
  const [deviceStorage, setDeviceStorage] = useShopDraft(
    deviceScope,
    "deviceStorage",
    "",
  );
  const [conditionGrade, setConditionGrade] = useShopDraft<
    TradeInConditionGrade | ""
  >(deviceScope, "conditionGrade", "");
  const [conditionNote, setConditionNote] = useShopDraft(
    deviceScope,
    "conditionNote",
    "",
  );
  const [batteryHealth, setBatteryHealth] = useShopDraft(
    deviceScope,
    "batteryHealth",
    "",
  );
  const [desiredDeviceText, setDesiredDeviceText] = useShopDraft(
    draftScope,
    "desiredDeviceText",
    "",
  );
  const [customerName, setCustomerName] = useShopDraft(
    draftScope,
    "customerName",
    "",
  );
  const [customerPhone, setCustomerPhone] = useShopDraft(
    draftScope,
    "customerPhone",
    "",
  );
  const [preferredMessenger, setPreferredMessenger] = useShopDraft<
    PreferredMessenger | ""
  >(draftScope, "preferredMessenger", "telegram");
  const [messengerContact, setMessengerContact] = useShopDraft(
    draftScope,
    "messengerContact",
    "",
  );
  const [photoUrls, setPhotoUrls] = useShopDraft<string[]>(
    deviceScope,
    "photoUrls",
    [],
  );
  const [current, setCurrent] = useShopDraft(draftScope, "deviceStep", 0);
  const [year, setYear] = useShopDraft(deviceScope, "year", "");
  const [handover, setHandover] = useShopDraft(deviceScope, "eligibility", "");
  const [screen, setScreen] = useShopDraft(deviceScope, "screen", "");
  const [functionality, setFunctionality] = useShopDraft(
    deviceScope,
    "functionality",
    "",
  );
  const [repairs, setRepairs] = useShopDraft(deviceScope, "repairs", "");
  const [kit, setKit] = useShopDraft(deviceScope, "kit", "");
  const [expected, setExpected] = useShopDraft(deviceScope, "expected", "");
  const [chosenId, setChosenId] = useShopDraft(
    draftScope,
    "chosenId",
    desiredDeviceId ?? "",
  );
  const target = options.find((option) => option.id === chosenId);
  const targetLabel = target?.label;
  const unavailable = !!chosenId && !target;
  const requested = buyout
    ? ""
    : (targetLabel ?? desiredDeviceText).slice(0, 100);
  const [website, setWebsite] = useState("");

  const [isUploadingPhotos, setIsUploadingPhotos] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<TradeInFieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<SubmittedTradeIn | null>(null);

  const busy = useRef(false);
  const attempt = useRef<{ digest: string; id: string } | undefined>(undefined);
  const heading = useRef<HTMLHeadingElement>(null);
  const denied = handover === "wet" || handover === "parts";
  const yearError = year.length >= 4 ? yearIssue(category, Number(year)) : null;
  const expectedValid =
    !expected.trim() ||
    (/^\d+$/.test(expected.trim()) && Number(expected) <= 2147483647);
  const step =
    Number.isInteger(current) && current >= 0 && current < steps.length
      ? current
      : 0;

  function jump(to: number) {
    setCurrent(to);
    setSubmitError(null);
    setFieldErrors({});
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: "start" });
    });
  }

  function clearFieldError(field: keyof TradeInFieldErrors) {
    setSubmitError(null);
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || isSubmitting || isUploadingPhotos) return;

    setSubmitError(null);

    if (step === 0) {
      const issue = yearIssue(category, Number(year));
      if (issue) return setSubmitError(issue);
      if (deviceModel.trim().length < 2 || deviceModel.trim().length > 120)
        return setFieldErrors({ device_model: "Вкажіть модель пристрою" });
      if (deviceStorage.trim().length > 50)
        return setFieldErrors({ storage: "Вкажіть обсяг коротше" });
      return jump(1);
    }
    if (step === 1) {
      if (handover !== "eligible")
        return setSubmitError(
          "Уточніть, чи потрапляла волога та чи здаєте пристрій цілком.",
        );
      if (!screen || !functionality || !repairs)
        return setSubmitError(
          "Вкажіть стан екрана, роботу пристрою та історію ремонту.",
        );
      if (
        !laptop &&
        batteryHealth &&
        (!Number.isInteger(Number(batteryHealth)) ||
          Number(batteryHealth) < 1 ||
          Number(batteryHealth) > 100)
      ) {
        return setFieldErrors({
          battery_health: "Вкажіть від 1 до 100 або залиште поле порожнім",
        });
      }
      return jump(2);
    }
    if (step === 2) return jump(3);
    if (step === 3) {
      if (unavailable)
        return setSubmitError(
          "Оберіть інший товар або варіант «Визначуся пізніше».",
        );
      if (!expectedValid)
        return setFieldErrors({
          expected_price: "Вкажіть цілу суму у гривнях",
        });
      return jump(4);
    }
    if (unavailable && step === 4) return jump(3);
    const payload = {
      operation: buyout ? "buyout" : "exchange",
      assessment: {
        category,
        year: Number(year),
        ...(laptop
          ? { laptop: { processor, ram, graphics, display, runtime, inputs } }
          : {}),
        handover,
        grade: conditionGrade || null,
        screen,
        functionality,
        repairs,
        kit,
        target: requested,
      },
      expected_price: expected.trim() ? Number(expected) : null,
      customer_name: customerName,
      customer_phone: normalizePhoneInput(customerPhone),
      device_model: deviceModel,
      storage: deviceStorage,
      condition_note: formatTradeInConditionNote(
        conditionGrade,
        conditionNote,
        target ? "" : requested,
        buyout,
      ),
      battery_health: laptop ? null : batteryHealth,
      desired_device_id: buyout ? null : (target?.id ?? null),
      preferred_messenger: preferredMessenger || null,
      messenger_contact: messengerContact,
      photo_urls: photoUrls,
      website,
    };

    const parsed = parseTradeInInput(payload);
    if (!parsed.success) {
      if (parsed.fieldErrors.assessment || parsed.fieldErrors.battery_health)
        jump(1);
      else if (parsed.fieldErrors.device_model || parsed.fieldErrors.storage)
        jump(0);
      else if (
        parsed.fieldErrors.condition_note ||
        parsed.fieldErrors.photo_urls
      )
        jump(2);
      else if (
        parsed.fieldErrors.expected_price ||
        parsed.fieldErrors.desired_device_id
      )
        jump(3);
      setFieldErrors(parsed.fieldErrors);
      setSubmitError(parsed.error);
      focusFirstShopFormError(formId);
      return;
    }

    setFieldErrors({});
    busy.current = true;
    setIsSubmitting(true);

    try {
      attempt.current = await checkoutKey(draftScope, payload, attempt.current);
      const result = await submitTradeInRequest(payload, attempt.current.id);
      if (!result.success || !result.data) {
        setSubmitError(
          result.error ??
            "Не вдалося надіслати заявку на оцінку. Спробуйте ще раз.",
        );
        return;
      }

      clearShopDraft(draftScope);
      setSubmitted({
        id: result.data.id,
        deviceModel: parsed.data.device_model,
        storage: parsed.data.storage,
        desiredDeviceText: buyout ? null : requested.trim() || null,
      });
    } catch (error) {
      setSubmitError(parseError(error));
    } finally {
      busy.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <StorefrontTaskPage
      backHref="/shop/trade-in"
      backLabel="Про викуп і Trade-In"
      title={
        submitted
          ? "Заявку надіслано"
          : buyout
            ? "Оцінка для викупу"
            : "Оцінка Trade-In"
      }
      subtitle={
        submitted
          ? "Ми вже отримали деталі вашого пристрою"
          : buyout
            ? "Узгодимо суму після огляду й одразу виплатимо гроші в магазині."
            : "Зарахуємо оцінку вашого пристрою в оплату іншого."
      }
      headerBadge={
        submitted ? undefined : (
          <MarketIcon
            name={buyout ? "cash" : "trade"}
            size={28}
            className="text-[#1338BE]"
          />
        )
      }
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {submitted ? (
          <motion.div
            key="trade-in-success"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
          >
            <div className="mm-bezel">
              <div className="mm-bezel-core p-6 sm:p-8">
                <TradeInConfirmationView submission={submitted} />
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.form
            key="trade-in-form"
            id={formId}
            noValidate
            onSubmit={handleSubmit}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="mm-bezel relative"
          >
            <div className="mm-bezel-core space-y-4 p-4 sm:p-7">
              <HoneypotInput value={website} onChange={setWebsite} />
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-[#1338BE]">
                  <span>Крок {step + 1} із 5</span>
                  <span>{buyout ? "Викуп за гроші" : "Trade-In"}</span>
                </div>
                <div
                  className="flex gap-1.5"
                  role="progressbar"
                  aria-label="Оцінка пристрою"
                  aria-valuemin={1}
                  aria-valuemax={5}
                  aria-valuenow={step + 1}
                >
                  {steps.map((name, i) => (
                    <span
                      key={name}
                      className={cn(
                        "h-1.5 flex-1 rounded-full",
                        i < step
                          ? "bg-[#93C901]"
                          : i === step
                            ? "bg-[#1338BE]"
                            : "bg-[#E5EAF3]",
                      )}
                    />
                  ))}
                </div>
                <h2
                  ref={heading}
                  tabIndex={-1}
                  className="scroll-mt-36 font-display text-lg font-bold text-[#0B1220] outline-none"
                >
                  {steps[step]}
                </h2>
              </div>
              {step === 0 && (
                <>
                  {unavailable && (
                    <p role="status" className="text-sm text-amber-800">
                      Вибраний товар недоступний для обміну. Можна вказати інший
                      на четвертому кроці.
                    </p>
                  )}
                  {targetLabel && (
                    <p className="text-sm font-semibold text-[#1338BE]">
                      Обмін на {targetLabel}
                    </p>
                  )}
                  <Choices
                    title="Що оцінюємо?"
                    options={equipment}
                    selected={category}
                    choose={(key) => {
                      setCategory(key as Equipment);
                      setFieldErrors({});
                      setSubmitError(null);
                    }}
                  />
                  <Input
                    label="Рік випуску моделі"
                    name="year"
                    inputMode="numeric"
                    value={year}
                    maxLength={4}
                    required
                    placeholder={
                      category === "laptop" ? "Від 2015 року" : "Від 2020 року"
                    }
                    error={yearError ?? undefined}
                    onChange={(e) => {
                      setYear(e.target.value.replace(/\D/g, ""));
                      setSubmitError(null);
                    }}
                  />
                  {/* Device details */}
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <Input
                      label={
                        laptop
                          ? "Модель ноутбука"
                          : tablet
                            ? "Модель планшета"
                            : "Модель смартфона"
                      }
                      required
                      name="device_model"
                      maxLength={120}
                      value={deviceModel}
                      onChange={(event) => {
                        setDeviceModel(event.target.value);
                        clearFieldError("device_model");
                      }}
                      placeholder={
                        laptop
                          ? "Lenovo ThinkPad T480"
                          : tablet
                            ? "Xiaomi Pad 6"
                            : "Samsung Galaxy S23, Redmi Note 13"
                      }
                      error={fieldErrors.device_model}
                    />

                    {!laptop ? (
                    <Input
                      label="Пам’ять (необов’язково)"
                      name="storage"
                      maxLength={50}
                      value={deviceStorage}
                      onChange={(event) => {
                        setDeviceStorage(event.target.value);
                        clearFieldError("storage");
                      }}
                      placeholder="128 ГБ або 256 ГБ"
                      error={fieldErrors.storage}
                    />
                    ) : (
                      <details className="rounded-2xl border border-[#dce4f1] bg-[#f6f8fc] px-4 sm:col-span-2">
                        <summary className="cursor-pointer py-3 font-bold text-[#1338BE]">Додати характеристики</summary>
                        <p className="mb-3 text-sm text-[#475569]">Ці поля необов’язкові. Вони допоможуть точніше оцінити ноутбук.</p>
                        <div className="grid gap-3 pb-4 sm:grid-cols-2">
                    <Input
                      label="Накопичувач (SSD або HDD)"
                      name="storage"
                      maxLength={50}
                      value={deviceStorage}
                      onChange={(event) => {
                        setDeviceStorage(event.target.value);
                        clearFieldError("storage");
                      }}
                      placeholder="SSD 512 ГБ або HDD 1 ТБ"
                      error={fieldErrors.storage}
                    />
                        <Input
                          label="Процесор"
                          name="processor"
                          placeholder="Intel Core i5-8250U"
                          maxLength={64}
                          value={processor}
                          onChange={(e) => setProcessor(e.target.value)}
                        />
                        <Input
                          label="Оперативна пам’ять"
                          name="ram"
                          placeholder="16 ГБ DDR4"
                          maxLength={64}
                          value={ram}
                          onChange={(e) => setRam(e.target.value)}
                        />
                        <Input
                          label="Відеокарта"
                          name="graphics"
                          placeholder="Intel UHD 620 або GeForce MX150"
                          maxLength={64}
                          value={graphics}
                          onChange={(e) => setGraphics(e.target.value)}
                        />
                        <Input
                          label="Діагональ і роздільна здатність"
                          name="display"
                          placeholder="14″, 1920 × 1080"
                          maxLength={64}
                          value={display}
                          onChange={(e) => setDisplay(e.target.value)}
                        />
                        <p className="text-sm text-[#475569] sm:col-span-2">
                          Якщо не знаєте характеристик, достатньо моделі та
                          року. У Windows процесор і пам’ять можна знайти в
                          налаштуваннях системи в розділі «Про систему».
                        </p>
                        </div>
                      </details>
                    )}
                  </div>
                  <p className="text-xs leading-relaxed text-[#475569]">
                    Після вологи та на запчастини техніку не приймаємо.
                  </p>
                </>
              )}
              {step === 1 && (
                <>
                  <Choices
                    title="Умови приймання"
                    options={handoverStates}
                    selected={handover}
                    choose={(key) => {
                      setHandover(key);
                      setSubmitError(null);
                    }}
                  />
                  {denied ? (
                    <p
                      role="alert"
                      className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950"
                    >
                      {handover === "wet"
                        ? "Після потрапляння вологи пристрій не приймаємо на обмін чи викуп."
                        : "На запчастини техніку не купуємо."}{" "}
                      <Link
                        href="/shop/repair"
                        className="font-semibold underline"
                      >
                        Звернутися до майстра
                      </Link>
                    </p>
                  ) : (
                    <>
                      {/* Condition grade selector */}
                      <div className="w-full">
                        <p
                          id={conditionGroupLabelId}
                          className="mb-1.5 block text-xs font-medium text-muted"
                        >
                          Стан пристрою (необов&apos;язково)
                        </p>
                        <div
                          role="radiogroup"
                          aria-labelledby={conditionGroupLabelId}
                          className="grid grid-cols-2 gap-2 sm:grid-cols-4"
                        >
                          {CONDITION_GRADE_OPTIONS.map((option) => {
                            const selected = conditionGrade === option.value;
                            return (
                              <button
                                key={option.value}
                                type="button"
                                role="radio"
                                aria-checked={selected}
                                onClick={() => {
                                  setConditionGrade(
                                    selected ? "" : option.value,
                                  );
                                  clearFieldError("condition_note");
                                }}
                                className={cn(
                                  "btn-press flex cursor-pointer flex-col items-start rounded-[var(--radius-md)] border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2",
                                  selected
                                    ? "border-accent bg-accent-subtle text-ink"
                                    : "border-border bg-surface text-muted hover:border-border-strong hover:text-ink",
                                )}
                              >
                                <span className="text-xs font-semibold text-ink">
                                  {option.label}
                                </span>
                                <span className="mt-0.5 text-[11px] leading-snug text-muted">
                                  {option.hint}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <Choices
                        title="Екран"
                        options={screenStates}
                        selected={screen}
                        choose={setScreen}
                      />
                      <Choices
                        title="Як працює пристрій?"
                        options={functionStates}
                        selected={functionality}
                        choose={setFunctionality}
                      />
                      <Choices
                        title="Чи був ремонт?"
                        options={repairStates}
                        selected={repairs}
                        choose={setRepairs}
                      />
                      {laptop ? (
                        <>
                          <Input
                            label="Скільки тримає батарея?"
                            name="runtime"
                            placeholder="Близько 3 годин або лише від мережі"
                            maxLength={64}
                            value={runtime}
                            onChange={(e) => setRuntime(e.target.value)}
                          />
                          <Input
                            label="Клавіатура й тачпад"
                            name="inputs"
                            placeholder="Працюють або опишіть проблему"
                            maxLength={64}
                            value={inputs}
                            onChange={(e) => setInputs(e.target.value)}
                          />
                        </>
                      ) : (
                        <Input
                          label="Стан АКБ, % (необов’язково)"
                          type="number"
                          min={1}
                          max={100}
                          step={1}
                          inputMode="numeric"
                          name="battery_health"
                          value={batteryHealth}
                          onChange={(event) => {
                            setBatteryHealth(event.target.value);
                            clearFieldError("battery_health");
                          }}
                          placeholder="Наприклад: 89"
                          hint="Якщо не знаєте, пропустіть це поле"
                          error={fieldErrors.battery_health}
                        />
                      )}
                      <Input
                        label="Що є в комплекті? (необов’язково)"
                        placeholder={
                          laptop
                            ? "Блок живлення, сумка, док-станція"
                            : tablet
                              ? "Зарядка, стилус, клавіатура"
                              : "Коробка, зарядний пристрій"
                        }
                        value={kit}
                        onChange={(e) => setKit(e.target.value)}
                        maxLength={100}
                      />
                    </>
                  )}
                </>
              )}
              {step === 2 && (
                <>
                  <p className="text-sm text-[#475569]">
                    {laptop
                      ? "Покажіть увімкнений екран, клавіатуру, кришку та петлі ноутбука."
                      : "За бажанням покажіть екран, задню панель і сліди використання."}{" "}
                    Уникайте особистих даних та серійних номерів у кадрі.
                  </p>
                  <Textarea
                    label="Стан / коментар (необов'язково)"
                    rows={2}
                    name="condition_note"
                    maxLength={260}
                    value={conditionNote}
                    onChange={(event) => {
                      setConditionNote(event.target.value);
                      clearFieldError("condition_note");
                    }}
                    placeholder={
                      laptop
                        ? "Опишіть стан петель, портів і корпусу, шум або нагрівання"
                        : "Опишіть стан дисплея, корпусу та сліди ремонту"
                    }
                    error={fieldErrors.condition_note}
                  />

                  <IntakePhotos
                    kind="trade"
                    photoUrls={photoUrls}
                    setPhotoUrls={setPhotoUrls}
                    isUploadingPhotos={isUploadingPhotos}
                    setIsUploadingPhotos={setIsUploadingPhotos}
                  />
                </>
              )}
              {step === 3 && (
                <>
                  <div className="rounded-2xl bg-[#EFF3FF] p-4 text-sm leading-relaxed text-[#1338BE]">
                    <strong>
                      {buyout ? "Викуп за гроші" : "Обмін із доплатою"}
                    </strong>
                    <p>
                      {buyout
                        ? "Після огляду й погодження ціни одразу виплачуємо гроші в магазині."
                        : "Після огляду зарахуємо вартість у ціну іншого пристрою."}
                    </p>
                  </div>
                  <Input
                    name="expected_price"
                    label="Бажана сума, грн (необов’язково)"
                    inputMode="numeric"
                    value={expected}
                    placeholder="Суму запропонує менеджер"
                    error={fieldErrors.expected_price}
                    onChange={(e) => {
                      setExpected(e.target.value);
                      clearFieldError("expected_price");
                    }}
                  />
                  {!buyout && (options.length > 0 || unavailable) && (
                    <Select
                      label="На що хочете обміняти?"
                      value={chosenId}
                      onChange={(e) => {
                        setChosenId(e.target.value);
                        clearFieldError("desired_device_id");
                      }}
                      options={[
                        { value: "", label: "Визначуся пізніше" },
                        ...(unavailable
                          ? [
                              {
                                value: chosenId,
                                label: "Обраний товар уже недоступний",
                              },
                            ]
                          : []),
                        ...options.map((item) => ({
                          value: item.id,
                          label: item.label + " · " + uah(item.price),
                        })),
                      ]}
                    />
                  )}
                  {target && (
                    <Link
                      href={"/shop/device/" + target.id}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block py-2 text-sm font-semibold text-[#1338BE]"
                    >
                      {target.label} · {uah(target.price)} ↗
                    </Link>
                  )}
                  {!buyout && !target && (
                    <Input
                      label="Бажаний пристрій на обмін (необов'язково)"
                      name="desired_device_text"
                      maxLength={100}
                      value={desiredDeviceText}
                      onChange={(event) => {
                        setDesiredDeviceText(event.target.value);
                        clearFieldError("condition_note");
                      }}
                      placeholder={
                        laptop
                          ? "Наприклад, ThinkPad або MacBook Air"
                          : "Наприклад, Samsung Galaxy S24 або ноутбук"
                      }
                    />
                  )}
                </>
              )}
              {step === 4 && (
                <>
                  <p className="rounded-2xl bg-[#F3F6FB] p-4 text-sm leading-relaxed text-[#0B1220]">
                    <strong className="block break-words">
                      {deviceModel} · {year}
                    </strong>
                    {buyout ? "Викуп" : "Обмін"} ·{" "}
                    {expected.trim()
                      ? expected + " грн за вашим запитом"
                      : "Очікуємо пропозицію менеджера"}
                    <br />
                    {target && (
                      <>
                        Обрано {target.label} · {uah(target.price)}
                        <br />
                      </>
                    )}
                    Зазвичай відповідаємо за 15–30 хв у робочий час.
                  </p>
                  {/* Customer contact */}
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <Input
                      label="Ваше ім'я"
                      required
                      name="customer_name"
                      value={customerName}
                      onChange={(event) => {
                        setCustomerName(event.target.value);
                        clearFieldError("customer_name");
                      }}
                      placeholder="Олена Коваленко"
                      error={fieldErrors.customer_name}
                      autoComplete="name"
                    />

                    <Input
                      label="Номер телефону"
                      type="tel"
                      required
                      name="customer_phone"
                      value={customerPhone}
                      onChange={(event) => {
                        setCustomerPhone(event.target.value);
                        clearFieldError("customer_phone");
                      }}
                      placeholder="+380 99 123 45 67"
                      error={fieldErrors.customer_phone}
                      autoComplete="tel"
                      inputMode="tel"
                    />
                  </div>

                  <MessengerSelector
                    value={preferredMessenger}
                    onChange={(nextMessenger) => {
                      setPreferredMessenger(nextMessenger);
                      clearFieldError("preferred_messenger");
                    }}
                    error={fieldErrors.preferred_messenger}
                    required={false}
                  />

                  <Input
                    label="Нік у Telegram (@username) або контакт (необов'язково)"
                    name="messenger_contact"
                    autoComplete="off"
                    spellCheck={false}
                    value={messengerContact}
                    onChange={(event) => {
                      setMessengerContact(event.target.value);
                      clearFieldError("messenger_contact");
                    }}
                    placeholder="@username або інший контакт"
                    error={fieldErrors.messenger_contact}
                  />
                </>
              )}
              <FormErrorBanner
                message={
                  submitError ??
                  fieldErrors.website ??
                  fieldErrors.desired_device_id ??
                  null
                }
              />
              <div className="flex items-center gap-3 border-t border-[#E6ECF5] pt-4">
                {step > 0 && (
                  <button
                    type="button"
                    onClick={() => jump(step - 1)}
                    disabled={isSubmitting || isUploadingPhotos}
                    className="min-h-11 px-2 text-sm font-semibold text-[#1338BE]"
                  >
                    Назад
                  </button>
                )}
                <button
                  type="submit"
                  disabled={
                    isSubmitting ||
                    isUploadingPhotos ||
                    (step === 1 && denied) ||
                    (step === 0 && !!yearError)
                  }
                  className="mm-btn-pill ml-auto min-w-0 flex-1 justify-between px-4 text-sm sm:max-w-xs disabled:opacity-50"
                >
                  <span>
                    {isSubmitting
                      ? "Надсилаємо…"
                      : step === 4
                        ? "Надіслати на оцінку"
                        : step === 2 && !photoUrls.length && !conditionNote
                          ? "Пропустити"
                          : "Далі"}
                  </span>
                  <span className="mm-btn-pill-arrow" aria-hidden="true">
                    {isSubmitting ? (
                      <IconSpinner size={14} className="animate-spin" />
                    ) : (
                      "↗"
                    )}
                  </span>
                </button>
              </div>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
    </StorefrontTaskPage>
  );
}

export function TradeInForm({
  desiredDeviceId,
  buyout,
  options,
}: {
  desiredDeviceId: string | null;
  buyout: boolean;
  options: ExchangeOption[];
}) {
  return (
    <TradeInPageForm
      key={buyout ? "buyout" : (desiredDeviceId ?? "trade-in")}
      options={options}
      buyout={buyout}
      desiredDeviceId={desiredDeviceId}
    />
  );
}
