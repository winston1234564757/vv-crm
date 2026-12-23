---
name: life-os-finance
description: Life OS finance invariants — use for ANY Life OS money/date/budget/debt/net-worth logic, migrations, API calculations or tests (money in minor units, halves, timezone, debt schedules, strategies).
---
# Life OS Finance

Джерело істини: `docs/superpowers/specs/2026-12-23-life-os-design.md` (§6 модель, §7 формули, §11 час, §12 тести). Перед зміною фінансової логіки перечитати релевантний підрозділ.

## Інваріанти
- Усі гроші — цілі копійки (`bigint` у БД, `number` ціле в TS, `Long` у Kotlin), поля `*_minor`. Валюта лише UAH. Заборонено floating-point для сум/балансів.
- `parseMoneyToMinor`: вхід «1 234,56»/«1234.56», максимум 2 знаки, відʼємні заборонені → `null`. `formatMinor` → `1 234,56 ₴`. Спільні кейси: `tests/fixtures/life-os/money-cases.json` (читають Vitest і JUnit).
- Округлення відсотків half-up до копійки: `roundHalfUp(x)` (не `Math.round` для відʼємних; тут суми невідʼємні). Місячна ставка `r = interest_rate_bps / 10000 / 12`.
- `today` і межі місяця — у `life_settings.timezone` (дефолт `Europe/Kyiv`), єдине джерело — сервер (`dateInTimeZone`). `timestamptz` — UTC. Тести обовʼязково на перехід дня/місяця Europe/Kyiv (літній/зимовий час).
- Баланс рахунку = `opening_balance_minor` + доходи − витрати − перекази з + перекази на (невидалені транзакції; архівні рахунки враховуються).
- План/факт: тільки `expense`-категорії; факт — сума `expense`-транзакцій у `[month, month+1)`; перекази й доходи не входять. План місяця — сума `planned_minor` по всіх `expense`-категоріях. Перевитрата не блокує транзакції.
- Регулярні: пропущені входження не пропускаються; підтвердження приймає `occurrence_date` + клієнтський `transaction_id` (ідемпотентно: існуючий `transaction_id` повертається без повторного зсуву дати); затиск днів місяця — через `anchor_date`.
- Борги: платіж зменшує залишок на повну суму; ставка лише для графіків/стратегій. Статус не зберігається (обчислюється із залишку). Платіж з `account_id` створює повʼязану транзакцію (системні категорії «Погашення боргів»/«Повернення боргів»), `transaction_id` зберігається; переплата → `OVERPAYMENT`.
- Net worth: історія рахується на вимогу з леджерів + `life_asset_valuations`; `current` — станом на `today`; `series` — на кінець місяців. Без таблиці снімків.
- Системні категорії створюються в `getOrCreateSettings`; їх не можна видаляти/архівувати/перейменовувати/змінювати тип.
- Усі розрахунки — тільки сервер (TS). Клієнти не дублюють формули балансів/бюджету/прогнозу/графіків/стратегій.

## Обовʼязково
- Кожна формула §7 покрита Vitest-тестами (0%, ануїтет, диференційований, мінімум, extra, останній платіж, замалий платіж, `TERM_REQUIRED`, ліміт 600, стратегії snowball/avalanche, rollover, feasible).
- Після змін: `npm test` і `npm run build`; фінансові міграції — лише новим файлом у `supabase/migrations/`.
