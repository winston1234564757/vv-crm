package com.vvcrm.diagnostics.diagnostics

import android.annotation.SuppressLint
import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.BatteryManager
import android.os.Build
import android.os.Environment
import android.os.StatFs
import android.provider.Settings
import android.telephony.TelephonyManager
import androidx.core.content.ContextCompat
import com.vvcrm.diagnostics.model.SystemInfoSnapshot
import java.io.File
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
            isRooted = rootReasons.isNotEmpty(),
            rootIndicators = rootReasons,
            bootloaderStatus = bootloaderStatus,
            usbDebuggingEnabled = adbEnabled,
            suggestedRamLabel = guessRamBucket(ramTotalGb),
            suggestedStorageLabel = guessStorageBucket(storageTotalGb)
        )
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

    private fun round2(value: Double): Double = (value * 100.0).roundToInt() / 100.0
}
