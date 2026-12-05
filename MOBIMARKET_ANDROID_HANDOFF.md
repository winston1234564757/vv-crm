# MobiMarket Android Engineering & Design Handoff

> **Призначення:** Детальний технічний та візуальний гайд для AI-агента, який розробляє **MobiMarket Care** (відстеження гарантії, сервісний супровід та діагностика пристроїв), на базі реального бойового досвіду створення й деплою **MobiMarket Diag** (`apps/android-diagnostics/`).

---

## 1. Середовище збірки на цьому ПК (Windows)

На цій машині вже розгорнуто все необхідне для локальної збірки APK без Android Studio:

- **JDK 17 (Temurin):** `%LOCALAPPDATA%\Java\jdk-17`
- **Android SDK:** `%LOCALAPPDATA%\Android\Sdk` (`platform-tools`, `platforms;android-35`, `build-tools;35.0.0`)
- **Gradle:** `8.9` (`%LOCALAPPDATA%\Gradle\gradle-8.9`) + wrapper у `apps/android-diagnostics/gradlew.bat`
- **ADB:** `C:\Windows\adb.exe` (та в `platform-tools`)

Команда збірки Release APK (з PowerShell):
```powershell
$env:JAVA_HOME = "$env:LOCALAPPDATA\Java\jdk-17"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
Push-Location "c:\Users\Vitossik\vv-crm\apps\android-diagnostics"
.\gradlew.bat assembleRelease --no-daemon
Pop-Location
```

### Стек і версії (`apps/android-diagnostics/gradle/libs.versions.toml`)
- **AGP:** `8.7.2` | **Kotlin:** `2.0.21` | **Compose BOM:** `2024.10.01`
- **`minSdk = 26`**, **`targetSdk = 35`**, **`compileSdk = 35`**
- **Ключові бібліотеки:**
  - `androidx.navigation:navigation-compose:2.8.4`
  - `androidx.lifecycle:lifecycle-runtime-compose:2.8.7` (`collectAsStateWithLifecycle`)
  - `androidx.camera:*:1.4.0` (`camera-core`, `camera-camera2`, `camera-lifecycle`, `camera-view`)
  - `com.google.zxing:core:3.5.3` (офлайн-сканування QR/штрих-кодів без Google Play Services)
  - `androidx.biometric:biometric:1.1.0`
  - `org.jetbrains.kotlinx:kotlinx-serialization-json:1.7.3`

### R8 та розмір APK
У `app/build.gradle.kts` для `release` обов'язково вмикати:
- `isMinifyEnabled = true`
- `isShrinkResources = true`
- `signingConfig = signingConfigs.getByName("debug")` (якщо немає окремого release keystore, це дозволяє ставити `app-release.apk` напряму по QR без ART debug-гальм).
- **Результат:** розмір APK впав з **18.6 МБ** (`debug`) до **2.0 МБ** (`2 104 071` байт, `release`), а Jetpack Compose працює на повній швидкості без ART debuggable-перевірок.
- **Обов'язково в `proguard-rules.pro`:** зберігати `@Serializable` моделі та їх `$$serializer` класи, інакше R8 виріже серіалізацію `kotlinx.serialization`.

---

## 2. Інтеграція з VV CRM та секрети

- **Продакшен-домен:** `https://mobimarket-ua.vercel.app`
- **Секрети збірки:** `CRM_SERVER_URL` та `CRM_API_KEY` передаються через `local.properties` (у `.gitignore`) у `BuildConfig.DEFAULT_CRM_URL` та `BuildConfig.DEFAULT_API_KEY`, щоб не світити ключ у Git.
- **Бекенд-ендпоінт:** `src/app/api/diagnostics/route.ts` (`POST` та `GET /api/diagnostics`), автентифікація через заголовок `x-diagnostics-key: <DIAGNOSTICS_API_KEY>` (або `Authorization: Bearer ...`, або активна сесія Supabase).
- **Таблиця БД:** `public.device_diagnostics` (міграція `supabase/migrations/20261128170500_device_diagnostics.sql`) з RLS та зв'язками `repair_id -> repairs(id)` і `device_id -> devices(id)`.
- **Адмінка VV CRM:** компонент `src/components/DeviceDiagnosticsCard.tsx` (на TanStack Query) вбудований у `src/components/DeviceDetailView.tsx` (`/admin/devices`).
- **Публічна роздача APK по QR:** файл лежить у `public/downloads/mobimarket-diag.apk` (та дублюється у `public/downloads/vv-diagnostics.apk`), сторінка з QR — `src/app/diagnostics-app/page.tsx` (публічно дозволена в `src/proxy.ts`).
- **Дедуплікація та автофото-звіт:** `GET /api/diagnostics?mode=inventory` віддає список активних телефонів на складі для вибору прямо в апці `MobiMarket Diag`. При відправці `POST /api/diagnostics` апка автоматично рендерить PNG-сертифікат (`certificate_image_base64`), бекенд завантажує його у Supabase Storage (`crm_media/devices/mobimarket-diag-*.png`), додає в `devices.photo_urls` і оновлює існуючий телефон у базі (за `device_id`, `imei` або `serial_number`) без створення дублікатів.

### Критичні обмеження БД `devices` (перевірено на бою):
1. `devices.type` має constraint `devices_type_check`: дозволено **тільки** `('phone', 'tablet', 'laptop', 'watch', 'other')` — **не** `'smartphone'`!
2. `devices.status` має constraint `devices_status_check`: дозволено **тільки** `('in_stock', 'transit', 'sold', 'returned', 'service', 'archived')` — **не** `'diagnosing'`! Якщо пристрій потребує ремонту (`needs_repair: true`), ставити `'service'`.
3. У `kotlinx.serialization.json.Json` **обов'язково** ставити `encodeDefaults = true`, інакше поля зі значеннями за замовчуванням (`createDevice = true`, `appVersion = "1.0.0"`) не потраплять у JSON-запит.

---

## 3. Дизайн-система бренду МобіМаркет (1-в-1 з `/shop`)

> **Важливо:** актуальна палітра вітрини `/shop` і бренду МобіМаркет береться з `src/app/globals.css` та `XDEV/Design/MOBIMARKET_AI_DESIGN_PROMPT.md` (а не зі старого `DESIGN.md` з teal-акцентом).

### Кольорова палітра (`ui/theme/Theme.kt`)
- **Фон сторінки (Ice Blue):** `#F6F8FC`
- **Поверхня карток (Pure White):** `#FFFFFF` з рамкою `1dp` `#DDE4F0` (strong `#C5D1E5`)
- **Вторинна поверхня / чіпи (Soft Ice-Blue Shell):** `#EDF1FA`
- **Основний текст (Midnight Navy):** `#0B1220` | **Вторинний:** `#475569` | **Тьмяний:** `#64748B`
- **Головний акцент (Electric Cobalt Blue):** `#1338BE` (кнопки, посилання, активні таби), hover `#0B5FFF`
- **Темна KPI-плашка (Deep Cobalt Navy Slab):** `#0B1D6B` (elevated `#122B8A`, рамка `rgba(255,255,255,0.14)`, текст `#FFFFFF` / `#C7D6FA`)
- **Енергетичний акцент на темному фоні (Electric Lime):** `#93C901` (прогрес-бари, телеметрія, галочки, бейджі), tint `#F1F8DC`
- **Семантика:** Success `#16A34A`, Warning `#D97706`, Danger `#DC2626`

### Фірмовий логотип `MM`
- Літери **`MM`** без засічок у білій заокругленій капсулі (`#FFFFFF`) з рамкою `#93C901`:
  - Ліва **`M`**: Electric Lime `#93C901`
  - Права **`M`**: Cobalt Blue `#1338BE`
- Слоган бренду: *«Техніка, яка працює на вас • Гарантія 3 місяці»*.

### Критичні правила Compose-верстки (з реальних багів на Samsung SM-A155F)
1. **Статус-бар:** викликати `enableEdgeToEdge(statusBarStyle = SystemBarStyle.light(TRANSPARENT, TRANSPARENT), navigationBarStyle = SystemBarStyle.light(TRANSPARENT, TRANSPARENT))` + `Modifier.safeDrawingPadding()`. Без `SystemBarStyle.light` іконки годинника/батареї стають білими на світлому фоні `#F6F8FC`!
2. **Кнопки в `Row`:** завжди задавати `maxLines = 1, softWrap = false`, компактний `contentPadding` (наприклад `horizontal = 6.dp` для 3 кнопок у рядку) та `Modifier.weight(1f)` для тексту зліва — інакше на вузьких екранах кнопка стискається у вертикальну смужку по 1 літері або переносить останню літеру (`Справни / й`).
3. **Складні сітки на `Canvas`:** замість 60+ вкладених `Box` із `mutableStateListOf` (що гальмують при свайпі) малювати через єдиний `Canvas` + `BooleanArray` із перемальовуванням у фазі Draw.
4. **Повноекранні тести (пікселі / тач):** відкривати на 100% чистому полотні без кнопок та підписів, а панель підтвердження (`Пропуск / Дефект / Справний`) викликати **подвійним тапом** (`detectTapGestures(onDoubleTap = ...)`).

---

## 4. Критичні технічні уроки та підводні камені Android-заліза

Нижче зібрані реальні проблеми, які ми вже знайшли й вирішили під час тестування на реальному телефоні (Android 17 / Samsung One UI):

### 4.1. Запобігання ANR («Додаток не відповідає»)
- **Ніколи** не запускати `AudioRecord.read()`, файловий I/O, `StatFs` або мережеві виклики у `LaunchedEffect` на `Dispatchers.Main`! Усе важке — тільки в `withContext(Dispatchers.IO)`.
- **Мікрофон (`AudioRecord`):** перебирати частоти `44100 → 16000 → 8000` Гц, брати `minBuf.coerceAtLeast(4096)` і перевіряти `recorder.state == AudioRecord.STATE_INITIALIZED` (бо на частині пристроїв `16000 Гц` не ініціалізується).
- **Системні властивості (`getprop`):** не спавнити підпроцеси `Runtime.getRuntime().exec("getprop ...")` на UI-потоці — читати миттєво через рефлексію `android.os.SystemProperties`.
- **`String.format` пастка:** ніколи не писати неекранований `%` у рядку перед `.format(...)` (наприклад `"40% (%02d:%02d)".format(...)`) — це кидає `UnknownFormatConversionException` і миттєвий краш. Завжди форматувати окремо.

### 4.2. Живлення, Вати та Ємність АКБ (Samsung vs AOSP)
- **Пастка одиниць струму (`0.01W`):** за документацією AOSP `BATTERY_PROPERTY_CURRENT_NOW` повертає мікроампери (`µA`), але **багато пристроїв Samsung/MediaTek повертають міліампери (`mA`) напряму**! Якщо бездумно ділити на `1000`, то `4500 mA` перетворюються на `4 mA` (`0.01W`).
  - **Правильна нормалізація:** `if (abs(raw) > 50_000L) raw / 1000.0 else raw.toDouble()` (див. `SystemInfoCollector.normalizeCurrentMa`).
- **Потужність зарядки:** показувати і реальну потужність на АКБ (`V_batt * I_batt` у Ватах, а струм — в Амперах `A`), і узгоджену потужність порту (`max_charging_current * max_charging_voltage` з `ACTION_BATTERY_CHANGED`).
- **Реальна ємність АКБ:**
  1. Найточніше на Samsung: `/sys/class/power_supply/battery/fg_fullcapnom` або `charge_full`.
  2. Універсальний шлях: `CHARGE_COUNTER` (нормалізований `> 50_000 ? /1000 : raw`) ÷ `BATTERY_PROPERTY_CAPACITY` (%), порівняний із `PowerProfile.getBatteryCapacity()` / `charge_full_design`.
  3. Для максимальної точності (як AccuBattery) реалізовано **Foreground Service** (`BatteryCalibrationService` з `foregroundServiceType="specialUse"`), який працює з вимкненим екраном під час циклу `10% → 100%` і зберігає прогрес у `SharedPreferences`.

### 4.3. Стрес-тест CPU та RAM
- Для реального прогріву й навантаження всіх ядер недостатньо простого `sqrt()` у `Dispatchers.Default` — краще запускати виділені `Thread`и (`Thread.MAX_PRIORITY`) зі змішаним навантаженням **FPU (`sin/sqrt`) + `SHA-256` (`MessageDigest`)**.
- **Заповнення RAM:** виділяти 32 МБ `ByteArray` блоки до ~75% `availMem` (залишаючи ~380 МБ резерву, щоб Android LMK не вбив процес), і **обов'язково** торкатися кожної 4KB сторінки (`block[i] = ...`), інакше Linux не закомітить фізичну пам'ять. Звільняти блоки у `finally` та `DisposableEffect.onDispose`.
- Додавати захист від перегріву (автостоп при `>= 48°C` або `PowerManager.THERMAL_STATUS_CRITICAL`).

### 4.4. Камери (`CameraX` + `Camera2`)
- **Причина чорного екрана:** не передавати логічні ID з `CameraManager.cameraIdList` у `Camera2Interop.setPhysicalCameraId()` — на Samsung/MediaTek це ламає бінд!
- **Правильний спосіб перемикання об'єктивів (0.5x / 1x / 3x):** використовувати `CameraSelector.Builder().addCameraFilter { infos -> infos.filter { Camera2CameraInfo.from(it).cameraId == targetId }.ifEmpty { infos } }.build()` з fallback на `DEFAULT_BACK_CAMERA` / `DEFAULT_FRONT_CAMERA`, плюс `PreviewView.ImplementationMode.COMPATIBLE` і обов'язковий `cameraProvider?.unbindAll()` у `DisposableEffect.onDispose`.

### 4.5. Безпека, MDM, Біометрія, IMEI та Зв'язок
- **MDM:** `DevicePolicyManager.activeAdmins` повертає `1` навіть при звичайному `Google Find My Device` або `Samsung FMM`. Для реального MDM перевіряти `dpm.isDeviceOwnerApp(pkg) || dpm.isProfileOwnerApp(pkg)`.
- **Widevine DRM:** читати через `MediaDrm(WIDEVINE_UUID).getPropertyString("securityLevel")` (`L1` = апаратно чистий, `L3` = розблокований bootloader / злетів DRM).
- **Біометрія:** `BiometricPrompt` вимагає `MainActivity : FragmentActivity()` (не `ComponentActivity`). Обов'язково розрізняти `BIOMETRIC_ERROR_NONE_ENROLLED` (сенсор **справний**, просто на скинутому телефоні не додано відбиток) від `BIOMETRIC_ERROR_NO_HARDWARE`.
- **IMEI на Android 10+:** програмно читається лише на API < 29 (`TelephonyManager.imei`). На Android 10+ використовувати офлайн-сканер штрих-коду (`CameraX` + `ZXing`) та кнопку відкриття `Settings.ACTION_DEVICE_INFO_SETTINGS` (на відміну від `*#06#`, у розділі «Про телефон» IMEI можна скопіювати).
- **Перемикачі Wi-Fi / Bluetooth:** `Settings.Panel.ACTION_WIFI` та `BluetoothAdapter.ACTION_REQUEST_ENABLE` завжди обгортати в `runCatching` з fallback на `Settings.ACTION_WIFI_SETTINGS` / `Settings.ACTION_BLUETOOTH_SETTINGS` (на деяких прошивках `Panel` кидає виняток).
- **Мобільний зв'язок:** читати `TelephonyManager.signalStrength` (`CellSignalStrengthLte` → `dBm`, `RSRP`, `RSRQ`, `SNR`) для оцінки не лише рівня, а й стабільності сигналу.

### 4.6. Експорт PNG-сертифіката у Галерею
- `CertificateGenerator.kt` рендерить `1080×1920` `Bitmap` у стилі МобіМаркет (з `MM` капсулою, параметрами АКБ, IMEI, ціною продажу без закупівельної, статусами всіх тестів) і зберігає в `MediaStore.Images.Media.EXTERNAL_CONTENT_URI` (`Pictures/MobiMarket Diagnostics`) — на Android 10+ без жодних runtime-дозволів, для Android 8–9 потрібний `WRITE_EXTERNAL_STORAGE` (`maxSdkVersion="28"`).

---

## 5. Що варто перевикористати та врахувати для **MobiMarket Care**

Оскільки **MobiMarket Care** поєднує **відстеження гарантії клієнтом** + **тестування пристрою**:
1. **Готові модулі для перенесення з `apps/android-diagnostics/`:**
   - `ui/theme/Theme.kt` (ідентична палітра МобіМаркет)
   - `diagnostics/SystemInfoCollector.kt` (нормалізація АКБ/струму, Widevine, Knox/MDM, Root)
   - `diagnostics/BatteryCalibrationService.kt` (фоновий замір АКБ)
   - `ui/screens/BatteryDetailScreen.kt` та `ui/screens/HardwareTestScreens.kt` (перевірені тести без ANR)
2. **Точки інтеграції з VV CRM для гарантії:**
   - У VV CRM вже існують публічні сторінки трекінгу (`/track`, `/track/[token]`, `/shop/repair`) та таблиці `devices` (`warranty_months`, `imei`, `serial_number`, `sold_at` / `sales`), `repairs`, `device_diagnostics`.
   - Для **MobiMarket Care** логічно додати публічний або токенізований ендпоінт на кшталт `GET /api/public/warranty?imei=...` (або по ID замовлення/чека), який повертатиме дату покупки, залишок гарантії (`warranty_months`), історію ремонтів та останній звіт `device_diagnostics` (без чутливих полів на кшталт `cost_price`!).
   - У самому застосунку **MobiMarket Care** можна:
     - Автоматично визначати пристрій (модель, OS, АКБ %) і прив'язувати гарантію по IMEI/QR-коду чека.
     - Показувати живий лічильник гарантії (залишок днів із 3/6/12 місяців), кнопку запису на ремонт/діагностику та вбудовану самоперевірку компонентів перед зверненням у сервіс.
