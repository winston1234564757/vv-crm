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

    fun placeholder(): SystemInfoSnapshot = SystemInfoSnapshot(
        brand = Build.BRAND.replaceFirstChar { it.uppercase() },
        model = Build.MODEL,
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
        val voltageMv = batteryIntent?.getIntExtra(BatteryManager.EXTRA_VOLTAGE, 0) ?: 0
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
            batteryIntent?.getIntExtra(BatteryManager.EXTRA_CYCLE_COUNT, -1)?.takeIf { it >= 0 }
        } else {
            readSysfsInt("/sys/class/power_supply/battery/cycle_count")
        }

        val designMah = readDesignCapacityMah(context)
        val fgFullCapNom = readSysfsInt("/sys/class/power_supply/battery/fg_fullcapnom")
            ?.let { raw -> if (raw > 50_000) raw / 1000 else raw }
            ?.takeIf { it in 500..20_000 }
        val sysfsFullMah = readSysfsInt("/sys/class/power_supply/battery/charge_full")
            ?.let { raw -> if (raw > 50_000) raw / 1000 else raw }
            ?.takeIf { it in 500..20_000 }

        val fuelGaugePct = runCatching {
            batteryManager.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
        }.getOrDefault(-1).takeIf { it in 5..100 } ?: batteryPct

        val gaugeFullMah = if (chargeCounterMah != null && fuelGaugePct in 5..100) {
            (chargeCounterMah / (fuelGaugePct / 100.0)).roundToInt().takeIf { it in 500..20_000 }
        } else null

        val (estimatedFullMah, estimateSource) = when {
            fgFullCapNom != null -> fgFullCapNom to "Samsung Fuel Gauge (fg_fullcapnom)"
            sysfsFullMah != null -> sysfsFullMah to "Kernel Fuel Gauge (charge_full)"
            gaugeFullMah != null -> gaugeFullMah to "Coulomb Counter (миттєва оцінка)"
            else -> null to ""
        }

        val realHealthPct = if (designMah != null && designMah > 0 && estimatedFullMah != null) {
            ((estimatedFullMah.toDouble() / designMah.toDouble()) * 100.0).roundToInt().coerceIn(1, 100)
        } else null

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
            val ignored = setOf(
                "com.google.android.gms",
                "com.samsung.android.fmm",
                "com.android.settings"
            )
            dpm?.activeAdmins?.count { it.packageName !in ignored } ?: 0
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

        return SystemInfoSnapshot(
            brand = Build.BRAND.replaceFirstChar { it.uppercase() },
            model = Build.MODEL,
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

    private fun round2(value: Double): Double = (value * 100.0).roundToInt() / 100.0
}
