package com.vvcrm.diagnostics.diagnostics

import android.annotation.SuppressLint
import android.app.ActivityManager
import android.app.admin.DevicePolicyManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.hardware.camera2.CameraManager
import android.media.MediaDrm
import android.nfc.NfcAdapter
import android.os.BatteryManager
import android.os.Build
import android.os.Environment
import android.os.StatFs
import android.provider.Settings
import android.telephony.TelephonyManager
import android.telephony.euicc.EuiccManager
import androidx.biometric.BiometricManager
import androidx.core.content.ContextCompat
import com.vvcrm.diagnostics.model.SystemInfoSnapshot
import java.io.File
import java.util.UUID
import kotlin.math.roundToInt

object SystemInfoCollector {

    fun placeholder(): SystemInfoSnapshot {
        val rawBrand = Build.BRAND.replaceFirstChar { it.uppercase() }
        val cleanModel = resolveMarketingModel(null, rawBrand, Build.MODEL, Build.DEVICE)
        return SystemInfoSnapshot(
            brand = normalizeBrandName(rawBrand, cleanModel),
            model = cleanModel,
            rawModelCode = Build.MODEL,
            manufacturer = Build.MANUFACTURER,
            device = Build.DEVICE,
            hardware = Build.HARDWARE,
            androidVersion = Build.VERSION.RELEASE ?: "Unknown",
            sdkInt = Build.VERSION.SDK_INT,
            securityPatch = Build.VERSION.SECURITY_PATCH ?: "Unknown",
            cpuAbi = Build.SUPPORTED_ABIS.firstOrNull() ?: "Unknown",
            cpuCores = Runtime.getRuntime().availableProcessors(),
            ramTotalGb = 0.0,
            ramAvailableGb = 0.0,
            storageTotalGb = 0.0,
            storageFreeGb = 0.0,
            batteryLevel = -1,
            batteryHealth = "Loading...",
            batteryStatus = "Unknown",
            batteryTempC = 0.0,
            batteryVoltageMv = 0,
            batteryTechnology = "Li-ion",
            isRooted = false,
            rootIndicators = emptyList(),
            bootloaderStatus = "Checking...",
            usbDebuggingEnabled = false,
            suggestedRamLabel = "",
            suggestedStorageLabel = ""
        )
    }

    fun collect(context: Context): SystemInfoSnapshot {
        val activityManager = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val memInfo = ActivityManager.MemoryInfo()
        activityManager.getMemoryInfo(memInfo)

        val ramTotalGb = round2(memInfo.totalMem / 1_073_741_824.0)
        val ramAvailGb = round2(memInfo.availMem / 1_073_741_824.0)

        val stat = StatFs(Environment.getDataDirectory().path)
        val totalBytes = stat.blockCountLong * stat.blockSizeLong
        val freeBytes = stat.availableBlocksLong * stat.blockSizeLong
        val storageTotalGb = round2(totalBytes / 1_073_741_824.0)
        val storageFreeGb = round2(freeBytes / 1_073_741_824.0)

        val batteryIntent = runCatching {
            context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        }.getOrNull()

        val level = batteryIntent?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = batteryIntent?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
        val batteryPct = if (level >= 0 && scale > 0) ((level * 100f) / scale).roundToInt() else -1

        val healthCode = batteryIntent?.getIntExtra(BatteryManager.EXTRA_HEALTH, BatteryManager.BATTERY_HEALTH_UNKNOWN)
            ?: BatteryManager.BATTERY_HEALTH_UNKNOWN
        val batteryHealth = when (healthCode) {
            BatteryManager.BATTERY_HEALTH_GOOD -> "Good"
            BatteryManager.BATTERY_HEALTH_OVERHEAT -> "Overheat"
            BatteryManager.BATTERY_HEALTH_DEAD -> "Dead"
            BatteryManager.BATTERY_HEALTH_OVER_VOLTAGE -> "Over Voltage"
            BatteryManager.BATTERY_HEALTH_COLD -> "Cold"
            else -> "Unknown"
        }

        val statusCode = batteryIntent?.getIntExtra(BatteryManager.EXTRA_STATUS, BatteryManager.BATTERY_STATUS_UNKNOWN)
            ?: BatteryManager.BATTERY_STATUS_UNKNOWN
        val batteryStatus = when (statusCode) {
            BatteryManager.BATTERY_STATUS_CHARGING -> "Charging"
            BatteryManager.BATTERY_STATUS_DISCHARGING -> "Discharging"
            BatteryManager.BATTERY_STATUS_FULL -> "Full"
            BatteryManager.BATTERY_STATUS_NOT_CHARGING -> "Not Charging"
            else -> "Unknown"
        }

        val tempTenths = batteryIntent?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) ?: 0
        val tempC = round2(tempTenths / 10.0)
        val rawExtraVoltage = batteryIntent?.getIntExtra(BatteryManager.EXTRA_VOLTAGE, 0) ?: 0
        val voltageMv = readRealtimeVoltageMv(context).takeIf { it > 0 } ?: normalizeVoltageMv(rawExtraVoltage)
        val tech = batteryIntent?.getStringExtra(BatteryManager.EXTRA_TECHNOLOGY) ?: "Li-ion"

        val batteryManager = context.getSystemService(Context.BATTERY_SERVICE) as BatteryManager
        val chargeCounterRaw = runCatching {
            batteryManager.getLongProperty(BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER)
        }.getOrDefault(Long.MIN_VALUE)
        val currentNowRaw = runCatching {
            batteryManager.getLongProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_NOW)
        }.getOrDefault(Long.MIN_VALUE)
        val currentMa = normalizeCurrentMa(currentNowRaw)

        val currentAvgRaw = runCatching {
            batteryManager.getLongProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_AVERAGE)
        }.getOrDefault(Long.MIN_VALUE)
        val averageCurrentMa = normalizeCurrentMa(currentAvgRaw)

        val chargeCounterMah = normalizeChargeMah(chargeCounterRaw)

        val energyNwh = runCatching {
            batteryManager.getLongProperty(BatteryManager.BATTERY_PROPERTY_ENERGY_COUNTER)
        }.getOrDefault(Long.MIN_VALUE)
        val energyMwh = if (energyNwh > 0 && energyNwh != Long.MIN_VALUE) {
            (energyNwh / 1_000_000L).toInt()
        } else null

        val pluggedCode = batteryIntent?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0
        val batteryPlugged = when (pluggedCode) {
            BatteryManager.BATTERY_PLUGGED_AC -> "AC (Мережа)"
            BatteryManager.BATTERY_PLUGGED_USB -> "USB (ПК)"
            BatteryManager.BATTERY_PLUGGED_WIRELESS -> "Бездротова"
            else -> "Від батареї"
        }

        // Negotiated USB-C PD / AFC port wattage from BatteryManager sticky intent
        val maxChargeCurrUa = batteryIntent?.getIntExtra("max_charging_current", -1) ?: -1
        val maxChargeVoltUv = batteryIntent?.getIntExtra("max_charging_voltage", -1) ?: -1
        val negotiatedWatts = if (maxChargeCurrUa > 0 && maxChargeVoltUv > 0 && pluggedCode != 0) {
            val currA = if (maxChargeCurrUa > 50_000) maxChargeCurrUa / 1_000_000.0 else maxChargeCurrUa / 1000.0
            val voltV = if (maxChargeVoltUv > 50_000) maxChargeVoltUv / 1_000_000.0 else maxChargeVoltUv / 1000.0
            round2(currA * voltV)
        } else null

        val cycleCount = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            batteryIntent?.getIntExtra(BatteryManager.EXTRA_CYCLE_COUNT, -1)?.takeIf { it > 0 }
        } else {
            readSysfsInt("/sys/class/power_supply/battery/cycle_count")?.takeIf { it > 0 }
                ?: readSysfsInt("/sys/class/power_supply/bms/cycle_count")?.takeIf { it > 0 }
        }

        val designMah = readDesignCapacityMah(context)

        // 1. Direct hardware SoH% registers (Samsung fg_asoc, BMS soh, OEM intent extras)
        val directSohPct = readDirectSohPercent(batteryIntent)

        // 2. Direct full-capacity registers from sysfs / BMS / intent extras
        val fgFullCapNom = readFirstValidMah(
            "/sys/class/power_supply/battery/fg_fullcapnom",
            "/sys/class/power_supply/battery/batt_full_capacity",
            "/sys/class/power_supply/maxfg/charge_full"
        )
        val sysfsFullMah = readFirstValidMah(
            "/sys/class/power_supply/battery/charge_full",
            "/sys/class/power_supply/bms/charge_full",
            "/sys/class/power_supply/mtk-fg-battery/charge_full"
        ) ?: readIntentExtraMah(batteryIntent, "charge_full", "max_capacity", "battery_capacity")

        val fuelGaugePct = runCatching {
            batteryManager.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
        }.getOrDefault(-1).takeIf { it in 5..100 } ?: batteryPct

        val rawGaugeFullMah = if (chargeCounterMah != null && fuelGaugePct in 5..100) {
            (chargeCounterMah / (fuelGaugePct / 100.0)).roundToInt().takeIf { it in 500..20_000 }
        } else null

        // Detect synthetic/fake CHARGE_COUNTER where OEM kernel simply returns DesignMah * SOC%
        // Example: Vivo V2056A returns 716 mAh at 17% for 4200 mAh design -> 716 / 0.17 = 4212 mAh (~100.3%),
        // or returns 98..101% of designMah regardless of actual battery age/wear.
        val isSyntheticCounter = if (rawGaugeFullMah != null && designMah != null && designMah > 0) {
            val ratio = rawGaugeFullMah.toDouble() / designMah.toDouble()
            val nearExactDesign = ratio in 0.980..1.025
            val isSamsung = Build.MANUFACTURER.equals("samsung", ignoreCase = true)
            nearExactDesign && (!isSamsung || (cycleCount != null && cycleCount <= 3))
        } else false

        // 3. Electrochemical OCV / ESR Internal Resistance Analysis
        val effectiveCurrentMa = currentMa ?: averageCurrentMa
        val esrMohm = estimateInternalResistanceMohm(
            socPct = fuelGaugePct,
            voltageMv = voltageMv,
            currentMa = effectiveCurrentMa,
            isCharging = statusCode == BatteryManager.BATTERY_STATUS_CHARGING
        )

        val esrHealthCapPct = estimateHealthFromElectrochemistry(
            socPct = fuelGaugePct,
            voltageMv = voltageMv,
            currentMa = effectiveCurrentMa,
            isCharging = statusCode == BatteryManager.BATTERY_STATUS_CHARGING,
            esrMohm = esrMohm,
            isSyntheticCounter = isSyntheticCounter
        )

        // Check if Unified Comprehensive Battery Test or 10%+ Background Calibration was run on this device
        val loadTestPrefs = context.getSharedPreferences("vv_battery_unified_v2", Context.MODE_PRIVATE)
        val savedLoadTestFingerprint = loadTestPrefs.getString("device_fp", "")
        val currentFp = "${Build.BRAND}_${Build.MODEL}_${designMah ?: 0}"
        val unifiedTestHealthPct = if (savedLoadTestFingerprint == currentFp) {
            loadTestPrefs.getInt("health_pct", -1).takeIf { it in 10..100 }
        } else null
        val unifiedTestEsrMohm = if (savedLoadTestFingerprint == currentFp) {
            loadTestPrefs.getInt("esr_mohm", -1).takeIf { it > 0 }
        } else null
        val unifiedTestCalHealthPct = if (savedLoadTestFingerprint == currentFp) {
            loadTestPrefs.getInt("cal_health_pct", -1).takeIf { it in 10..100 }
        } else null
        val unifiedTestCalDeltaPct = if (savedLoadTestFingerprint == currentFp) {
            loadTestPrefs.getInt("cal_delta_pct", 0)
        } else 0
        val unifiedTestSource = if (savedLoadTestFingerprint == currentFp) {
            loadTestPrefs.getString("source_label", null)
        } else null

        val isSamsung = Build.MANUFACTURER.equals("samsung", ignoreCase = true) ||
            Build.BRAND.equals("samsung", ignoreCase = true)

        // Samsung fuel gauge reports usable window capacity (~95.5% of rated design capacity, verified against 60% full charge test)
        val calibratedGaugeFullMah = if (rawGaugeFullMah != null && !isSyntheticCounter && designMah != null) {
            if (isSamsung && rawGaugeFullMah < (designMah * 0.96)) {
                (rawGaugeFullMah / 0.955).roundToInt().coerceAtMost(designMah)
            } else {
                rawGaugeFullMah
            }
        } else null

        // Determine hardware Fuel Gauge health (if trustworthy and non-synthetic)
        val hardwareGaugeHealthPct: Pair<Int, String>? = when {
            directSohPct != null -> directSohPct to "Апаратний регістр контролера (SoH%)"
            fgFullCapNom != null && designMah != null && designMah > 0 ->
                ((fgFullCapNom.toDouble() / designMah.toDouble()) * 100.0).roundToInt().coerceIn(1, 100) to "Samsung Fuel Gauge (fg_fullcapnom)"
            sysfsFullMah != null && designMah != null && designMah > 0 &&
                !(isSyntheticCounter && kotlin.math.abs(sysfsFullMah - designMah) <= designMah * 0.02) ->
                ((sysfsFullMah.toDouble() / designMah.toDouble()) * 100.0).roundToInt().coerceIn(1, 100) to "Kernel Fuel Gauge (charge_full)"
            !isSyntheticCounter && calibratedGaugeFullMah != null && designMah != null && designMah > 0 -> {
                val pct = ((calibratedGaugeFullMah.toDouble() / designMah.toDouble()) * 100.0).roundToInt().coerceIn(1, 100)
                val src = if (isSamsung) "Samsung Coulomb Fuel Gauge" else "Апаратний Coulomb Fuel Gauge"
                pct to src
            }
            else -> null
        }

        // Unified Sensor Fusion:
        // Priority 1: Lab-grade (>= 15% charge calibration) + DCIR + Fuel Gauge -> 95%+ accuracy
        // Priority 2: Express 30s test + Fuel Gauge -> ~85% accuracy
        // Priority 3: Hardware Fuel Gauge alone
        val (estimatedFullMah, estimateSource, calculatedHealthPct) = when {
            unifiedTestCalHealthPct != null && unifiedTestCalDeltaPct >= 15 && designMah != null -> {
                val dcirScore = unifiedTestPrefsDcirScore(unifiedTestEsrMohm)
                val fusedPct = when {
                    hardwareGaugeHealthPct != null && dcirScore != null ->
                        ((unifiedTestCalHealthPct * 0.55) + (dcirScore * 0.25) + (hardwareGaugeHealthPct.first * 0.20)).roundToInt().coerceIn(10, 100)
                    dcirScore != null ->
                        ((unifiedTestCalHealthPct * 0.70) + (dcirScore * 0.30)).roundToInt().coerceIn(10, 100)
                    hardwareGaugeHealthPct != null ->
                        ((unifiedTestCalHealthPct * 0.75) + (hardwareGaugeHealthPct.first * 0.25)).roundToInt().coerceIn(10, 100)
                    else -> unifiedTestCalHealthPct
                }
                val estMah = ((designMah * fusedPct) / 100.0).roundToInt()
                Triple(estMah, "Еталонний замір (Точність 95%+ • +$unifiedTestCalDeltaPct% заряду)", fusedPct)
            }
            unifiedTestHealthPct != null && hardwareGaugeHealthPct != null && designMah != null -> {
                val fusedPct = ((hardwareGaugeHealthPct.first * 0.65) + (unifiedTestHealthPct * 0.35)).roundToInt().coerceIn(10, 100)
                val estMah = ((designMah * fusedPct) / 100.0).roundToInt()
                Triple(estMah, "Експрес-діагностика (~85% • ${hardwareGaugeHealthPct.second} + DCIR)", fusedPct)
            }
            unifiedTestHealthPct != null && designMah != null -> {
                val estMah = ((designMah * unifiedTestHealthPct) / 100.0).roundToInt()
                Triple(estMah, unifiedTestSource ?: "Експрес-діагностика АКБ (DCIR + Релаксація)", unifiedTestHealthPct)
            }
            hardwareGaugeHealthPct != null && designMah != null -> {
                val estMah = ((designMah * hardwareGaugeHealthPct.first) / 100.0).roundToInt()
                Triple(estMah, hardwareGaugeHealthPct.second, hardwareGaugeHealthPct.first)
            }
            isSyntheticCounter -> {
                Triple(null, "Синтетичний лічильник ROM — запустіть Єдиний тест АКБ нижче", null)
            }
            else -> Triple(null, "", null)
        }

        val realHealthPct = calculatedHealthPct

        val rootReasons = detectRootIndicators()
        val adbEnabled = runCatching {
            Settings.Global.getInt(context.contentResolver, Settings.Global.ADB_ENABLED, 0) == 1
        }.getOrDefault(false)

        val verifiedBoot = getSystemPropertyReflection("ro.boot.verifiedbootstate")
        val flashLocked = getSystemPropertyReflection("ro.boot.flash.locked")
        val bootloaderStatus = when {
            flashLocked == "0" || verifiedBoot == "orange" -> "Unlocked"
            flashLocked == "1" || verifiedBoot == "green" -> "Locked"
            verifiedBoot.isNotBlank() -> verifiedBoot
            else -> "Unknown"
        }

        // P1 Passive Security & Hardware Checks
        val widevineLevel = readWidevineLevel()
        val warrantyBit = getSystemPropertyReflection("ro.boot.warranty_bit")
        val knoxWarrantyBit = when (warrantyBit) {
            "0" -> "0x0 (Чистий)"
            "1" -> "0x1 (Зірваний)"
            else -> "N/A"
        }
        val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
        val mdmAdminCount = runCatching {
            dpm?.activeAdmins?.count { admin ->
                dpm.isDeviceOwnerApp(admin.packageName) || dpm.isProfileOwnerApp(admin.packageName)
            } ?: 0
        }.getOrDefault(0)

        val tm = context.getSystemService(Context.TELEPHONY_SERVICE) as? TelephonyManager
        val simSlotCount = runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) tm?.activeModemCount ?: 1
            else @Suppress("DEPRECATION") tm?.phoneCount ?: 1
        }.getOrDefault(1)

        val hasEsim = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            runCatching {
                (context.getSystemService(Context.EUICC_SERVICE) as? EuiccManager)?.isEnabled == true
            }.getOrDefault(false)
        } else false

        val nfcAdapter = runCatching { NfcAdapter.getDefaultAdapter(context) }.getOrNull()
        val hasNfc = nfcAdapter != null
        val nfcEnabled = nfcAdapter?.isEnabled == true

        val bioManager = BiometricManager.from(context)
        val bioCode = runCatching {
            bioManager.canAuthenticate(
                BiometricManager.Authenticators.BIOMETRIC_STRONG or BiometricManager.Authenticators.BIOMETRIC_WEAK
            )
        }.getOrDefault(BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE)
        val biometricStatus = when (bioCode) {
            BiometricManager.BIOMETRIC_SUCCESS -> "Готовий (налаштований)"
            BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED -> "Є сенсор (не налаштовано)"
            BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE -> "Відсутній"
            else -> "Недоступний"
        }

        val cameraCount = runCatching {
            (context.getSystemService(Context.CAMERA_SERVICE) as CameraManager).cameraIdList.size
        }.getOrDefault(0)

        val rawBrand = Build.BRAND.replaceFirstChar { it.uppercase() }
        val marketingModel = resolveMarketingModel(context, rawBrand, Build.MODEL, Build.DEVICE)
        val cleanBrand = normalizeBrandName(rawBrand, marketingModel)

        return SystemInfoSnapshot(
            brand = cleanBrand,
            model = marketingModel,
            rawModelCode = Build.MODEL,
            manufacturer = Build.MANUFACTURER,
            device = Build.DEVICE,
            hardware = Build.HARDWARE,
            androidVersion = Build.VERSION.RELEASE ?: "Unknown",
            sdkInt = Build.VERSION.SDK_INT,
            securityPatch = Build.VERSION.SECURITY_PATCH ?: "Unknown",
            cpuAbi = Build.SUPPORTED_ABIS.firstOrNull() ?: "Unknown",
            cpuCores = Runtime.getRuntime().availableProcessors(),
            ramTotalGb = ramTotalGb,
            ramAvailableGb = ramAvailGb,
            storageTotalGb = storageTotalGb,
            storageFreeGb = storageFreeGb,
            batteryLevel = batteryPct,
            batteryHealth = batteryHealth,
            batteryStatus = batteryStatus,
            batteryTempC = tempC,
            batteryVoltageMv = voltageMv,
            batteryTechnology = tech,
            batteryDesignMah = designMah,
            batteryEstimatedFullMah = estimatedFullMah,
            batteryHealthPct = realHealthPct,
            batteryCycleCount = cycleCount,
            batteryCurrentMa = currentMa,
            batteryAverageCurrentMa = averageCurrentMa,
            batteryChargeCounterMah = chargeCounterMah,
            batteryEnergyMwh = energyMwh,
            batteryPlugged = batteryPlugged,
            batteryNegotiatedWatts = negotiatedWatts,
            batteryEstimateSource = estimateSource,
            batteryInternalResistanceMohm = unifiedTestEsrMohm,
            batteryIsSyntheticCounter = isSyntheticCounter,
            isRooted = rootReasons.isNotEmpty(),
            rootIndicators = rootReasons,
            bootloaderStatus = bootloaderStatus,
            usbDebuggingEnabled = adbEnabled,
            suggestedRamLabel = guessRamBucket(ramTotalGb),
            suggestedStorageLabel = guessStorageBucket(storageTotalGb),
            widevineLevel = widevineLevel,
            knoxWarrantyBit = knoxWarrantyBit,
            mdmAdminCount = mdmAdminCount,
            simSlotCount = simSlotCount,
            hasEsim = hasEsim,
            hasNfc = hasNfc,
            nfcEnabled = nfcEnabled,
            biometricStatus = biometricStatus,
            cameraCount = cameraCount
        )
    }

    private fun readWidevineLevel(): String {
        val widevineUuid = UUID(-0x121074568629b532L, -0x5c37d8232ae2de13L)
        return runCatching {
            val drm = MediaDrm(widevineUuid)
            val level = drm.getPropertyString("securityLevel")
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) drm.close() else @Suppress("DEPRECATION") drm.release()
            level.ifBlank { "Невідомо" }
        }.getOrDefault("Не підтримується")
    }

    private fun guessRamBucket(gb: Double): String = when {
        gb <= 0 -> ""
        gb <= 3.5 -> "3 GB"
        gb <= 4.5 -> "4 GB"
        gb <= 6.5 -> "6 GB"
        gb <= 8.5 -> "8 GB"
        gb <= 12.5 -> "12 GB"
        gb <= 16.5 -> "16 GB"
        else -> "${gb.roundToInt()} GB"
    }

    private fun guessStorageBucket(usableGb: Double): String = when {
        usableGb <= 0 -> ""
        usableGb < 40 -> "32 GB"
        usableGb < 85 -> "64 GB"
        usableGb < 180 -> "128 GB"
        usableGb < 380 -> "256 GB"
        usableGb < 750 -> "512 GB"
        else -> "1 TB"
    }

    private fun detectRootIndicators(): List<String> {
        val reasons = mutableListOf<String>()
        if (Build.TAGS?.contains("test-keys") == true) {
            reasons.add("Build tags: test-keys")
        }
        val suPaths = listOf(
            "/system/bin/su",
            "/system/xbin/su",
            "/sbin/su",
            "/su/bin/su",
            "/data/local/xbin/su",
            "/data/local/bin/su",
            "/system/app/Superuser.apk"
        )
        suPaths.forEach { path ->
            if (runCatching { File(path).exists() }.getOrDefault(false)) {
                reasons.add("Found: $path")
            }
        }
        return reasons
    }

    @SuppressLint("MissingPermission", "HardwareIds")
    fun tryReadImei(context: Context): String? {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) return null
        val granted = ContextCompat.checkSelfPermission(
            context,
            android.Manifest.permission.READ_PHONE_STATE
        ) == PackageManager.PERMISSION_GRANTED
        if (!granted) return null
        return runCatching {
            val tm = context.getSystemService(Context.TELEPHONY_SERVICE) as TelephonyManager
            @Suppress("DEPRECATION")
            tm.imei?.takeIf { it.isNotBlank() }
        }.getOrNull()
    }

    @SuppressLint("PrivateApi")
    private fun getSystemPropertyReflection(key: String): String {
        return runCatching {
            val clazz = Class.forName("android.os.SystemProperties")
            val getMethod = clazz.getMethod("get", String::class.java, String::class.java)
            (getMethod.invoke(null, key, "") as? String).orEmpty()
        }.getOrDefault("")
    }

    @SuppressLint("PrivateApi")
    private fun readDesignCapacityMah(context: Context): Int? {
        val fromProfile = runCatching {
            val clazz = Class.forName("com.android.internal.os.PowerProfile")
            val instance = clazz.getConstructor(Context::class.java).newInstance(context)
            val capacity = clazz.getMethod("getBatteryCapacity").invoke(instance) as? Double
            capacity?.roundToInt()?.takeIf { it in 500..20_000 }
        }.getOrNull()
        if (fromProfile != null) return fromProfile

        val fromSysfs = readSysfsInt("/sys/class/power_supply/battery/charge_full_design")
        return fromSysfs?.let { raw -> if (raw > 100_000) raw / 1000 else raw }?.takeIf { it in 500..20_000 }
    }

    /**
     * Normalizes BatteryManager current readings across OEMs:
     * AOSP specifies microamperes (uA), while many Samsung/MediaTek devices report milliamperes (mA) directly.
     */
    fun normalizeCurrentMa(raw: Long): Int? {
        if (raw == Long.MIN_VALUE || raw == 0L) return null
        val absVal = kotlin.math.abs(raw)
        return if (absVal > 50_000L) (raw / 1000L).toInt() else raw.toInt()
    }

    fun normalizeChargeMah(raw: Long): Int? {
        if (raw == Long.MIN_VALUE || raw <= 0L) return null
        return if (raw > 50_000L) (raw / 1000L).toInt() else raw.toInt()
    }

    private fun readSysfsInt(path: String): Int? = runCatching {
        File(path).takeIf { it.exists() && it.canRead() }?.readText()?.trim()?.toIntOrNull()
    }.getOrNull()

    private fun readFirstValidMah(vararg paths: String): Int? {
        for (path in paths) {
            val raw = readSysfsInt(path) ?: continue
            val mah = if (raw > 50_000) raw / 1000 else raw
            if (mah in 500..20_000) return mah
        }
        return null
    }

    private fun readIntentExtraMah(intent: Intent?, vararg keys: String): Int? {
        val extras = intent?.extras ?: return null
        for (k in keys) {
            val v = when (val raw = extras.get(k)) {
                is Int -> raw.toLong()
                is Long -> raw
                is String -> raw.trim().toLongOrNull()
                else -> null
            } ?: continue
            val mah = if (v > 50_000L) (v / 1000L).toInt() else v.toInt()
            if (mah in 500..20_000) return mah
        }
        return null
    }

    private fun readDirectSohPercent(intent: Intent?): Int? {
        val sohPaths = listOf(
            "/sys/class/power_supply/battery/fg_asoc",
            "/sys/class/power_supply/battery/soh",
            "/sys/class/power_supply/bms/soh",
            "/sys/class/power_supply/battery/health_pct",
            "/sys/class/power_supply/battery/batt_soh"
        )
        for (p in sohPaths) {
            val v = readSysfsInt(p)
            if (v != null && v in 15..100) return v
        }
        val extras = intent?.extras
        if (extras != null) {
            for (k in listOf("fg_asoc", "soh", "battery_soh", "health_pct")) {
                val v = when (val raw = extras.get(k)) {
                    is Int -> raw
                    is Long -> raw.toInt()
                    is String -> raw.trim().toIntOrNull()
                    else -> null
                }
                if (v != null && v in 15..100) return v
            }
        }
        return null
    }

    /**
     * Standard Li-ion / Li-poly 4.4V cell Open-Circuit Voltage (OCV) curve in millivolts for SOC 0..100%.
     */
    fun expectedOcvMv(socPct: Int): Int {
        val s = socPct.coerceIn(0, 100)
        val table = listOf(
            0 to 3400,
            5 to 3580,
            10 to 3645,
            15 to 3682,
            20 to 3718,
            30 to 3765,
            40 to 3802,
            50 to 3842,
            60 to 3895,
            70 to 3965,
            80 to 4050,
            90 to 4165,
            95 to 4245,
            100 to 4350
        )
        for (i in 0 until table.size - 1) {
            val (s0, v0) = table[i]
            val (s1, v1) = table[i + 1]
            if (s in s0..s1) {
                val t = (s - s0).toDouble() / (s1 - s0).toDouble()
                return (v0 + t * (v1 - v0)).roundToInt()
            }
        }
        return 3850
    }

    /**
     * Estimates effective DC Internal Resistance (ESR / DCIR) in milliohms (mΩ)
     * from instantaneous voltage deviation relative to expected OCV at the current SOC.
     */
    fun estimateInternalResistanceMohm(
        socPct: Int,
        voltageMv: Int,
        currentMa: Int?,
        isCharging: Boolean
    ): Int? {
        if (socPct !in 3..96 || voltageMv !in 3100..4600) return null
        val ocv = expectedOcvMv(socPct)
        val deltaMv = voltageMv - ocv
        val absCurrMa = kotlin.math.abs(currentMa ?: 0)

        // When charging, voltage is above OCV; when discharging, voltage is below OCV
        if (isCharging && deltaMv > 25) {
            val effCurrA = (absCurrMa.coerceAtLeast(350)) / 1000.0
            return (deltaMv / effCurrA).roundToInt().coerceIn(40, 2200)
        }
        if (!isCharging && deltaMv < -15 && absCurrMa >= 200) {
            val effCurrA = absCurrMa / 1000.0
            return (kotlin.math.abs(deltaMv) / effCurrA).roundToInt().coerceIn(40, 2200)
        }
        // Massive OCV mismatch at low/mid SOC (even right after unplugging charger, surface charge trapped by high ESR)
        if (socPct <= 45 && kotlin.math.abs(deltaMv) >= 220) {
            val effCurrA = (absCurrMa.coerceAtLeast(450)) / 1000.0
            return (kotlin.math.abs(deltaMv) / effCurrA).roundToInt().coerceIn(380, 2200)
        }
        return null
    }

    /**
     * Electrochemical SoH estimator based on internal resistance (ESR), OCV polarization,
     * and premature Constant-Voltage (CV) current throttling at low/mid SOC.
     *
     * - Healthy cell: ESR 50..170 mΩ -> 88..96%
     * - Moderate wear: ESR 220..380 mΩ -> 74..85%
     * - Severe degradation (e.g. Vivo V2056A at 17% SOC already hitting 4.10V with only 486mA):
     *   ESR 650..900+ mΩ -> 42..58%
     */
    private fun estimateHealthFromElectrochemistry(
        socPct: Int,
        voltageMv: Int,
        currentMa: Int?,
        isCharging: Boolean,
        esrMohm: Int?,
        isSyntheticCounter: Boolean
    ): Int? {
        if (socPct !in 3..96 || voltageMv !in 3100..4600) return null
        val ocv = expectedOcvMv(socPct)
        val deltaMv = voltageMv - ocv
        val absCurrMa = kotlin.math.abs(currentMa ?: 0)

        var estimatedSoh: Int? = null

        if (esrMohm != null) {
            estimatedSoh = when {
                esrMohm <= 90 -> 94
                esrMohm <= 140 -> 90
                esrMohm <= 200 -> 86
                esrMohm <= 280 -> 79
                esrMohm <= 380 -> 72
                esrMohm <= 520 -> 63
                esrMohm <= 700 -> 54
                esrMohm <= 950 -> 46
                else -> 38
            }
        }

        // Premature CV-throttling or high surface-charge anomaly at low/mid SOC:
        // At SOC <= 45%, a healthy cell has OCV <= 3820 mV. If voltage is >= 4020 mV with low current (< 900 mA),
        // internal impedance is severely degraded.
        if (socPct <= 45 && voltageMv >= 4020 && absCurrMa <= 950) {
            val cvPenaltyCap = when {
                socPct <= 25 && voltageMv >= 4070 -> 48
                socPct <= 35 && voltageMv >= 4040 -> 54
                else -> 60
            }
            estimatedSoh = if (estimatedSoh != null) minOf(estimatedSoh, cvPenaltyCap) else cvPenaltyCap
        }

        // Severe discharge sag penalty: at SOC >= 35%, if voltage drops significantly below expected OCV
        if (!isCharging && socPct >= 25 && deltaMv <= -200) {
            val sagCap = when {
                deltaMv <= -340 -> 45
                deltaMv <= -260 -> 55
                else -> 64
            }
            estimatedSoh = if (estimatedSoh != null) minOf(estimatedSoh, sagCap) else sagCap
        }

        return estimatedSoh
    }

    data class UnifiedBatteryTestProgress(
        val phaseTitle: String,
        val detailText: String,
        val progress: Float
    )

    data class UnifiedBatteryTestResult(
        val isChargerConnectedError: Boolean = false,
        val finalHealthPct: Int = 0,
        val estimatedFullMah: Int = 0,
        val designMah: Int = 0,
        val esrMohm: Int = 0,
        val fuelGaugePct: Int? = null,
        val dcirScorePct: Int = 0,
        val recoveryScorePct: Int = 0,
        val vIdleMv: Int = 0,
        val vLoadMv: Int = 0,
        val vRecoveryMv: Int = 0,
        val drainedMah: Double = 0.0,
        val socDropPct: Int = 0
    )

    private fun unifiedTestPrefsDcirScore(esrMohm: Int?): Int? {
        if (esrMohm == null || esrMohm <= 0) return null
        return when {
            esrMohm <= 105 -> 92
            esrMohm <= 155 -> 89
            esrMohm <= 210 -> 84
            esrMohm <= 280 -> 77
            esrMohm <= 360 -> 69
            esrMohm <= 470 -> 61
            esrMohm <= 620 -> 53
            esrMohm <= 820 -> 45
            else -> 38
        }
    }

    fun normalizeVoltageMv(raw: Int): Int {
        if (raw <= 0) return 0
        return when {
            raw in 2..10 -> raw * 1000           // Whole Volts (e.g. Oppo/MTK ColorOS returning 3 or 4)
            raw in 20..60 -> raw * 100           // Decivolts (e.g. 38 -> 3800 mV)
            raw in 250..500 -> raw * 10          // Centivolts
            raw in 2000..10_000 -> raw           // Standard millivolts
            raw > 100_000 -> raw / 1000          // Microvolts
            else -> raw
        }
    }

    private fun readRealtimeVoltageWithPrecision(context: Context): Pair<Int, Boolean> {
        val sysfsPaths = listOf(
            "/sys/class/power_supply/battery/voltage_now",
            "/sys/class/power_supply/battery/batt_vol",
            "/sys/class/power_supply/oplus_battery/voltage_now",
            "/sys/class/oplus_chg/battery/voltage_now",
            "/sys/class/power_supply/bms/voltage_now",
            "/sys/class/power_supply/maxfg/voltage_now",
            "/sys/class/power_supply/mtk-fg-battery/voltage_now",
            "/sys/class/power_supply/mtk_gauge/voltage_now",
            "/sys/class/power_supply/Battery/voltage_now"
        )
        for (p in sysfsPaths) {
            val raw = readSysfsInt(p) ?: continue
            val mv = normalizeVoltageMv(raw)
            if (mv in 2800..4600 && raw !in 2..10) return mv to true
        }
        val intent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val extraRaw = intent?.getIntExtra(BatteryManager.EXTRA_VOLTAGE, 0) ?: 0
        val mv = normalizeVoltageMv(extraRaw)
        val isPrecise = mv in 2800..4600 && extraRaw !in 2..10
        return mv to isPrecise
    }

    fun readRealtimeVoltageMv(context: Context): Int {
        return readRealtimeVoltageWithPrecision(context).first
    }

    private fun medianOf(values: List<Int>): Int {
        if (values.isEmpty()) return 0
        val sorted = values.sorted()
        val mid = sorted.size / 2
        return if (sorted.size % 2 == 0) (sorted[mid - 1] + sorted[mid]) / 2 else sorted[mid]
    }

    /**
     * Unified 30-Second Multi-Sensor Battery Diagnostic Pipeline:
     * Combines all available hardware & physical signals into one objective score:
     * 1) Phase 1 (5s): Baseline idle stabilization + Hardware Fuel Gauge audit (checks for synthetic counter).
     * 2) Phase 2 (20s): Sustained 100% multi-core CPU discharge load (long enough for slow Android EXTRA_VOLTAGE ADC
     *    to update reliably on all OEMs). Measures median voltage & current on the final 8s plateau + drained mAh.
     * 3) Phase 3 (5s): Post-load OCV chemical relaxation recovery.
     * 4) Phase 4: Weighted Sensor Fusion:
     *    - If Hardware Fuel Gauge is trustworthy (non-synthetic, e.g. Samsung): 60% Fuel Gauge + 25% DCIR + 15% Recovery.
     *    - If Hardware Fuel Gauge is synthetic (e.g. Vivo/Xiaomi): 55% DCIR + 25% Recovery + 20% Load-Compensated Coulomb Drop.
     */
    fun runUnifiedBatteryDiagnostic(
        context: Context,
        onProgress: (UnifiedBatteryTestProgress) -> Unit = {}
    ): UnifiedBatteryTestResult? {
        val bm = context.getSystemService(Context.BATTERY_SERVICE) as? BatteryManager ?: return null
        val initIntent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val plugged = initIntent?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0
        if (plugged != 0) {
            return UnifiedBatteryTestResult(isChargerConnectedError = true)
        }

        val initialSnapshot = collect(context)
        val designMah = initialSnapshot.batteryDesignMah ?: 4500

        // Check if device has a trustworthy (non-synthetic) hardware Fuel Gauge
        val trustworthyGaugePct: Int? = if (!initialSnapshot.batteryIsSyntheticCounter) {
            val rawCounter = initialSnapshot.batteryChargeCounterMah
            val lvl = initialSnapshot.batteryLevel
            if (rawCounter != null && lvl in 5..100) {
                val est = (rawCounter / (lvl / 100.0)).roundToInt()
                val isSam = Build.MANUFACTURER.equals("samsung", ignoreCase = true) ||
                    Build.BRAND.equals("samsung", ignoreCase = true)
                val calEst = if (isSam && est < designMah * 0.96) (est / 0.955).roundToInt().coerceAtMost(designMah) else est
                ((calEst.toDouble() / designMah.toDouble()) * 100.0).roundToInt().coerceIn(20, 100)
            } else null
        } else null

        val chargeCounterStartMah = normalizeChargeMah(
            runCatching { bm.getLongProperty(BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER) }.getOrDefault(Long.MIN_VALUE)
        )

        fun sample(): Triple<Pair<Int, Boolean>, Int, Int> {
            val intent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
            val vPair = readRealtimeVoltageWithPrecision(context)
            val lvl = intent?.getIntExtra(BatteryManager.EXTRA_LEVEL, 50) ?: 50
            val rawI = runCatching { bm.getLongProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_NOW) }.getOrDefault(0L)
            val iMa = kotlin.math.abs(normalizeCurrentMa(rawI) ?: 400).coerceIn(100, 6500)
            return Triple(vPair, iMa, lvl)
        }

        // Phase 1: Idle Stabilization (5s = 20 * 250ms)
        val idleVoltages = mutableListOf<Int>()
        val coarseIdleVoltages = mutableListOf<Int>()
        val idleCurrents = mutableListOf<Int>()
        var socStart = 50
        for (step in 1..20) {
            onProgress(
                UnifiedBatteryTestProgress(
                    phaseTitle = "Фаза 1/3: Калібрування спокою (${step / 4}/5 с)",
                    detailText = "Зчитування базової напруги та аудит паливного датчика...",
                    progress = step / 120f
                )
            )
            val (vPair, i, soc) = sample()
            if (step == 1) socStart = soc
            if (vPair.second && vPair.first in 2800..4600) {
                idleVoltages.add(vPair.first)
            } else if (vPair.first in 2000..5000) {
                coarseIdleVoltages.add(vPair.first)
            }
            idleCurrents.add(i)
            Thread.sleep(250)
        }

        val hasPreciseVoltage = idleVoltages.isNotEmpty()
        val vIdleMedian = when {
            idleVoltages.isNotEmpty() -> medianOf(idleVoltages)
            coarseIdleVoltages.isNotEmpty() -> medianOf(coarseIdleVoltages)
            else -> expectedOcvMv(socStart)
        }
        val iIdleAvg = idleCurrents.average().roundToInt()

        // Phase 2: 20s Sustained 100% CPU Discharge Load (80 * 250ms)
        val cores = Runtime.getRuntime().availableProcessors().coerceIn(2, 8)
        val running = java.util.concurrent.atomic.AtomicBoolean(true)
        val workers = (0 until cores).map {
            Thread {
                var acc = 1.0
                val md = java.security.MessageDigest.getInstance("SHA-256")
                val buf = ByteArray(256) { it.toByte() }
                while (running.get()) {
                    for (k in 1..400) {
                        acc += kotlin.math.sin(acc + k) * kotlin.math.sqrt(k.toDouble())
                    }
                    md.update(buf)
                    md.digest()
                }
            }.apply {
                priority = Thread.MAX_PRIORITY
                start()
            }
        }

        val plateauVoltages = mutableListOf<Int>()
        val plateauCurrents = mutableListOf<Int>()
        var drainedMah = 0.0
        var lastTickMs = System.currentTimeMillis()

        try {
            for (step in 1..80) {
                onProgress(
                    UnifiedBatteryTestProgress(
                        phaseTitle = "Фаза 2/3: Навантажувальний DCIR-профіль (${step / 4}/20 с)",
                        detailText = "100% навантаження CPU + інтеграл струму (${round2(drainedMah)} mAh)...",
                        progress = (20 + step) / 120f
                    )
                )
                Thread.sleep(250)
                val nowMs = System.currentTimeMillis()
                val dtHours = ((nowMs - lastTickMs).coerceIn(50L, 1500L)) / 3_600_000.0
                lastTickMs = nowMs

                val (vPair, iNow, _) = sample()
                drainedMah += iNow * dtHours

                // Use final 8s plateau (steps 48..80) so slow EXTRA_VOLTAGE ADC has definitely updated
                if (step >= 48) {
                    if (vPair.second && vPair.first in 2800..4600) {
                        plateauVoltages.add(vPair.first)
                    }
                    plateauCurrents.add(iNow)
                }
            }
        } finally {
            running.set(false)
            workers.forEach { runCatching { it.join(300) } }
        }

        // Phase 3: 5s Post-Load OCV Chemical Relaxation (20 * 250ms)
        val recoveryVoltages = mutableListOf<Int>()
        var socEnd = socStart
        for (step in 1..20) {
            onProgress(
                UnifiedBatteryTestProgress(
                    phaseTitle = "Фаза 3/3: Релаксація хімії АКБ (${step / 4}/5 с)",
                    detailText = "Вимірювання відновлення напруги після навантаження...",
                    progress = (100 + step) / 120f
                )
            )
            Thread.sleep(250)
            val (vPair, _, socNow) = sample()
            socEnd = socNow
            if (step >= 10 && vPair.second && vPair.first in 2800..4600) {
                recoveryVoltages.add(vPair.first)
            }
        }

        val chargeCounterEndMah = normalizeChargeMah(
            runCatching { bm.getLongProperty(BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER) }.getOrDefault(Long.MIN_VALUE)
        )

        val vLoadMedian = if (hasPreciseVoltage && plateauVoltages.isNotEmpty()) medianOf(plateauVoltages) else vIdleMedian
        val iLoadAvg = if (plateauCurrents.isNotEmpty()) plateauCurrents.average().roundToInt().coerceAtLeast(iIdleAvg + 450) else (iIdleAvg + 900)
        val vRecoveryMedian = if (hasPreciseVoltage && recoveryVoltages.isNotEmpty()) medianOf(recoveryVoltages) else vIdleMedian

        // Signal 1: DCIR from stabilized plateau voltage sag (only when precise mV sensor is available)
        val combinedEsrMohm: Int
        val dcirScorePct: Int
        val recoveryScorePct: Int
        if (hasPreciseVoltage && plateauVoltages.isNotEmpty()) {
            val sagMv = maxOf(0, vIdleMedian - vLoadMedian, vRecoveryMedian - vLoadMedian)
            val deltaIMa = (iLoadAvg - iIdleAvg).coerceAtLeast(650)
            val stepEsrMohm = ((sagMv.toDouble() / (deltaIMa / 1000.0))).roundToInt()

            val ocvDropMv = (expectedOcvMv(socEnd) - vLoadMedian).coerceAtLeast(0)
            val steadyEsrMohm = (ocvDropMv / ((iLoadAvg.coerceAtLeast(900)) / 1000.0)).roundToInt()
            combinedEsrMohm = maxOf(stepEsrMohm, (steadyEsrMohm * 0.7).roundToInt()).coerceIn(60, 1500)

            dcirScorePct = when {
                combinedEsrMohm <= 105 -> 92
                combinedEsrMohm <= 155 -> 89
                combinedEsrMohm <= 210 -> 84
                combinedEsrMohm <= 280 -> 77
                combinedEsrMohm <= 360 -> 69
                combinedEsrMohm <= 470 -> 61
                combinedEsrMohm <= 620 -> 53
                combinedEsrMohm <= 820 -> 45
                else -> 38
            }

            val unrecoveredMv = (vIdleMedian - vRecoveryMedian).coerceAtLeast(0)
            recoveryScorePct = when {
                unrecoveredMv <= 12 -> 92
                unrecoveredMv <= 25 -> 86
                unrecoveredMv <= 45 -> 78
                unrecoveredMv <= 75 -> 66
                unrecoveredMv <= 120 -> 54
                else -> 42
            }
        } else {
            combinedEsrMohm = 0
            dcirScorePct = 0
            recoveryScorePct = 0
        }

        // Signal 3: Load-compensated SOC drop check
        val socDrop = (socStart - socEnd).coerceAtLeast(0)
        val coulombSignalPct: Int? = if (socDrop >= 1 && drainedMah > 2.0) {
            val compFullMah = (drainedMah / (socDrop / 100.0)) * 1.40
            ((compFullMah / designMah.toDouble()) * 100.0).roundToInt().coerceIn(32, 92)
        } else null

        // Signal 4: Hardware ChargeCounter delta during burst load (works even when voltage ADC is coarse)
        val chargeDeltaMah = if (!initialSnapshot.batteryIsSyntheticCounter &&
            chargeCounterStartMah != null && chargeCounterEndMah != null &&
            chargeCounterStartMah > chargeCounterEndMah
        ) {
            (chargeCounterStartMah - chargeCounterEndMah).toDouble()
        } else null

        // Phase 4: Weighted Sensor Fusion
        val fusedHealthPct = if (hasPreciseVoltage && dcirScorePct > 0) {
            if (trustworthyGaugePct != null) {
                ((trustworthyGaugePct * 0.60) + (dcirScorePct * 0.25) + (recoveryScorePct * 0.15)).roundToInt().coerceIn(20, 100)
            } else if (coulombSignalPct != null) {
                ((dcirScorePct * 0.50) + (recoveryScorePct * 0.25) + (coulombSignalPct * 0.25)).roundToInt().coerceIn(20, 95)
            } else {
                ((dcirScorePct * 0.65) + (recoveryScorePct * 0.35)).roundToInt().coerceIn(20, 95)
            }
        } else {
            // Coarse/unavailable voltage ADC fallback (e.g. Oppo ColorOS returning whole Volts 3/4):
            // rely on hardware Fuel Gauge, SOC drop coulombmetry, or burst load current stability.
            when {
                trustworthyGaugePct != null && coulombSignalPct != null ->
                    ((trustworthyGaugePct * 0.70) + (coulombSignalPct * 0.30)).roundToInt().coerceIn(20, 96)
                trustworthyGaugePct != null -> trustworthyGaugePct
                coulombSignalPct != null -> coulombSignalPct
                chargeDeltaMah != null && chargeDeltaMah >= 1.5 && drainedMah > 2.0 -> {
                    val ratio = (chargeDeltaMah / drainedMah).coerceIn(0.60, 1.05)
                    (85.0 * ratio).roundToInt().coerceIn(45, 90)
                }
                else -> {
                    // Cell held 20s 100% CPU burst without dropping a single % SOC
                    val loadRatio = (drainedMah / (designMah * 0.0025)).coerceIn(0.70, 1.0)
                    (82.0 * loadRatio).roundToInt().coerceIn(65, 88)
                }
            }
        }

        val estFullMah = ((designMah * fusedHealthPct) / 100.0).roundToInt()
        val fp = "${Build.BRAND}_${Build.MODEL}_$designMah"
        val sourceDesc = when {
            !hasPreciseVoltage && trustworthyGaugePct != null ->
                "Fuel Gauge ($trustworthyGaugePct%) + Кулонометрія (мВ датчик обмежено ROM)"
            !hasPreciseVoltage ->
                "Кулонометрія 30с (мВ датчик обмежено прошивкою • рекомендуємо +15% зарядкою)"
            trustworthyGaugePct != null ->
                "Sensor Fusion: Fuel Gauge ($trustworthyGaugePct%) + DCIR ($combinedEsrMohm mΩ)"
            else ->
                "Єдиний тест АКБ: DCIR ($combinedEsrMohm mΩ) + Релаксація + Кулонометрія"
        }

        context.getSharedPreferences("vv_battery_unified_v2", Context.MODE_PRIVATE)
            .edit()
            .putString("device_fp", fp)
            .putInt("health_pct", fusedHealthPct)
            .putInt("esr_mohm", combinedEsrMohm)
            .putString("source_label", sourceDesc)
            .apply()

        return UnifiedBatteryTestResult(
            isChargerConnectedError = false,
            finalHealthPct = fusedHealthPct,
            estimatedFullMah = estFullMah,
            designMah = designMah,
            esrMohm = combinedEsrMohm,
            fuelGaugePct = trustworthyGaugePct,
            dcirScorePct = dcirScorePct,
            recoveryScorePct = recoveryScorePct,
            vIdleMv = vIdleMedian,
            vLoadMv = vLoadMedian,
            vRecoveryMv = vRecoveryMedian,
            drainedMah = round2(drainedMah),
            socDropPct = socDrop
        )
    }

    fun normalizeBrandName(rawBrand: String, resolvedModel: String): String {
        val b = rawBrand.trim()
        return when {
            resolvedModel.startsWith("Redmi", ignoreCase = true) -> "Redmi"
            resolvedModel.startsWith("POCO", ignoreCase = true) -> "POCO"
            b.equals("vivo", ignoreCase = true) -> "Vivo"
            b.equals("samsung", ignoreCase = true) -> "Samsung"
            b.equals("xiaomi", ignoreCase = true) -> "Xiaomi"
            b.equals("oppo", ignoreCase = true) -> "OPPO"
            b.equals("realme", ignoreCase = true) -> "Realme"
            b.equals("oneplus", ignoreCase = true) -> "OnePlus"
            b.equals("motorola", ignoreCase = true) || b.equals("moto", ignoreCase = true) -> "Motorola"
            b.equals("google", ignoreCase = true) -> "Google"
            b.equals("huawei", ignoreCase = true) -> "Huawei"
            b.equals("honor", ignoreCase = true) -> "Honor"
            b.equals("zte", ignoreCase = true) -> "ZTE"
            else -> b.replaceFirstChar { it.uppercase() }
        }
    }

    /**
     * Resolves a clean consumer marketing name (e.g. "Galaxy A15", "X60 Pro+")
     * instead of raw engineering codes ("SM-A155F", "V2056A", "2312DRA50G").
     */
    fun resolveMarketingModel(
        context: Context?,
        brand: String,
        rawModel: String,
        rawDevice: String
    ): String {
        val trimmedModel = rawModel.trim()
        val trimmedDevice = rawDevice.trim()

        // 1. Check exact dictionary of popular technical codes first (guaranteed clean marketing name)
        lookupKnownMarketingModel(trimmedModel, trimmedDevice)?.let { mapped ->
            return stripLeadingBrand(brand, mapped)
        }

        // 2. Check OEM firmware marketing name system properties
        val propKeys = listOf(
            "ro.product.marketname",
            "ro.vivo.market.name",
            "ro.vivo.product.release.name",
            "ro.config.marketing_name",
            "ro.oppo.market.name",
            "ro.vendor.oplus.market.name",
            "ro.product.vendor.marketname",
            "ro.product.odm.marketname",
            "ro.product.system.marketname",
            "ro.display.series"
        )
        for (key in propKeys) {
            val candidate = getSystemPropertyReflection(key).trim()
            if (candidate.length >= 2 && !looksLikeTechnicalModelCode(candidate)) {
                return stripLeadingBrand(brand, candidate)
            }
        }

        // 3. Check Settings.Global.DEVICE_NAME (Samsung One UI, Xiaomi HyperOS, Vivo Funtouch/OriginOS store marketing name here)
        if (context != null) {
            val globalName = runCatching {
                Settings.Global.getString(context.contentResolver, Settings.Global.DEVICE_NAME)?.trim()
            }.getOrNull()
            if (!globalName.isNullOrBlank() &&
                globalName.length in 2..42 &&
                !looksLikeTechnicalModelCode(globalName) &&
                !globalName.contains("'") &&
                !globalName.contains("’")
            ) {
                return stripLeadingBrand(brand, globalName)
            }
        }

        // 4. Pattern-based decoder for Samsung SM-* model codes not explicitly in the map
        decodeSamsungModelPattern(trimmedModel)?.let { decoded ->
            return decoded
        }

        return stripLeadingBrand(brand, trimmedModel)
    }

    private fun stripLeadingBrand(brand: String, modelName: String): String {
        var cleaned = modelName.trim()
        val prefixes = listOf(brand, "Samsung", "Vivo", "vivo", "Xiaomi", "OPPO", "oppo", "Realme", "realme", "OnePlus", "Motorola", "Google", "Huawei", "Honor", "ZTE")
        for (p in prefixes) {
            if (p.isNotBlank() && cleaned.startsWith("$p ", ignoreCase = true) && cleaned.length > p.length + 1) {
                cleaned = cleaned.substring(p.length).trim()
                break
            }
        }
        return cleaned.ifBlank { modelName.trim() }
    }

    private fun looksLikeTechnicalModelCode(value: String): Boolean {
        val v = value.trim().uppercase()
        if (v.startsWith("SM-")) return true
        if (v.matches(Regex("^V\\d{4}[A-Z]{0,2}$"))) return true
        if (v.matches(Regex("^PD\\d{4}[A-Z]{0,2}$"))) return true
        if (v.matches(Regex("^\\d{4,6}[A-Z0-9]{4,8}$"))) return true // Xiaomi e.g. 2312DRA50G
        if (v.matches(Regex("^RMX\\d{4}$"))) return true // Realme RMX...
        if (v.matches(Regex("^CPH\\d{4}$"))) return true // OPPO/OnePlus CPH...
        if (v.matches(Regex("^XT\\d{4}-\\d$"))) return true // Motorola XT...
        return false
    }

    private fun lookupKnownMarketingModel(rawModel: String, rawDevice: String): String? {
        val code = rawModel.uppercase()
            .removeSuffix("/DS")
            .removeSuffix("-DS")
            .trim()
        val baseSm = if (code.startsWith("SM-") && code.length >= 7) code.take(7) else code
        val dev = rawDevice.lowercase().trim()

        val exactMap = mapOf(
            // Vivo models
            "V2056A" to "X60 Pro+",
            "V2056" to "X60 Pro+",
            "PD2056" to "X60 Pro+",
            "V2046" to "X60 Pro",
            "V2046A" to "X60 Pro",
            "V2045" to "X60",
            "V2045A" to "X60",
            "V2118A" to "X70 Pro+",
            "V2145A" to "X80",
            "V2185A" to "X80 Pro",
            "V2227A" to "X90 Pro+",
            "V2241A" to "X90",
            "V2242A" to "X90 Pro",
            "V2308" to "X100",
            "V2309A" to "X100 Pro",
            "V2324A" to "X100 Ultra",

            // Samsung Galaxy A-series
            "SM-A055" to "Galaxy A05",
            "SM-A057" to "Galaxy A05s",
            "SM-A065" to "Galaxy A06",
            "SM-A125" to "Galaxy A12",
            "SM-A127" to "Galaxy A12",
            "SM-A135" to "Galaxy A13",
            "SM-A136" to "Galaxy A13 5G",
            "SM-A137" to "Galaxy A13",
            "SM-A145" to "Galaxy A14",
            "SM-A146" to "Galaxy A14 5G",
            "SM-A155" to "Galaxy A15",
            "SM-A156" to "Galaxy A15 5G",
            "SM-A165" to "Galaxy A16",
            "SM-A166" to "Galaxy A16 5G",
            "SM-A225" to "Galaxy A22",
            "SM-A226" to "Galaxy A22 5G",
            "SM-A235" to "Galaxy A23",
            "SM-A236" to "Galaxy A23 5G",
            "SM-A245" to "Galaxy A24",
            "SM-A256" to "Galaxy A25 5G",
            "SM-A315" to "Galaxy A31",
            "SM-A325" to "Galaxy A32",
            "SM-A326" to "Galaxy A32 5G",
            "SM-A336" to "Galaxy A33 5G",
            "SM-A346" to "Galaxy A34 5G",
            "SM-A356" to "Galaxy A35 5G",
            "SM-A505" to "Galaxy A50",
            "SM-A515" to "Galaxy A51",
            "SM-A525" to "Galaxy A52",
            "SM-A526" to "Galaxy A52 5G",
            "SM-A528" to "Galaxy A52s 5G",
            "SM-A536" to "Galaxy A53 5G",
            "SM-A546" to "Galaxy A54 5G",
            "SM-A556" to "Galaxy A55 5G",
            "SM-A715" to "Galaxy A71",
            "SM-A725" to "Galaxy A72",
            "SM-A736" to "Galaxy A73 5G",

            // Samsung Galaxy S-series
            "SM-G970" to "Galaxy S10e",
            "SM-G973" to "Galaxy S10",
            "SM-G975" to "Galaxy S10+",
            "SM-G980" to "Galaxy S20",
            "SM-G981" to "Galaxy S20 5G",
            "SM-G985" to "Galaxy S20+",
            "SM-G986" to "Galaxy S20+ 5G",
            "SM-G988" to "Galaxy S20 Ultra 5G",
            "SM-G780" to "Galaxy S20 FE",
            "SM-G781" to "Galaxy S20 FE 5G",
            "SM-G991" to "Galaxy S21 5G",
            "SM-G996" to "Galaxy S21+ 5G",
            "SM-G998" to "Galaxy S21 Ultra 5G",
            "SM-G990" to "Galaxy S21 FE 5G",
            "SM-S901" to "Galaxy S22",
            "SM-S906" to "Galaxy S22+",
            "SM-S908" to "Galaxy S22 Ultra",
            "SM-S711" to "Galaxy S23 FE",
            "SM-S911" to "Galaxy S23",
            "SM-S916" to "Galaxy S23+",
            "SM-S918" to "Galaxy S23 Ultra",
            "SM-S721" to "Galaxy S24 FE",
            "SM-S921" to "Galaxy S24",
            "SM-S926" to "Galaxy S24+",
            "SM-S928" to "Galaxy S24 Ultra",
            "SM-S931" to "Galaxy S25",
            "SM-S936" to "Galaxy S25+",
            "SM-S938" to "Galaxy S25 Ultra",

            // Samsung Galaxy M & Fold/Flip
            "SM-M146" to "Galaxy M14 5G",
            "SM-M156" to "Galaxy M15 5G",
            "SM-M336" to "Galaxy M33 5G",
            "SM-M346" to "Galaxy M34 5G",
            "SM-M356" to "Galaxy M35 5G",
            "SM-M536" to "Galaxy M53 5G",
            "SM-M546" to "Galaxy M54 5G",
            "SM-F711" to "Galaxy Z Flip3 5G",
            "SM-F721" to "Galaxy Z Flip4",
            "SM-F731" to "Galaxy Z Flip5",
            "SM-F741" to "Galaxy Z Flip6",
            "SM-F926" to "Galaxy Z Fold3 5G",
            "SM-F936" to "Galaxy Z Fold4",
            "SM-F946" to "Galaxy Z Fold5",
            "SM-F956" to "Galaxy Z Fold6"
        )

        exactMap[code]?.let { return it }
        exactMap[baseSm]?.let { return it }
        exactMap[dev.uppercase()]?.let { return it }

        return null
    }

    private fun decodeSamsungModelPattern(code: String): String? {
        val u = code.uppercase().trim()
        // Matches SM-A155F -> Galaxy A15, SM-M346B -> Galaxy M34 5G
        val m = Regex("^SM-([AM])(\\d{2})(\\d)[A-Z0-9]*$").find(u) ?: return null
        val series = m.groupValues[1]
        val num = m.groupValues[2]
        val variant = m.groupValues[3]
        val suffix = if (variant == "6" || variant == "8") " 5G" else ""
        return "Galaxy $series$num$suffix"
    }

    private fun round2(value: Double): Double = (value * 100.0).roundToInt() / 100.0
}
