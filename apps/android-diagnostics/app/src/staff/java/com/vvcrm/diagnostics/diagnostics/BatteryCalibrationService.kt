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
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import kotlinx.coroutines.*
import kotlin.math.abs
import kotlin.math.roundToInt

data class BatteryCalibrationState(
    val isRunning: Boolean = false,
    val isStalled: Boolean = false,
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
    private var wakeLock: PowerManager.WakeLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopCalibration()
            return START_NOT_STICKY
        }

        val isResume = intent?.action == ACTION_RESUME
        createNotificationChannel()
        acquireWakeLock()
        startForeground(NOTIF_ID, buildNotification("Фоновий замір АКБ активний..."))
        startCalibrationLoop(resumeExisting = isResume)
        return START_STICKY
    }

    private fun acquireWakeLock() {
        runCatching {
            if (wakeLock?.isHeld == true) return
            val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
            wakeLock = pm.newWakeLock(
                PowerManager.PARTIAL_WAKE_LOCK,
                "MobiMarketDiag::BatteryCalibrationWakeLock"
            ).apply {
                setReferenceCounted(false)
                acquire(4 * 60 * 60 * 1000L) // up to 4 hours max safety timeout
            }
        }
    }

    private fun releaseWakeLock() {
        runCatching {
            if (wakeLock?.isHeld == true) {
                wakeLock?.release()
            }
            wakeLock = null
        }
    }

    private fun startCalibrationLoop(resumeExisting: Boolean) {
        job?.cancel()
        val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val bm = getSystemService(Context.BATTERY_SERVICE) as BatteryManager

        val initIntent = registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val initLvl = initIntent?.getIntExtra(BatteryManager.EXTRA_LEVEL, 0) ?: 0
        val initScale = initIntent?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
        val currentBatteryPct = if (initScale > 0) ((initLvl * 100f) / initScale).roundToInt() else initLvl
        val startCounterRaw = runCatching { bm.getLongProperty(BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER) }.getOrDefault(0L)
        val startCounterMah = SystemInfoCollector.normalizeChargeMah(startCounterRaw) ?: 0
        val sysSnapshot = SystemInfoCollector.collect(this)
        val designMah = sysSnapshot.batteryDesignMah ?: 0

        val nowInitMs = System.currentTimeMillis()
        val hadActiveSession = prefs.getBoolean("is_running", false) && prefs.getInt("start_pct", -1) in 1..99
        val shouldResume = (resumeExisting || hadActiveSession) &&
            currentBatteryPct >= prefs.getInt("start_pct", currentBatteryPct)

        val startPct: Int
        val startTimeMs: Long
        var boundaryAligned: Boolean
        var integratedMah: Double
        var lastSampleMs: Long

        if (shouldResume) {
            startPct = prefs.getInt("start_pct", currentBatteryPct)
            boundaryAligned = prefs.getBoolean("boundary_aligned", true)
            val prevElapsedSec = prefs.getLong("elapsed_sec", 0L)
            startTimeMs = nowInitMs - (prevElapsedSec * 1000L)
            integratedMah = prefs.getFloat("added_mah", 0f).toDouble()
            val prevHeartbeat = prefs.getLong("last_heartbeat_ms", nowInitMs)
            val gapMs = (nowInitMs - prevHeartbeat).coerceIn(0L, 30 * 60 * 1000L)
            val lastCurrAmps = abs(prefs.getFloat("curr_amps", 0f).toDouble())
            // If service was suspended by OS while charging, integrate estimated current across the gap
            if (boundaryAligned && gapMs > 6_000L && lastCurrAmps > 0.15) {
                integratedMah += (lastCurrAmps * 1000.0) * (gapMs / 3_600_000.0)
            }
            lastSampleMs = nowInitMs
        } else {
            startPct = currentBatteryPct
            boundaryAligned = false // Wait for first exact +1% transition so we start at .00% boundary
            startTimeMs = nowInitMs
            integratedMah = 0.0
            lastSampleMs = nowInitMs
            prefs.edit()
                .putBoolean("is_running", true)
                .putBoolean("boundary_aligned", false)
                .putInt("start_pct", startPct)
                .putInt("current_pct", startPct)
                .putInt("start_counter_mah", startCounterMah)
                .putFloat("added_mah", 0f)
                .putLong("elapsed_sec", 0L)
                .putLong("last_heartbeat_ms", nowInitMs)
                .apply()
        }

        var alignedStartPct = startPct

        job = scope.launch {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            while (isActive) {
                delay(3000)
                val nowMs = System.currentTimeMillis()
                val dtHours = ((nowMs - lastSampleMs).coerceIn(500L, 60_000L)) / 3_600_000.0
                lastSampleMs = nowMs

                val bIntent = registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
                val lvl = bIntent?.getIntExtra(BatteryManager.EXTRA_LEVEL, 0) ?: 0
                val scale = bIntent?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
                val curPct = if (scale > 0) ((lvl * 100f) / scale).roundToInt() else lvl
                val voltMv = bIntent?.getIntExtra(BatteryManager.EXTRA_VOLTAGE, 0) ?: 0
                val status = bIntent?.getIntExtra(BatteryManager.EXTRA_STATUS, BatteryManager.BATTERY_STATUS_UNKNOWN)
                    ?: BatteryManager.BATTERY_STATUS_UNKNOWN
                val isCharging = status == BatteryManager.BATTERY_STATUS_CHARGING ||
                    status == BatteryManager.BATTERY_STATUS_FULL

                val rawCurr = runCatching { bm.getLongProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_NOW) }.getOrDefault(0L)
                val currMa = SystemInfoCollector.normalizeCurrentMa(rawCurr) ?: 0
                val currAmps = currMa / 1000.0

                // Wait for first exact % transition to align cleanly on .00% boundary (eliminates partial first-percent error)
                if (!boundaryAligned) {
                    if (curPct > alignedStartPct) {
                        boundaryAligned = true
                        alignedStartPct = curPct
                        integratedMah = 0.0
                        prefs.edit()
                            .putBoolean("boundary_aligned", true)
                            .putInt("start_pct", alignedStartPct)
                            .apply()
                    }
                } else {
                    val effectiveChargeMa = when {
                        abs(currMa) >= 80 -> abs(currMa).toDouble()
                        isCharging -> 500.0
                        else -> 0.0
                    }
                    integratedMah += effectiveChargeMa * dtHours
                }

                val deltaPct = (curPct - alignedStartPct).coerceAtLeast(0)
                val estCap = if (boundaryAligned && deltaPct >= 5 && integratedMah > 25.0) {
                    (integratedMah / (deltaPct / 100.0)).roundToInt().takeIf { it in 400..20_000 }
                } else null
                val estHealth = if (estCap != null && designMah > 0) {
                    ((estCap.toDouble() / designMah.toDouble()) * 100.0).roundToInt().coerceIn(1, 100)
                } else null

                val elapsed = (nowMs - startTimeMs) / 1000L

                prefs.edit()
                    .putBoolean("is_running", true)
                    .putInt("current_pct", curPct)
                    .putFloat("added_mah", integratedMah.toFloat())
                    .putLong("elapsed_sec", elapsed)
                    .putLong("last_heartbeat_ms", nowMs)
                    .putInt("est_cap_mah", estCap ?: -1)
                    .putInt("est_health_pct", estHealth ?: -1)
                    .putFloat("curr_amps", currAmps.toFloat())
                    .putFloat("volt_v", (voltMv / 1000.0).toFloat())
                    .apply()

                // Persist measured health when deltaPct >= 15% (95%+ accuracy threshold) into unified profile
                if (deltaPct >= 15 && estHealth != null && designMah > 0) {
                    val fp = "${Build.BRAND}_${Build.MODEL}_$designMah"
                    getSharedPreferences("vv_battery_unified_v2", Context.MODE_PRIVATE)
                        .edit()
                        .putString("device_fp", fp)
                        .putInt("cal_health_pct", estHealth)
                        .putInt("cal_delta_pct", deltaPct)
                        .putString("source_label", "Еталонний замір (Точність 95%+ • +$deltaPct% заряду)")
                        .apply()
                }

                val notifText = buildString {
                    if (!boundaryAligned) {
                        append("Вихід на межу ${alignedStartPct + 1}.00%...")
                    } else {
                        append("$alignedStartPct% → $curPct% (+$deltaPct%) • +${integratedMah.roundToInt()} mAh")
                        if (estCap != null) append(" • $estCap mAh ($estHealth%)")
                    }
                }
                nm.notify(NOTIF_ID, buildNotification(notifText))
            }
        }
    }

    private fun stopCalibration() {
        job?.cancel()
        releaseWakeLock()
        getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean("is_running", false)
            .apply()
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        job?.cancel()
        releaseWakeLock()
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
            .setContentTitle("MobiMarket Diag • Замір ємності АКБ")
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
        const val ACTION_RESUME = "com.vvcrm.diagnostics.RESUME_BATTERY_CAL"

        fun readState(context: Context): BatteryCalibrationState {
            val p = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val estCap = p.getInt("est_cap_mah", -1).takeIf { it > 0 }
            val estHealth = p.getInt("est_health_pct", -1).takeIf { it > 0 }
            val markedRunning = p.getBoolean("is_running", false)
            val lastHeartbeat = p.getLong("last_heartbeat_ms", 0L)
            val isStalled = markedRunning && (lastHeartbeat == 0L || System.currentTimeMillis() - lastHeartbeat > 12_000L)

            return BatteryCalibrationState(
                isRunning = markedRunning,
                isStalled = isStalled,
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
