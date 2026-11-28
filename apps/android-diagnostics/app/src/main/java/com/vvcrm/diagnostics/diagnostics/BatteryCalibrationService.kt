package com.vvcrm.diagnostics.diagnostics

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import kotlinx.coroutines.*
import kotlin.math.abs
import kotlin.math.roundToInt

data class BatteryCalibrationState(
    val isRunning: Boolean = false,
    val startPct: Int = 0,
    val currentPct: Int = 0,
    val startChargeCounterMah: Int = 0,
    val addedMah: Double = 0.0,
    val elapsedSec: Long = 0L,
    val estimatedCapacityMah: Int? = null,
    val estimatedHealthPct: Int? = null,
    val currentAmps: Double = 0.0,
    val voltageV: Double = 0.0
)

class BatteryCalibrationService : Service() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var job: Job? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopCalibration()
            return START_NOT_STICKY
        }

        createNotificationChannel()
        startForeground(NOTIF_ID, buildNotification("Запуск фонового заміру АКБ..."))
        startCalibrationLoop()
        return START_STICKY
    }

    private fun startCalibrationLoop() {
        job?.cancel()
        val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val bm = getSystemService(Context.BATTERY_SERVICE) as BatteryManager

        val initIntent = registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val initLvl = initIntent?.getIntExtra(BatteryManager.EXTRA_LEVEL, 0) ?: 0
        val initScale = initIntent?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
        val startPct = if (initScale > 0) ((initLvl * 100f) / initScale).roundToInt() else initLvl
        val startCounterRaw = runCatching { bm.getLongProperty(BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER) }.getOrDefault(0L)
        val startCounterMah = SystemInfoCollector.normalizeChargeMah(startCounterRaw) ?: 0
        val designMah = SystemInfoCollector.collect(this).batteryDesignMah ?: 0

        val startTimeMs = System.currentTimeMillis()
        var integratedMah = 0.0
        var lastSampleMs = startTimeMs

        prefs.edit()
            .putBoolean("is_running", true)
            .putInt("start_pct", startPct)
            .putInt("current_pct", startPct)
            .putInt("start_counter_mah", startCounterMah)
            .putFloat("added_mah", 0f)
            .putLong("elapsed_sec", 0L)
            .apply()

        job = scope.launch {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            while (isActive) {
                delay(4000)
                val nowMs = System.currentTimeMillis()
                val dtHours = (nowMs - lastSampleMs) / 3_600_000.0
                lastSampleMs = nowMs

                val bIntent = registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
                val lvl = bIntent?.getIntExtra(BatteryManager.EXTRA_LEVEL, 0) ?: 0
                val scale = bIntent?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
                val curPct = if (scale > 0) ((lvl * 100f) / scale).roundToInt() else lvl
                val voltMv = bIntent?.getIntExtra(BatteryManager.EXTRA_VOLTAGE, 0) ?: 0

                val rawCurr = runCatching { bm.getLongProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_NOW) }.getOrDefault(0L)
                val currMa = SystemInfoCollector.normalizeCurrentMa(rawCurr) ?: 0
                val currAmps = currMa / 1000.0

                val curCounterRaw = runCatching { bm.getLongProperty(BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER) }.getOrDefault(0L)
                val curCounterMah = SystemInfoCollector.normalizeChargeMah(curCounterRaw) ?: 0

                // Prefer hardware coulomb counter delta when available, fallback to current integration
                val counterDelta = if (startCounterMah > 0 && curCounterMah > startCounterMah) {
                    (curCounterMah - startCounterMah).toDouble()
                } else {
                    integratedMah += abs(currMa) * dtHours
                    integratedMah
                }

                val deltaPct = abs(curPct - startPct)
                val estCap = if (deltaPct >= 10 && counterDelta > 50.0) {
                    (counterDelta / (deltaPct / 100.0)).roundToInt().takeIf { it in 800..20_000 }
                } else null
                val estHealth = if (estCap != null && designMah > 0) {
                    ((estCap.toDouble() / designMah.toDouble()) * 100.0).roundToInt().coerceIn(1, 100)
                } else null

                val elapsed = (nowMs - startTimeMs) / 1000L

                prefs.edit()
                    .putBoolean("is_running", true)
                    .putInt("current_pct", curPct)
                    .putFloat("added_mah", counterDelta.toFloat())
                    .putLong("elapsed_sec", elapsed)
                    .putInt("est_cap_mah", estCap ?: -1)
                    .putInt("est_health_pct", estHealth ?: -1)
                    .putFloat("curr_amps", currAmps.toFloat())
                    .putFloat("volt_v", (voltMv / 1000.0).toFloat())
                    .apply()

                val notifText = buildString {
                    append("$startPct% → $curPct% • +${counterDelta.roundToInt()} mAh")
                    if (estCap != null) append(" • Оцінка: $estCap mAh (${estHealth ?: 0}%)")
                }
                nm.notify(NOTIF_ID, buildNotification(notifText))
            }
        }
    }

    private fun stopCalibration() {
        job?.cancel()
        getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean("is_running", false)
            .apply()
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        job?.cancel()
        scope.cancel()
        super.onDestroy()
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Калібрування АКБ",
                NotificationManager.IMPORTANCE_LOW
            )
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(text: String): Notification {
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("МобіМаркет • Фоновий замір АКБ")
            .setContentText(text)
            .setSmallIcon(android.R.drawable.ic_lock_idle_charging)
            .setOngoing(true)
            .build()
    }

    companion object {
        const val PREFS_NAME = "vv_battery_cal_prefs"
        const val CHANNEL_ID = "battery_calibration_channel"
        const val NOTIF_ID = 4041
        const val ACTION_STOP = "com.vvcrm.diagnostics.STOP_BATTERY_CAL"

        fun readState(context: Context): BatteryCalibrationState {
            val p = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val estCap = p.getInt("est_cap_mah", -1).takeIf { it > 0 }
            val estHealth = p.getInt("est_health_pct", -1).takeIf { it > 0 }
            return BatteryCalibrationState(
                isRunning = p.getBoolean("is_running", false),
                startPct = p.getInt("start_pct", 0),
                currentPct = p.getInt("current_pct", 0),
                startChargeCounterMah = p.getInt("start_counter_mah", 0),
                addedMah = p.getFloat("added_mah", 0f).toDouble(),
                elapsedSec = p.getLong("elapsed_sec", 0L),
                estimatedCapacityMah = estCap,
                estimatedHealthPct = estHealth,
                currentAmps = p.getFloat("curr_amps", 0f).toDouble(),
                voltageV = p.getFloat("volt_v", 0f).toDouble()
            )
        }

        fun resetState(context: Context) {
            context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit().clear().apply()
        }
    }
}
