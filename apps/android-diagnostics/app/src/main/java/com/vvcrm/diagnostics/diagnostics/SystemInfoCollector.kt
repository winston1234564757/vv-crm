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
        val rawResolvedModel = resolveMarketingModel(null, rawBrand, Build.MODEL, Build.DEVICE)
        val cleanBrand = normalizeBrandName(rawBrand, rawResolvedModel)
        val cleanModel = stripLeadingBrand(cleanBrand, rawResolvedModel)
        return SystemInfoSnapshot(
            brand = cleanBrand,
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
        val rawVoltageMv = readRealtimeVoltageMv(context).takeIf { it > 0 } ?: normalizeVoltageMv(rawExtraVoltage)
        val tech = batteryIntent?.getStringExtra(BatteryManager.EXTRA_TECHNOLOGY) ?: "Li-ion"

        val batteryManager = context.getSystemService(Context.BATTERY_SERVICE) as BatteryManager
        val chargeCounterRaw = runCatching {
            batteryManager.getLongProperty(BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER)
        }.getOrDefault(Long.MIN_VALUE)
        val isChargingOrFull = statusCode == BatteryManager.BATTERY_STATUS_CHARGING ||
            statusCode == BatteryManager.BATTERY_STATUS_FULL
        val isDischarging = statusCode == BatteryManager.BATTERY_STATUS_DISCHARGING
        val currentReading = readRealtimeCurrent(context, isChargingHint = isChargingOrFull, isDischargingHint = isDischarging)
        val currentMa = currentReading.signedMa

        val currentAvgRaw = runCatching {
            batteryManager.getLongProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_AVERAGE)
        }.getOrDefault(Long.MIN_VALUE)
        val averageCurrentMa = normalizeCurrentMa(currentAvgRaw, fromSysfs = false)

        val chargeCounterMahRaw = normalizeChargeMah(chargeCounterRaw)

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

        val portTelemetry = readChargingPortTelemetry(context, batteryIntent)
        val negotiatedWatts = portTelemetry.negotiatedWatts
        val busVoltageV = portTelemetry.busVoltageV

        val cycleCount = readCycleCount(batteryManager, batteryIntent)
        val profileDesignMah = readProfileDesignCapacityMah(context)
        val sysfsDesignMah = readSysfsDesignCapacityMah()
        val designMah = profileDesignMah ?: sysfsDesignMah

        val fuelGaugePct = runCatching {
            batteryManager.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
        }.getOrDefault(-1).takeIf { it in 5..100 } ?: batteryPct

        val rawGaugeFullMah = if (chargeCounterMahRaw != null && fuelGaugePct in 5..100) {
            (chargeCounterMahRaw / (fuelGaugePct / 100.0)).roundToInt().takeIf { it in 500..20_000 }
        } else null

        val hasDualCellSysfsHint = listOf(
            "/sys/class/oplus_chg/battery/dual_cell",
            "/sys/class/power_supply/oplus_battery/dual_cell",
            "/sys/class/power_supply/bms/dual_cell"
        ).any { p -> runCatching { File(p).exists() }.getOrDefault(false) }

        val dualCell = BatteryMathEngine.detectDualCellConfig(
            rawVoltageMv = rawVoltageMv,
            sysfsDesignMah = sysfsDesignMah,
            profileDesignMah = profileDesignMah,
            rawGaugeFullMah = rawGaugeFullMah,
            hasDualCellSysfsHint = hasDualCellSysfsHint
        )
        val voltageMv = dualCell.normalizedCellVoltageMv
        val maxCellVoltageMv = readCellMaxVoltageMv(voltageMv)
        val chargeCounterMah = chargeCounterMahRaw?.let { it * dualCell.capacityMultiplier }
        val coulombFullMah = rawGaugeFullMah?.let { it * dualCell.capacityMultiplier }?.takeIf { it in 500..20_000 }

        // 1. Direct hardware SoH% registers (Android 14–16 API, Samsung fg_asoc, BMS soh, OEM intent extras)
        val androidSohPct = readAndroidSystemSohPercent(batteryManager)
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

        // 3. Load persisted Battery Lab v3 measurements (unified device fingerprint)
        val labPrefs = context.getSharedPreferences(BATTERY_LAB_PREFS, Context.MODE_PRIVATE)
        val currentFp = deviceBatteryFingerprint()
        val sameDevice = labPrefs.getString("device_fp", "") == currentFp

        val savedCounterAuth = if (sameDevice) {
            when (labPrefs.getString("counter_auth", null)) {
                BatteryMathEngine.CounterAuthenticity.HARDWARE.code -> BatteryMathEngine.CounterAuthenticity.HARDWARE
                BatteryMathEngine.CounterAuthenticity.SYNTHETIC.code -> BatteryMathEngine.CounterAuthenticity.SYNTHETIC
                else -> BatteryMathEngine.CounterAuthenticity.UNKNOWN
            }
        } else BatteryMathEngine.CounterAuthenticity.UNKNOWN

        val calMah = if (sameDevice) labPrefs.getInt("cal_mah", -1).takeIf { it > 0 } else null
        val calHealthPct = if (sameDevice) labPrefs.getInt("cal_health_pct", -1).takeIf { it in 10..100 } else null
        val calDeltaPct = if (sameDevice) labPrefs.getInt("cal_delta_pct", 0) else 0
        val calR2 = if (sameDevice) labPrefs.getFloat("cal_r2", -1f).takeIf { it >= 0f }?.toDouble() else null
        val calGrade = if (sameDevice) {
            val code = labPrefs.getString("cal_grade", null)
            BatteryMathEngine.ConfidenceGrade.entries.firstOrNull { it.code == code }
        } else null

        val usbHealthPct = if (sameDevice) labPrefs.getInt("usb_health_pct", -1).takeIf { it in 10..100 } else null
        val usbMah = if (sameDevice) labPrefs.getInt("usb_mah", -1).takeIf { it > 0 } else null
        val usbDeltaPct = if (sameDevice) labPrefs.getInt("usb_delta_pct", 0) else 0
        val usbNote = if (sameDevice) labPrefs.getString("usb_note", null) else null

        val hppcDcirRawMohm = if (sameDevice) labPrefs.getInt("hppc_dcir_raw_mohm", -1).takeIf { it > 0 } else null
        val hppcDcirNormMohm = if (sameDevice) labPrefs.getInt("hppc_dcir_norm_mohm", -1).takeIf { it > 0 } else null
        val hppcPowerGrade = if (sameDevice) labPrefs.getString("hppc_power_grade", "").orEmpty() else ""
        val hppcFallbackPct = if (sameDevice) labPrefs.getInt("hppc_fallback_pct", -1).takeIf { it in 10..100 } else null
        val hppcUnstable = if (sameDevice) labPrefs.getBoolean("hppc_unstable", false) else false

        val verdict = BatteryMathEngine.resolveBatteryVerdict(
            BatteryMathEngine.BatteryVerdictInput(
                designMah = designMah,
                sysfsDesignMah = sysfsDesignMah,
                calibrationMah = calMah,
                calibrationHealthPct = calHealthPct,
                calibrationDeltaPct = calDeltaPct,
                calibrationR2 = calR2,
                calibrationGrade = calGrade,
                usbTesterHealthPct = usbHealthPct,
                usbTesterMah = usbMah,
                usbTesterDeltaPct = usbDeltaPct,
                usbTesterNote = usbNote,
                androidSohPct = androidSohPct,
                directSysfsSohPct = directSohPct,
                fgFullCapNomMah = fgFullCapNom,
                sysfsChargeFullMah = sysfsFullMah,
                coulombFullMah = coulombFullMah,
                counterAuthenticity = savedCounterAuth,
                hppcDcirNormalizedMohm = hppcDcirNormMohm,
                hppcDcirRawMohm = hppcDcirRawMohm,
                hppcPowerGradeUk = hppcPowerGrade.ifBlank { null },
                hppcFallbackHealthPct = hppcFallbackPct,
                hppcUnstable = hppcUnstable,
                cycleCount = cycleCount,
                isDualCell = dualCell.isDualCell
            )
        )

        val estimatedFullMah = verdict.estimatedFullMah
        val estimateSource = verdict.methodLabel
        val realHealthPct = verdict.healthPct
        val isSyntheticCounter = savedCounterAuth == BatteryMathEngine.CounterAuthenticity.SYNTHETIC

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
        val rawResolvedModel = resolveMarketingModel(context, rawBrand, Build.MODEL, Build.DEVICE)
        val cleanBrand = normalizeBrandName(rawBrand, rawResolvedModel)
        val marketingModel = stripLeadingBrand(cleanBrand, rawResolvedModel)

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
            batteryBusVoltageV = busVoltageV,
            batteryCurrentSource = currentReading.source,
            batteryMaxDesignVoltageMv = maxCellVoltageMv,
            batteryEstimateSource = estimateSource,
            batteryInternalResistanceMohm = hppcDcirRawMohm,
            batteryIsSyntheticCounter = isSyntheticCounter,
            batteryConfidenceGrade = verdict.grade.code,
            batteryMeasurementMethod = verdict.methodLabel,
            batteryDcirNormalizedMohm = hppcDcirNormMohm,
            batteryDcirPowerGrade = hppcPowerGrade,
            batteryCalibrationR2 = calR2,
            batteryCalibrationDeltaPct = calDeltaPct.takeIf { it > 0 },
            batteryIsDualCell = dualCell.isDualCell,
            batteryWarningFlags = verdict.warningFlags,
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

    const val BATTERY_LAB_PREFS = "vv_battery_lab_v3"

    fun deviceBatteryFingerprint(): String = "${Build.BRAND}_${Build.MODEL}"

    fun clearAllBatteryMeasurements(context: Context) {
        context.getSharedPreferences(BATTERY_LAB_PREFS, Context.MODE_PRIVATE).edit().clear().apply()
        context.getSharedPreferences("vv_battery_unified_v2", Context.MODE_PRIVATE).edit().clear().apply()
        context.getSharedPreferences("vv_battery_cal_prefs", Context.MODE_PRIVATE).edit().clear().apply()
    }

    fun saveCalibrationMeasurement(
        context: Context,
        estimatedFullMah: Int,
        healthPct: Int,
        deltaPct: Int,
        rSquared: Double,
        grade: BatteryMathEngine.ConfidenceGrade
    ) {
        context.getSharedPreferences(BATTERY_LAB_PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString("device_fp", deviceBatteryFingerprint())
            .putInt("cal_mah", estimatedFullMah)
            .putInt("cal_health_pct", healthPct)
            .putInt("cal_delta_pct", deltaPct)
            .putFloat("cal_r2", rSquared.toFloat())
            .putString("cal_grade", grade.code)
            .apply()
    }

    fun saveUsbTesterMeasurement(
        context: Context,
        estimatedFullMah: Int,
        healthPct: Int,
        deltaPct: Int,
        note: String
    ) {
        context.getSharedPreferences(BATTERY_LAB_PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString("device_fp", deviceBatteryFingerprint())
            .putInt("usb_mah", estimatedFullMah)
            .putInt("usb_health_pct", healthPct)
            .putInt("usb_delta_pct", deltaPct)
            .putString("usb_note", note)
            .apply()
    }

    @SuppressLint("PrivateApi")
    private fun readProfileDesignCapacityMah(context: Context): Int? = runCatching {
        val clazz = Class.forName("com.android.internal.os.PowerProfile")
        val instance = clazz.getConstructor(Context::class.java).newInstance(context)
        val capacity = clazz.getMethod("getBatteryCapacity").invoke(instance) as? Double
        capacity?.roundToInt()?.takeIf { it in 500..20_000 }
    }.getOrNull()

    private fun readSysfsDesignCapacityMah(): Int? {
        val paths = listOf(
            "/sys/class/power_supply/battery/charge_full_design",
            "/sys/class/power_supply/bms/charge_full_design",
            "/sys/class/power_supply/maxfg/charge_full_design",
            "/sys/class/power_supply/mtk-fg-battery/charge_full_design"
        )
        for (p in paths) {
            val raw = readSysfsInt(p) ?: continue
            val mah = if (raw > 50_000) raw / 1000 else raw
            if (mah in 500..20_000) return mah
        }
        return null
    }

    private fun readDesignCapacityMah(context: Context): Int? =
        readProfileDesignCapacityMah(context) ?: readSysfsDesignCapacityMah()

    private fun readCycleCount(bm: BatteryManager, batteryIntent: Intent?): Int? {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            batteryIntent?.getIntExtra(BatteryManager.EXTRA_CYCLE_COUNT, -1)
                ?.takeIf { it > 0 }?.let { return it }
            runCatching {
                val propField = BatteryManager::class.java.getField("BATTERY_PROPERTY_CYCLE_COUNT")
                val propId = propField.getInt(null)
                bm.getIntProperty(propId).takeIf { it > 0 }
            }.getOrNull()?.let { return it }
        }
        val sysfsPaths = listOf(
            "/sys/class/power_supply/battery/cycle_count",
            "/sys/class/power_supply/bms/cycle_count",
            "/sys/class/power_supply/battery/batt_cycle",
            "/sys/class/power_supply/battery/fg_cycle",
            "/sys/class/power_supply/maxfg/cycle_count"
        )
        for (p in sysfsPaths) {
            readSysfsInt(p)?.takeIf { it > 0 }?.let { return it }
        }
        return null
    }

    private fun readAndroidSystemSohPercent(bm: BatteryManager): Int? {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return null
        return runCatching {
            val field = runCatching { BatteryManager::class.java.getField("BATTERY_PROPERTY_STATE_OF_HEALTH") }.getOrNull()
            val propId = field?.getInt(null) ?: 10
            bm.getIntProperty(propId).takeIf { it in 10..100 }
        }.getOrNull()
    }

    @Volatile private var detectedCurrentIsMicroAmps: Boolean? = null
    @Volatile private var detectedInvertedPolarity: Boolean? = null
    private val coulombLock = Any()
    private val coulombWindow = ArrayDeque<Pair<Long, Long>>()

    data class CurrentReading(
        val signedMa: Int?,
        val source: String,
        val isSupported: Boolean,
        val domain: BatteryMathEngine.CurrentDomain = BatteryMathEngine.CurrentDomain.UNAVAILABLE
    )

    data class ChargingPortTelemetry(
        val busVoltageV: Double?,
        val maxCurrentA: Double?,
        val negotiatedWatts: Double?,
        val protocolLabel: String?
    )

    fun normalizeCurrentMa(raw: Long, fromSysfs: Boolean = false): Int? {
        val res = BatteryMathEngine.normalizeCurrentReading(
            raw = raw,
            fromSysfs = fromSysfs,
            knownMicroAmps = if (fromSysfs) null else detectedCurrentIsMicroAmps
        )
        if (!fromSysfs && res.detectedMicroAmps != null) {
            detectedCurrentIsMicroAmps = res.detectedMicroAmps
        }
        return res.ma
    }

    private fun applyDevicePolarity(
        rawMa: Int,
        isChargingHint: Boolean,
        isDischargingHint: Boolean,
        chargeCounterDeltaMah: Double? = null
    ): Int {
        val res = BatteryMathEngine.resolvePolarity(
            rawMa = rawMa,
            isChargingHint = isChargingHint,
            isDischargingHint = isDischargingHint,
            knownInverted = detectedInvertedPolarity,
            chargeCounterDeltaMah = chargeCounterDeltaMah
        )
        if (res.detectedInverted != null) {
            detectedInvertedPolarity = res.detectedInverted
        }
        return res.signedMa
    }

    private fun estimateCurrentFromChargeCounterDelta(
        bm: BatteryManager,
        nowMs: Long,
        isChargingHint: Boolean
    ): Int? {
        val rawCounter = runCatching {
            bm.getLongProperty(BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER)
        }.getOrDefault(Long.MIN_VALUE)
        if (rawCounter == Long.MIN_VALUE || rawCounter <= 0L) return null

        synchronized(coulombLock) {
            val last = coulombWindow.lastOrNull()
            if (last == null || nowMs - last.first >= 900L) {
                coulombWindow.addLast(nowMs to rawCounter)
                while (coulombWindow.size > 16 || (coulombWindow.isNotEmpty() && nowMs - coulombWindow.first().first > 20_000L)) {
                    coulombWindow.removeFirst()
                }
            }
            val oldest = coulombWindow.firstOrNull() ?: return null
            val dtMs = nowMs - oldest.first
            if (dtMs < 2_500L) return null
            val deltaRaw = rawCounter - oldest.second
            if (deltaRaw == 0L) return null

            val deltaMah = if (rawCounter > 50_000L) deltaRaw / 1000.0 else deltaRaw.toDouble()
            if (kotlin.math.abs(deltaMah) < 0.3) return null
            val ma = (deltaMah * 3_600_000.0 / dtMs.toDouble()).roundToInt()
            if (kotlin.math.abs(ma) !in 15..12_000) return null
            return if (isChargingHint) kotlin.math.abs(ma) else -kotlin.math.abs(ma)
        }
    }

    fun readRealtimeCurrent(
        context: Context,
        isChargingHint: Boolean = false,
        isDischargingHint: Boolean = false,
        allowUsbBusFallback: Boolean = true
    ): CurrentReading {
        val bm = context.getSystemService(Context.BATTERY_SERVICE) as BatteryManager
        val nowRaw = runCatching { bm.getLongProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_NOW) }
            .getOrDefault(Long.MIN_VALUE)
        val nowMa = normalizeCurrentMa(nowRaw, fromSysfs = false)
        if (nowMa != null) {
            return CurrentReading(
                signedMa = applyDevicePolarity(nowMa, isChargingHint, isDischargingHint),
                source = "BatteryManager",
                isSupported = true,
                domain = BatteryMathEngine.CurrentDomain.CELL
            )
        }

        val battSysfsPaths = listOf(
            "/sys/class/power_supply/battery/current_now" to "Sysfs (battery)",
            "/sys/class/power_supply/battery/current_avg" to "Sysfs (battery_avg)",
            "/sys/class/power_supply/mtk-gauge/current_now" to "Sysfs (mtk-gauge)",
            "/sys/class/power_supply/mtk_gauge/current_now" to "Sysfs (mtk_gauge)",
            "/sys/class/power_supply/mtk-fg-battery/current_now" to "Sysfs (mtk-fg)",
            "/sys/class/power_supply/bms/current_now" to "Sysfs (bms)",
            "/sys/class/power_supply/main/current_now" to "Sysfs (main)",
            "/sys/class/power_supply/oplus_battery/current_now" to "Sysfs (oplus)",
            "/sys/class/oplus_chg/battery/current_now" to "Sysfs (oplus_chg)"
        )
        for ((path, label) in battSysfsPaths) {
            val raw = readSysfsLong(path) ?: continue
            val ma = normalizeCurrentMa(raw, fromSysfs = true) ?: continue
            return CurrentReading(
                signedMa = applyDevicePolarity(ma, isChargingHint, isDischargingHint),
                source = label,
                isSupported = true,
                domain = BatteryMathEngine.CurrentDomain.CELL
            )
        }

        val avgRaw = runCatching { bm.getLongProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_AVERAGE) }
            .getOrDefault(Long.MIN_VALUE)
        val avgMa = normalizeCurrentMa(avgRaw, fromSysfs = false)
        if (avgMa != null) {
            return CurrentReading(
                signedMa = applyDevicePolarity(avgMa, isChargingHint, isDischargingHint),
                source = "BatteryManager (AVG)",
                isSupported = true,
                domain = BatteryMathEngine.CurrentDomain.CELL
            )
        }

        val deltaMa = estimateCurrentFromChargeCounterDelta(bm, System.currentTimeMillis(), isChargingHint)
        if (deltaMa != null) {
            return CurrentReading(
                signedMa = deltaMa,
                source = "Кулонометрія ΔQ/Δt",
                isSupported = true,
                domain = BatteryMathEngine.CurrentDomain.COULOMB_DELTA
            )
        }

        if (isChargingHint && allowUsbBusFallback) {
            val busSysfsPaths = listOf(
                "/sys/class/power_supply/usb/input_current_now" to "USB VBUS (не комірка)",
                "/sys/class/power_supply/usb/current_now" to "USB VBUS (не комірка)",
                "/sys/class/power_supply/mtk-master-charger/current_now" to "MTK Charger VBUS",
                "/sys/class/power_supply/charger/current_now" to "Charger VBUS"
            )
            for ((path, label) in busSysfsPaths) {
                val raw = readSysfsLong(path) ?: continue
                val ma = normalizeCurrentMa(raw, fromSysfs = true) ?: continue
                return CurrentReading(
                    signedMa = kotlin.math.abs(ma),
                    source = label,
                    isSupported = true,
                    domain = BatteryMathEngine.CurrentDomain.USB_BUS
                )
            }
        }

        val reason = if (nowRaw == 0L) "0 у HAL (датчик/CV)" else "Заблоковано HAL"
        return CurrentReading(
            signedMa = null,
            source = reason,
            isSupported = false,
            domain = BatteryMathEngine.CurrentDomain.UNAVAILABLE
        )
    }

    fun readChargingPortTelemetry(context: Context, batteryIntent: Intent?): ChargingPortTelemetry {
        val pluggedCode = batteryIntent?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0
        if (pluggedCode == 0) return ChargingPortTelemetry(null, null, null, null)

        val maxChargeCurrRaw = batteryIntent?.getIntExtra("max_charging_current", -1) ?: -1
        val maxChargeVoltRaw = batteryIntent?.getIntExtra("max_charging_voltage", -1) ?: -1

        val maxCurrA = if (maxChargeCurrRaw > 0) {
            if (maxChargeCurrRaw > 50_000) maxChargeCurrRaw / 1_000_000.0 else maxChargeCurrRaw / 1000.0
        } else null

        val intentBusV = if (maxChargeVoltRaw > 0) {
            if (maxChargeVoltRaw > 50_000) maxChargeVoltRaw / 1_000_000.0 else maxChargeVoltRaw / 1000.0
        } else null

        val sysfsBusV = listOf(
            "/sys/class/power_supply/usb/voltage_now",
            "/sys/class/power_supply/mtk-master-charger/voltage_now",
            "/sys/class/power_supply/charger/voltage_now"
        ).firstNotNullOfOrNull { p ->
            readSysfsLong(p)?.let { raw ->
                val mv = if (raw > 100_000L) (raw / 1000L).toInt() else raw.toInt()
                if (mv in 3800..22_000) mv / 1000.0 else null
            }
        }

        val busV = sysfsBusV ?: intentBusV
        val negotiatedW = if (maxCurrA != null && intentBusV != null) round2(maxCurrA * intentBusV) else null

        val extras = batteryIntent?.extras
        val qcType = extras?.let {
            listOf("quick_charge_type", "charge_type", "fastcharge")
                .firstNotNullOfOrNull { k -> it.get(k)?.toString()?.trim()?.takeIf { s -> s.isNotEmpty() && s != "0" && s != "-1" } }
        }
        val usbTypeSysfs = runCatching {
            File("/sys/class/power_supply/usb/type").takeIf { it.exists() && it.canRead() }?.readText()?.trim()
        }.getOrNull()?.takeIf { !it.isNullOrBlank() }

        val protocol = listOfNotNull(
            usbTypeSysfs,
            qcType?.let { "QC/Fast=$it" },
            busV?.let { "${"%.1f".format(it)}V" }
        ).joinToString(" • ").ifBlank { null }

        return ChargingPortTelemetry(
            busVoltageV = busV?.let { round2(it) },
            maxCurrentA = maxCurrA?.let { round2(it) },
            negotiatedWatts = negotiatedW,
            protocolLabel = protocol
        )
    }

    fun normalizeChargeMah(raw: Long): Int? {
        if (raw == Long.MIN_VALUE || raw <= 0L) return null
        return if (raw > 50_000L) (raw / 1000L).toInt() else raw.toInt()
    }

    private fun readSysfsLong(path: String): Long? = runCatching {
        File(path).takeIf { it.exists() && it.canRead() }?.readText()?.trim()?.toLongOrNull()
    }.getOrNull()

    private fun readSysfsInt(path: String): Int? = runCatching {
        File(path).takeIf { it.exists() && it.canRead() }?.readText()?.trim()?.toIntOrNull()
    }.getOrNull()

    private fun readCellMaxVoltageMv(observedMv: Int): Int {
        val paths = listOf(
            "/sys/class/power_supply/battery/voltage_max_design",
            "/sys/class/power_supply/battery/constant_charge_voltage_max",
            "/sys/class/power_supply/battery/voltage_max",
            "/sys/class/power_supply/mtk-fg-battery/voltage_max_design",
            "/sys/class/power_supply/bms/voltage_max_design"
        )
        for (p in paths) {
            val raw = readSysfsInt(p) ?: continue
            val mv = normalizeVoltageMv(raw)
            if (mv in 4100..4550) return mv
        }
        return when {
            observedMv > 4385 -> 4450
            observedMv > 4355 -> 4400
            else -> 4400
        }
    }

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

    fun expectedOcvMv(socPct: Int, maxCellMv: Int = 4400): Int =
        BatteryMathEngine.expectedOcvMv(socPct, maxCellMv)

    data class UnifiedBatteryTestProgress(
        val phaseTitle: String,
        val detailText: String,
        val progress: Float
    )

    data class HppcBatteryTestResult(
        val isChargerConnectedError: Boolean = false,
        val isLowSocError: Boolean = false,
        val rawDcirMohm: Int = 0,
        val normalizedDcirMohm: Int = 0,
        val asrMohmAh: Int = 0,
        val pulse1Mohm: Int? = null,
        val pulse2Mohm: Int? = null,
        val isStable: Boolean = false,
        val powerGradeUk: String = "",
        val fallbackHealthPct: Int = 0,
        val counterAuthenticity: BatteryMathEngine.CounterAuthenticity = BatteryMathEngine.CounterAuthenticity.UNKNOWN,
        val vIdleMv: Int = 0,
        val vLoadMv: Int = 0,
        val vRecoveryMv: Int = 0,
        val iIdleMa: Int = 0,
        val iLoadMa: Int = 0,
        val drainedMah: Double = 0.0,
        val tempC: Double = 25.0,
        val socStart: Int = 0,
        val socEnd: Int = 0,
        val isDualCell: Boolean = false,
        val hasCurrentSensor: Boolean = true,
        val currentSource: String = "",
        val preflightWarnings: List<String> = emptyList()
    )

    fun normalizeVoltageMv(raw: Int): Int {
        if (raw <= 0) return 0
        return when {
            raw in 2..10 -> raw * 1000           // Whole Volts (e.g. Oppo/MTK ColorOS returning 3 or 4)
            raw in 20..95 -> raw * 100           // Decivolts (1S or 2S)
            raw in 250..950 -> raw * 10          // Centivolts (1S or 2S)
            raw in 2000..10_000 -> raw           // Standard millivolts (1S 2.8–4.6V or 2S 5.8–9.4V)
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
            if ((mv in 2800..4650 || mv in 5800..9400) && raw !in 2..10) return mv to true
        }
        val intent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val extraRaw = intent?.getIntExtra(BatteryManager.EXTRA_VOLTAGE, 0) ?: 0
        val mv = normalizeVoltageMv(extraRaw)
        val isPrecise = (mv in 2800..4650 || mv in 5800..9400) && extraRaw !in 2..10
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
     * 35-Second 2-Pulse Micro-HPPC Battery Diagnostic (MobiMarket Battery Lab v3):
     * - Phase 1 (5s): Baseline idle stabilization (V_idle1, I_idle1)
     * - Phase 2 (10s): Pulse 1 (100% multi-core CPU load) -> plateau V_load1, I_load1
     * - Phase 3 (5s): Relaxation 1 -> V_rec1, I_rec1
     * - Phase 4 (10s): Pulse 2 (100% multi-core CPU load) -> plateau V_load2, I_load2
     * - Phase 5 (5s): Relaxation 2 -> V_rec2, I_rec2 + dynamic CHARGE_COUNTER authenticity audit
     *
     * Never mixes fabricated OCV errors into DCIR, applies bidirectional Arrhenius compensation
     * to 25°C, SOC bath-tub compensation, and PCM-aware capacity normalization.
     */
    fun runHppcBatteryDiagnostic(
        context: Context,
        onProgress: (UnifiedBatteryTestProgress) -> Unit = {}
    ): HppcBatteryTestResult? {
        val bm = context.getSystemService(Context.BATTERY_SERVICE) as? BatteryManager ?: return null
        val initIntent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val plugged = initIntent?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0
        if (plugged != 0) {
            return HppcBatteryTestResult(isChargerConnectedError = true)
        }

        val initialSnapshot = collect(context)
        val socStart = initialSnapshot.batteryLevel.coerceIn(0, 100)
        if (socStart < 10) {
            return HppcBatteryTestResult(isLowSocError = true, socStart = socStart)
        }

        val designMah = initialSnapshot.batteryDesignMah ?: 4500
        val tempC = initialSnapshot.batteryTempC
        val isDualCell = initialSnapshot.batteryIsDualCell
        val voltageDivisor = if (isDualCell) 2 else 1

        val preflightWarnings = mutableListOf<String>()
        if (socStart < 20) preflightWarnings.add("Низький заряд ($socStart%) — застосовано SOC-корекцію опору")
        if (socStart > 90) preflightWarnings.add("Високий заряд ($socStart%) — легка корекція верхнього коліна")
        if (tempC < 18.0 || tempC > 35.0) preflightWarnings.add("Температура ${tempC}°C — застосовано Арреніус-корекцію до 25°C")

        val chargeCounterStartMah = normalizeChargeMah(
            runCatching { bm.getLongProperty(BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER) }.getOrDefault(Long.MIN_VALUE)
        )

        data class SampleTick(val cellMv: Int, val isPreciseV: Boolean, val cellMa: Int?, val soc: Int, val src: String)
        fun sample(): SampleTick {
            val intent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
            val vPair = readRealtimeVoltageWithPrecision(context)
            val cellMv = if (vPair.first >= 5800) vPair.first / 2 else vPair.first / voltageDivisor
            val lvl = intent?.getIntExtra(BatteryManager.EXTRA_LEVEL, socStart) ?: socStart
            val reading = readRealtimeCurrent(
                context = context,
                isChargingHint = false,
                isDischargingHint = true,
                allowUsbBusFallback = false
            )
            val realMa = if (reading.domain == BatteryMathEngine.CurrentDomain.CELL ||
                reading.domain == BatteryMathEngine.CurrentDomain.COULOMB_DELTA
            ) {
                reading.signedMa?.let { kotlin.math.abs(it).coerceIn(20, 8000) }
            } else null
            return SampleTick(cellMv, vPair.second, realMa, lvl, reading.source)
        }

        val totalSteps = 140 // 35s * 4 ticks/sec
        var currentStep = 0
        var lastCurrSrc = ""
        var totalDrainedMah = 0.0
        var realCurrentSamples = 0
        var lastTickMs = System.currentTimeMillis()
        var socEnd = socStart

        fun recordSample(phaseTitle: String, detail: String): SampleTick {
            currentStep++
            onProgress(
                UnifiedBatteryTestProgress(
                    phaseTitle = phaseTitle,
                    detailText = detail,
                    progress = (currentStep.toFloat() / totalSteps.toFloat()).coerceIn(0f, 1f)
                )
            )
            Thread.sleep(250)
            val nowMs = System.currentTimeMillis()
            val dtHours = ((nowMs - lastTickMs).coerceIn(50L, 1500L)) / 3_600_000.0
            lastTickMs = nowMs
            val tick = sample()
            lastCurrSrc = tick.src
            socEnd = tick.soc
            if (tick.cellMa != null) {
                realCurrentSamples++
                totalDrainedMah += tick.cellMa * dtHours
            }
            return tick
        }

        fun runCpuLoadPulse(
            pulseIndex: Int,
            ticks: Int = 40
        ): Pair<List<Int>, List<Int>> {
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
            val plateauV = mutableListOf<Int>()
            val plateauI = mutableListOf<Int>()
            try {
                for (step in 1..ticks) {
                    val sec = step / 4
                    val tick = recordSample(
                        phaseTitle = "Імпульс $pulseIndex/2: Навантаження 100% CPU ($sec/10 с)",
                        detail = "Вимір просідання ΔV та струму ΔI (${round2(totalDrainedMah)} mAh)..."
                    )
                    // Final 4s plateau (steps 25..40) so slower ADC filters settle
                    if (step >= 25) {
                        if (tick.isPreciseV && tick.cellMv in 2800..4650) plateauV.add(tick.cellMv)
                        tick.cellMa?.let { plateauI.add(it) }
                    }
                }
            } finally {
                running.set(false)
                workers.forEach { runCatching { it.join(300) } }
            }
            return plateauV to plateauI
        }

        // Phase 1: Baseline Idle (5s = 20 ticks)
        val idle1V = mutableListOf<Int>()
        val idle1I = mutableListOf<Int>()
        for (step in 1..20) {
            val tick = recordSample(
                phaseTitle = "Фаза 1/5: Стабілізація спокою (${step / 4}/5 с)",
                detail = "Фіксація базової напруги OCV та струму простою..."
            )
            if (step >= 6) {
                if (tick.isPreciseV && tick.cellMv in 2800..4650) idle1V.add(tick.cellMv)
                tick.cellMa?.let { idle1I.add(it) }
            }
        }

        // Phase 2: Pulse 1 (10s = 40 ticks)
        val (load1V, load1I) = runCpuLoadPulse(pulseIndex = 1, ticks = 40)

        // Phase 3: Relaxation 1 (5s = 20 ticks)
        val rec1V = mutableListOf<Int>()
        val rec1I = mutableListOf<Int>()
        for (step in 1..20) {
            val tick = recordSample(
                phaseTitle = "Фаза 3/5: Релаксація 1 (${step / 4}/5 с)",
                detail = "Замір відновлення напруги після 1-го імпульсу..."
            )
            if (step >= 10) {
                if (tick.isPreciseV && tick.cellMv in 2800..4650) rec1V.add(tick.cellMv)
                tick.cellMa?.let { rec1I.add(it) }
            }
        }

        // Phase 4: Pulse 2 (10s = 40 ticks)
        val (load2V, load2I) = runCpuLoadPulse(pulseIndex = 2, ticks = 40)

        // Phase 5: Relaxation 2 (5s = 20 ticks)
        val rec2V = mutableListOf<Int>()
        val rec2I = mutableListOf<Int>()
        for (step in 1..20) {
            val tick = recordSample(
                phaseTitle = "Фаза 5/5: Релаксація 2 та аудит лічильника (${step / 4}/5 с)",
                detail = "Крос-перевірка відтворюваності DCIR та CHARGE_COUNTER..."
            )
            if (step >= 10) {
                if (tick.isPreciseV && tick.cellMv in 2800..4650) rec2V.add(tick.cellMv)
                tick.cellMa?.let { rec2I.add(it) }
            }
        }

        val chargeCounterEndMah = normalizeChargeMah(
            runCatching { bm.getLongProperty(BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER) }.getOrDefault(Long.MIN_VALUE)
        )

        val hasPreciseV = idle1V.isNotEmpty() && load1V.isNotEmpty()
        val hasCurrent = realCurrentSamples >= 12 && load1I.isNotEmpty()

        val vIdle1 = medianOf(idle1V)
        val iIdle1 = if (idle1I.isNotEmpty()) idle1I.average().roundToInt() else 0
        val vLoad1 = medianOf(load1V)
        val iLoad1 = if (load1I.isNotEmpty()) load1I.average().roundToInt() else 0
        val vRec1 = medianOf(rec1V)
        val iRec1 = if (rec1I.isNotEmpty()) rec1I.average().roundToInt() else iIdle1
        val vLoad2 = medianOf(load2V)
        val iLoad2 = if (load2I.isNotEmpty()) load2I.average().roundToInt() else 0
        val vRec2 = medianOf(rec2V)
        val iRec2 = if (rec2I.isNotEmpty()) rec2I.average().roundToInt() else iIdle1

        val pulse1 = if (hasPreciseV && hasCurrent) {
            BatteryMathEngine.HppcPulseMeasurement(
                vIdleMv = vIdle1, iIdleMa = iIdle1,
                vLoadMv = vLoad1, iLoadMa = iLoad1,
                vRecoveryMv = vRec1.takeIf { it > 0 } ?: vIdle1, iRecoveryMa = iRec1
            )
        } else null

        val pulse2 = if (hasPreciseV && hasCurrent && load2V.isNotEmpty() && load2I.isNotEmpty()) {
            BatteryMathEngine.HppcPulseMeasurement(
                vIdleMv = vRec1.takeIf { it > 0 } ?: vIdle1, iIdleMa = iRec1,
                vLoadMv = vLoad2, iLoadMa = iLoad2,
                vRecoveryMv = vRec2.takeIf { it > 0 } ?: vRec1, iRecoveryMa = iRec2
            )
        } else null

        val eval = BatteryMathEngine.evaluateHppcPulses(
            pulse1 = pulse1,
            pulse2 = pulse2,
            tempC = tempC,
            socPct = socEnd,
            designMah = designMah
        )

        val counterAuth = BatteryMathEngine.evaluateCounterAuthenticity(
            socStart = socStart,
            socEnd = socEnd,
            drainedMah = totalDrainedMah,
            counterStartMah = chargeCounterStartMah,
            counterEndMah = chargeCounterEndMah
        )

        // Persist HPPC & Counter authenticity into unified Battery Lab v3 prefs
        val editor = context.getSharedPreferences(BATTERY_LAB_PREFS, Context.MODE_PRIVATE).edit()
            .putString("device_fp", deviceBatteryFingerprint())
        if (counterAuth != BatteryMathEngine.CounterAuthenticity.UNKNOWN) {
            editor.putString("counter_auth", counterAuth.code)
        }
        eval.normalizedDcir?.let { nd ->
            editor
                .putInt("hppc_dcir_raw_mohm", nd.rawMohm)
                .putInt("hppc_dcir_norm_mohm", nd.normalized4500Mohm)
                .putString("hppc_power_grade", nd.powerGradeUk)
                .putInt("hppc_fallback_pct", nd.fallbackHealthPct)
                .putBoolean("hppc_unstable", !eval.isStable)
        }
        editor.apply()

        return HppcBatteryTestResult(
            isChargerConnectedError = false,
            isLowSocError = false,
            rawDcirMohm = eval.combinedRawMohm ?: 0,
            normalizedDcirMohm = eval.normalizedDcir?.normalized4500Mohm ?: 0,
            asrMohmAh = eval.normalizedDcir?.asrMohmAh ?: 0,
            pulse1Mohm = eval.pulse1Mohm,
            pulse2Mohm = eval.pulse2Mohm,
            isStable = eval.isStable,
            powerGradeUk = eval.normalizedDcir?.powerGradeUk ?: "",
            fallbackHealthPct = eval.normalizedDcir?.fallbackHealthPct ?: 0,
            counterAuthenticity = counterAuth,
            vIdleMv = vIdle1,
            vLoadMv = vLoad1,
            vRecoveryMv = vRec2.takeIf { it > 0 } ?: vRec1,
            iIdleMa = iIdle1,
            iLoadMa = if (iLoad2 > 0) ((iLoad1 + iLoad2) / 2) else iLoad1,
            drainedMah = round2(totalDrainedMah),
            tempC = tempC,
            socStart = socStart,
            socEnd = socEnd,
            isDualCell = isDualCell,
            hasCurrentSensor = hasCurrent,
            currentSource = lastCurrSrc,
            preflightWarnings = preflightWarnings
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
            "SM-F956" to "Galaxy Z Fold6",

            // Xiaomi / Redmi / POCO popular technical codes & board codenames
            "2201117SY" to "Redmi Note 11S",
            "2201117SG" to "Redmi Note 11S",
            "2201117SI" to "Redmi Note 11S",
            "2201117SL" to "Redmi Note 11S",
            "2201117TY" to "Redmi Note 11S",
            "FLEUR" to "Redmi Note 11S",
            "MIEL" to "Redmi Note 11S",
            "2201117TG" to "Redmi Note 11",
            "2201117TI" to "Redmi Note 11",
            "2201117TL" to "Redmi Note 11",
            "SPES" to "Redmi Note 11",
            "SPESN" to "Redmi Note 11",
            "2201116TG" to "Redmi Note 11 Pro",
            "2201116SG" to "Redmi Note 11 Pro 5G",
            "VIVA" to "Redmi Note 11 Pro",
            "VEUX" to "Redmi Note 11 Pro 5G",
            "23021RAAEG" to "Redmi Note 12",
            "23021RAA2Y" to "Redmi Note 12",
            "TAPAS" to "Redmi Note 12",
            "TOPAZ" to "Redmi Note 12",
            "2303CRA44A" to "Redmi Note 12S",
            "23030RAC7Y" to "Redmi Note 12S",
            "SEA" to "Redmi Note 12S",
            "22101316G" to "Redmi Note 12 Pro 5G",
            "RUBY" to "Redmi Note 12 Pro 5G",
            "23129RAA4G" to "Redmi Note 13",
            "SAPPHIRE" to "Redmi Note 13",
            "2312DRA50G" to "Redmi Note 13 Pro 5G",
            "GARNET" to "Redmi Note 13 Pro 5G",
            "23090RA98G" to "Redmi Note 13 Pro+ 5G",
            "ZIRCON" to "Redmi Note 13 Pro+ 5G",
            "23053RN02Y" to "Redmi 12",
            "23053RN02A" to "Redmi 12",
            "FIRE" to "Redmi 12",
            "22120RN86G" to "Redmi 12C",
            "EARTH" to "Redmi 12C",
            "2404ARN45A" to "Redmi 13",
            "24040RN64Y" to "Redmi 13",
            "MOON" to "Redmi 13",
            "23100RN82L" to "Redmi 13C",
            "23106RN0DA" to "Redmi 13C",
            "GALE" to "Redmi 13C",
            "2409BRN2CY" to "Redmi 14C",
            "2409BRN2CG" to "Redmi 14C",
            "2409BRN2CA" to "Redmi 14C",
            "LAKE" to "Redmi 14C",
            "23028RN4DG" to "Redmi A2",
            "23129RN51X" to "Redmi A3",
            "24049RN28L" to "Redmi A3",
            "M2101K6G" to "Redmi Note 10 Pro",
            "SWEET" to "Redmi Note 10 Pro",
            "M2101K7AG" to "Redmi Note 10",
            "MOJITO" to "Redmi Note 10",
            "M2101K7BG" to "Redmi Note 10S",
            "ROSEMARY" to "Redmi Note 10S",
            "2311DRK48G" to "POCO X6 Pro 5G",
            "DUCHAMP" to "POCO X6 Pro 5G",
            "23122PCD1G" to "POCO X6 5G",
            "23117RA68G" to "POCO M6 Pro",
            "24069PC21G" to "POCO F6"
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
