# Life OS — налаштування та запуск (Фаза 1)

## Env
- `LIFE_OS_EMAIL` — єдиний дозволений email (обовʼязково; без нього вхід заборонено).
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` — уже в `.env.local`.
- Продакшен: ті самі змінні + `LIFE_OS_EMAIL` у Vercel (Production). Після зміни env — redeploy.

## Акаунт
- Реєстрації в UI немає. Користувача створюють у Supabase Dashboard → Authentication → Users → Add user
  (email = `LIFE_OS_EMAIL`, пароль, email confirmed), або Admin API `POST /auth/v1/admin/users` із service-role ключем.
- У Supabase Auth → Settings бажано вимкнути публічну реєстрацію (Signups), щоб ніхто не створював зайвих auth-користувачів
  (навіть створений користувач не отримає доступу до даних без allowlist і RLS).

## Міграція БД
- `npx supabase migration list`
- `npx supabase db push`
- Або вставити `supabase/migrations/20261223200000_life_os_foundation.sql` у Supabase Dashboard → SQL Editor.
- Перевірка: `select tablename, rowsecurity from pg_tables where tablename like 'life_%'` — 14 рядків, усі `true`.
- Системні категорії «Погашення боргів» / «Повернення боргів» створюються сервером при першому `getOrCreateSettings`, не міграцією.

## Веб
- Локально: `npm run dev` (webpack) → `http://localhost:3000/life` → редірект на `/life/login`.
- Білд: `npm run build`; тести: `npm test`.
- PWA: `/life/manifest.webmanifest`, `/life/sw.js` (scope `/life/`); service worker реєструється лише в production-білді.
  Кешуються лише статичні файли (`/_next/static/*`, іконки, маніфест) і лише успішні відповіді; HTML-навігація та API не кешуються.
  Офлайн у вебі показується статична сторінка з кнопкою «Повторити»; офлайн-дані у вебі не зберігаються, запис не підтримується.

## Android
- Проєкт: `apps/life-os`; `local.properties` (не комітити):
  ```
  sdk.dir=C:\\Users\\Vitossik\\AppData\\Local\\Android\\Sdk
  LIFE_OS_URL=https://mobimarket-ua.vercel.app
  ```
- Збірка з `apps/life-os`: `.\gradlew.bat :app:testDebugUnitTest :app:assembleRelease`
- Копія APK: `..\..\public\downloads\life-os.apk` (з `app\build\outputs\apk\release\app-release.apk`).
- APK підписано debug-ключем (особистий сайдлоад). Публічний URL: `/downloads/life-os.apk`.
- Кеш читання (DataStore): `today`, `bootstrap`; офлайн показується останній кеш із банером «Офлайн · дані станом на …»; запис офлайн вимкнено.

## Особливості Фази 1
- Тільки UAH, суми в копійках; «сьогодні» визначає сервер у `life_settings.timezone` (дефолт `Europe/Kyiv`).
- Усі фінансові розрахунки — на сервері (TypeScript); Android/веб не дублюють формули.
