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
import kotlin.math.roundToInt

data class BatteryCalibrationState(
    val isRunning: Boolean = false,
    val isStalled: Boolean = false,
    val isBoundaryAligned: Boolean = false,
    val isInterrupted: Boolean = false,
    val isCompletedAtLinearCap: Boolean = false,
    val startPct: Int = 0,
    val currentPct: Int = 0,
    val lastBoundaryPct: Int = 0,
    val boundaryCount: Int = 0,
    val addedMah: Double = 0.0,
    val elapsedSec: Long = 0L,
    val lostGapSec: Long = 0L,
    val estimatedCapacityMah: Int? = null,
    val estimatedHealthPct: Int? = null,
    val rSquared: Double? = null,
    val confidenceGradeCode: String = "NONE",
    val currentAmps: Double = 0.0,
    val voltageV: Double = 0.0,
    val isSensorBlocked: Boolean = false,
    val statusNote: String = ""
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
                acquire(4 * 60 * 60 * 1000L)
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

        // Dual-Cell 2S series packs report cell-level current (~1/2 of equivalent 1S mAh rating)
        val capacityMultiplier = if (sysSnapshot.batteryIsDualCell) 2.0 else 1.0

        val nowInitMs = System.currentTimeMillis()
        val hadActiveSession = prefs.getBoolean("is_running", false) && prefs.getInt("start_pct", -1) in 1..99
        val shouldResume = (resumeExisting || hadActiveSession) &&
            currentBatteryPct >= prefs.getInt("start_pct", currentBatteryPct) &&
            !prefs.getBoolean("is_interrupted", false) &&
            !prefs.getBoolean("completed_linear_cap", false)

        var alignedStartPct: Int
        var lastBoundaryPct: Int
        val startTimeMs: Long
        var boundaryAligned: Boolean
        var integratedMah: Double
        var lostGapSec: Long
        var reliableTicks: Int
        var alignedStartCounterMah: Int
        val boundaryPoints = mutableListOf<BatteryMathEngine.BoundaryPoint>()

        if (shouldResume) {
            alignedStartPct = prefs.getInt("start_pct", currentBatteryPct)
            lastBoundaryPct = prefs.getInt("last_boundary_pct", alignedStartPct)
            boundaryAligned = prefs.getBoolean("boundary_aligned", false)
            val prevElapsedSec = prefs.getLong("elapsed_sec", 0L)
            startTimeMs = nowInitMs - (prevElapsedSec * 1000L)
            integratedMah = prefs.getFloat("added_mah", 0f).toDouble()
            lostGapSec = prefs.getLong("lost_gap_sec", 0L)
            reliableTicks = prefs.getInt("reliable_ticks", 0)
            alignedStartCounterMah = prefs.getInt("aligned_start_counter_mah", startCounterMah)
            boundaryPoints.addAll(decodePoints(prefs.getString("boundary_points", "").orEmpty()))

            // Never fabricate fake mAh across Doze/OS suspension gaps — transparently record lost time
            val prevHeartbeat = prefs.getLong("last_heartbeat_ms", nowInitMs)
            val gapSec = ((nowInitMs - prevHeartbeat) / 1000L).coerceAtLeast(0L)
            if (boundaryAligned && gapSec > 15L) {
                lostGapSec += gapSec
            }
        } else {
            alignedStartPct = currentBatteryPct
            lastBoundaryPct = currentBatteryPct
            boundaryAligned = false // Wait for exact +1% transition to lock on .00% boundary
            startTimeMs = nowInitMs
            integratedMah = 0.0
            lostGapSec = 0L
            reliableTicks = 0
            alignedStartCounterMah = startCounterMah
            prefs.edit()
                .clear()
                .putBoolean("is_running", true)
                .putBoolean("boundary_aligned", false)
                .putInt("start_pct", alignedStartPct)
                .putInt("current_pct", currentBatteryPct)
                .putInt("last_boundary_pct", lastBoundaryPct)
                .putInt("aligned_start_counter_mah", alignedStartCounterMah)
                .putFloat("added_mah", 0f)
                .putLong("elapsed_sec", 0L)
                .putLong("lost_gap_sec", 0L)
                .putLong("last_heartbeat_ms", nowInitMs)
                .apply()
        }

        val isSyntheticGauge = sysSnapshot.batteryIsSyntheticCounter
        var lastSampleMs = nowInitMs
        var prevValidCellMa: Double? = null
        var unplugStreakSec = 0.0
        var isInterrupted = false
        var completedAtLinearCap = false
        var statusNote = if (!boundaryAligned) "Очікування першого переходу % для точної межі..." else "Йде замір..."

        job = scope.launch {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            while (isActive) {
                delay(SAMPLE_INTERVAL_MS)
                val nowMs = System.currentTimeMillis()
                val rawDtMs = (nowMs - lastSampleMs).coerceAtLeast(100L)
                lastSampleMs = nowMs

                val bIntent = registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
                val lvl = bIntent?.getIntExtra(BatteryManager.EXTRA_LEVEL, 0) ?: 0
                val scale = bIntent?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
                val curPct = if (scale > 0) ((lvl * 100f) / scale).roundToInt() else lvl
                val rawVoltMv = SystemInfoCollector.readRealtimeVoltageMv(this@BatteryCalibrationService)
                    .takeIf { it > 0 } ?: SystemInfoCollector.normalizeVoltageMv(bIntent?.getIntExtra(BatteryManager.EXTRA_VOLTAGE, 0) ?: 0)
                val cellVoltMv = if (rawVoltMv >= 5800) rawVoltMv / 2 else rawVoltMv
                val status = bIntent?.getIntExtra(BatteryManager.EXTRA_STATUS, BatteryManager.BATTERY_STATUS_UNKNOWN)
                    ?: BatteryManager.BATTERY_STATUS_UNKNOWN
                val plugged = bIntent?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0
                val isCharging = plugged != 0 && (
                    status == BatteryManager.BATTERY_STATUS_CHARGING ||
                        status == BatteryManager.BATTERY_STATUS_FULL
                    )

                // Strictly forbid USB_BUS (VBUS) current from entering battery cell coulometry!
                val currReading = SystemInfoCollector.readRealtimeCurrent(
                    context = this@BatteryCalibrationService,
                    isChargingHint = isCharging,
                    isDischargingHint = !isCharging,
                    allowUsbBusFallback = false
                )
                val isCellCurrentDomain = currReading.domain == BatteryMathEngine.CurrentDomain.CELL ||
                    currReading.domain == BatteryMathEngine.CurrentDomain.COULOMB_DELTA
                val currMa = if (isCellCurrentDomain) currReading.signedMa else null
                val currAmps = (currMa ?: 0) / 1000.0

                val curCounterRaw = runCatching { bm.getLongProperty(BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER) }.getOrDefault(Long.MIN_VALUE)
                val curCounterMah = SystemInfoCollector.normalizeChargeMah(curCounterRaw) ?: 0

                // Check OS suspension gap (> 15s) without inventing fake mAh
                val dtHours: Double
                if (rawDtMs > 15_000L) {
                    if (boundaryAligned) {
                        lostGapSec += rawDtMs / 1000L
                    }
                    prevValidCellMa = null
                    dtHours = 0.0
                } else {
                    dtHours = rawDtMs / 3_600_000.0
                }

                // Session integrity check: charger disconnected or battery discharged
                if (!isCharging) {
                    unplugStreakSec += rawDtMs / 1000.0
                    prevValidCellMa = null
                    if (boundaryAligned && unplugStreakSec >= 6.0) {
                        isInterrupted = true
                        statusNote = "Кабель відключено — сесію зупинено на останній чистій межі ($lastBoundaryPct%)"
                    }
                } else {
                    unplugStreakSec = 0.0
                }

                if (boundaryAligned && curPct < lastBoundaryPct) {
                    isInterrupted = true
                    statusNote = "Зафіксовано розряд ($curPct% < $lastBoundaryPct%) — сесію зупинено для збереження точності"
                }

                if (!isInterrupted && !completedAtLinearCap) {
                    if (!boundaryAligned) {
                        if (curPct > alignedStartPct) {
                            boundaryAligned = true
                            alignedStartPct = curPct
                            lastBoundaryPct = curPct
                            alignedStartCounterMah = curCounterMah
                            integratedMah = 0.0
                            reliableTicks = 0
                            boundaryPoints.clear()
                            boundaryPoints.add(BatteryMathEngine.BoundaryPoint(deltaPct = 0, addedMah = 0.0))
                            statusNote = "Межу $alignedStartPct.00% зафіксовано — збір точок регресії..."
                        } else if (curPct < alignedStartPct) {
                            // If battery dropped before first transition, reset start target
                            alignedStartPct = curPct
                            lastBoundaryPct = curPct
                        }
                    } else if (dtHours > 0.0 && isCharging) {
                        if (currMa != null && currMa > 30) {
                            val effMa = currMa.toDouble() * capacityMultiplier
                            // Trapezoidal integration eliminates rectangle bias on ramping currents
                            val avgMa = if (prevValidCellMa != null) (prevValidCellMa!! + effMa) / 2.0 else effMa
                            integratedMah += avgMa * dtHours
                            prevValidCellMa = effMa
                            reliableTicks++
                        } else if (!isSyntheticGauge && alignedStartCounterMah > 0 && curCounterMah > alignedStartCounterMah) {
                            integratedMah = (curCounterMah - alignedStartCounterMah).toDouble() * capacityMultiplier
                            reliableTicks++
                        }

                        // Exact end-boundary lock on EVERY integer % tick (eliminates +6.6% sawtooth!)
                        if (curPct > lastBoundaryPct && reliableTicks >= 2 && integratedMah > 5.0) {
                            val clampedPct = curPct.coerceAtMost(MAX_LINEAR_SOC)
                            if (clampedPct > lastBoundaryPct) {
                                lastBoundaryPct = clampedPct
                                val deltaFromStart = clampedPct - alignedStartPct
                                boundaryPoints.add(
                                    BatteryMathEngine.BoundaryPoint(
                                        deltaPct = deltaFromStart,
                                        addedMah = integratedMah
                                    )
                                )
                            }
                            if (curPct >= MAX_LINEAR_SOC) {
                                completedAtLinearCap = true
                                statusNote = "Досягнуто лінійної межі $MAX_LINEAR_SOC% (до CV-хвоста) — еталонний замір завершено!"
                            }
                        }
                    }
                }

                val elapsed = (nowMs - startTimeMs) / 1000L
                val lostGapRatio = if (elapsed > 0L) lostGapSec.toDouble() / elapsed.toDouble() else 0.0
                val sensorBlocked = boundaryAligned && isCharging && reliableTicks == 0 && elapsed > 25L

                val regression = BatteryMathEngine.fitCoulombRegression(
                    points = boundaryPoints,
                    designMah = designMah.takeIf { it > 0 },
                    interrupted = isInterrupted,
                    lostGapRatio = lostGapRatio
                )

                val estCap = regression?.estimatedFullMah
                val estHealth = regression?.healthPct
                val r2 = regression?.rSquared
                val grade = regression?.grade ?: BatteryMathEngine.ConfidenceGrade.NONE
                val lockedDeltaPct = (lastBoundaryPct - alignedStartPct).coerceAtLeast(0)

                if (regression != null && regression.deltaPct >= 15 && regression.isLinearValid && estHealth != null) {
                    SystemInfoCollector.saveCalibrationMeasurement(
                        context = this@BatteryCalibrationService,
                        estimatedFullMah = regression.estimatedFullMah,
                        healthPct = estHealth,
                        deltaPct = regression.deltaPct,
                        rSquared = regression.rSquared,
                        grade = grade
                    )
                }

                if (!isInterrupted && !completedAtLinearCap && boundaryAligned) {
                    statusNote = when {
                        sensorBlocked -> "HAL блокує струм комірки — скористайтесь USB-тестером"
                        regression != null && regression.deltaPct >= 25 && regression.grade == BatteryMathEngine.ConfidenceGrade.A_PLUS ->
                            "Еталон A+ готовий (+${regression.deltaPct}% • R²=${"%.3f".format(regression.rSquared)})"
                        regression != null && regression.deltaPct >= 15 ->
                            "Клас A готовий (+${regression.deltaPct}% • R²=${"%.3f".format(regression.rSquared)}) — до +25% для A+"
                        else -> "Зафіксовано $alignedStartPct% → $lastBoundaryPct% (+$lockedDeltaPct% / 15%)"
                    }
                }

                prefs.edit()
                    .putBoolean("is_running", !isInterrupted && !completedAtLinearCap)
                    .putBoolean("boundary_aligned", boundaryAligned)
                    .putBoolean("is_interrupted", isInterrupted)
                    .putBoolean("completed_linear_cap", completedAtLinearCap)
                    .putInt("start_pct", alignedStartPct)
                    .putInt("current_pct", curPct)
                    .putInt("last_boundary_pct", lastBoundaryPct)
                    .putInt("boundary_count", boundaryPoints.size)
                    .putString("boundary_points", encodePoints(boundaryPoints))
                    .putFloat("added_mah", integratedMah.toFloat())
                    .putLong("elapsed_sec", elapsed)
                    .putLong("lost_gap_sec", lostGapSec)
                    .putLong("last_heartbeat_ms", nowMs)
                    .putInt("est_cap_mah", estCap ?: -1)
                    .putInt("est_health_pct", estHealth ?: -1)
                    .putFloat("r_squared", r2?.toFloat() ?: -1f)
                    .putString("grade_code", grade.code)
                    .putFloat("curr_amps", currAmps.toFloat())
                    .putFloat("volt_v", (cellVoltMv / 1000.0).toFloat())
                    .putInt("reliable_ticks", reliableTicks)
                    .putBoolean("sensor_blocked", sensorBlocked)
                    .putString("status_note", statusNote)
                    .apply()

                val notifText = buildString {
                    if (!boundaryAligned) {
                        append("Вихід на точну межу ${alignedStartPct + 1}.00%...")
                    } else if (sensorBlocked) {
                        append("$alignedStartPct% → $curPct% • HAL не віддає струм комірки (USB-тестер)")
                    } else if (isInterrupted || completedAtLinearCap) {
                        append(statusNote)
                    } else {
                        append("$alignedStartPct% → $lastBoundaryPct% (+$lockedDeltaPct%) • +${integratedMah.roundToInt()} mAh")
                        if (estCap != null && estHealth != null) {
                            append(" • $estCap mAh ($estHealth% • ${grade.code})")
                        }
                    }
                }
                nm.notify(NOTIF_ID, buildNotification(notifText))

                if (isInterrupted || completedAtLinearCap) {
                    releaseWakeLock()
                    stopForeground(STOP_FOREGROUND_DETACH)
                    stopSelf()
                    break
                }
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
            .setContentTitle("MobiMarket Diag • Кулонометрія АКБ")
            .setContentText(text)
            .setSmallIcon(android.R.drawable.ic_lock_idle_charging)
            .setOngoing(true)
            .build()
    }

    companion object {
        const val PREFS_NAME = "vv_battery_cal_prefs"
        const val CHANNEL_ID = "battery_calibration_channel"
        const val NOTIF_ID = 4041
        const val SAMPLE_INTERVAL_MS = 1500L
        const val MAX_LINEAR_SOC = 82
        const val ACTION_STOP = "com.vvcrm.diagnostics.STOP_BATTERY_CAL"
        const val ACTION_RESUME = "com.vvcrm.diagnostics.RESUME_BATTERY_CAL"

        private fun encodePoints(points: List<BatteryMathEngine.BoundaryPoint>): String =
            points.joinToString(";") { "${it.deltaPct}:${"%.2f".format(java.util.Locale.US, it.addedMah)}" }

        private fun decodePoints(encoded: String): List<BatteryMathEngine.BoundaryPoint> {
            if (encoded.isBlank()) return emptyList()
            return encoded.split(";").mapNotNull { token ->
                val parts = token.split(":")
                if (parts.size == 2) {
                    val x = parts[0].toIntOrNull()
                    val y = parts[1].toDoubleOrNull()
                    if (x != null && y != null) BatteryMathEngine.BoundaryPoint(x, y) else null
                } else null
            }
        }

        fun readState(context: Context): BatteryCalibrationState {
            val p = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val estCap = p.getInt("est_cap_mah", -1).takeIf { it > 0 }
            val estHealth = p.getInt("est_health_pct", -1).takeIf { it > 0 }
            val r2 = p.getFloat("r_squared", -1f).takeIf { it >= 0f }?.toDouble()
            val markedRunning = p.getBoolean("is_running", false)
            val lastHeartbeat = p.getLong("last_heartbeat_ms", 0L)
            val isStalled = markedRunning && (lastHeartbeat == 0L || System.currentTimeMillis() - lastHeartbeat > 12_000L)

            return BatteryCalibrationState(
                isRunning = markedRunning,
                isStalled = isStalled,
                isBoundaryAligned = p.getBoolean("boundary_aligned", false),
                isInterrupted = p.getBoolean("is_interrupted", false),
                isCompletedAtLinearCap = p.getBoolean("completed_linear_cap", false),
                startPct = p.getInt("start_pct", 0),
                currentPct = p.getInt("current_pct", 0),
                lastBoundaryPct = p.getInt("last_boundary_pct", p.getInt("start_pct", 0)),
                boundaryCount = p.getInt("boundary_count", 0),
                addedMah = p.getFloat("added_mah", 0f).toDouble(),
                elapsedSec = p.getLong("elapsed_sec", 0L),
                lostGapSec = p.getLong("lost_gap_sec", 0L),
                estimatedCapacityMah = estCap,
                estimatedHealthPct = estHealth,
                rSquared = r2,
                confidenceGradeCode = p.getString("grade_code", "NONE").orEmpty(),
                currentAmps = p.getFloat("curr_amps", 0f).toDouble(),
                voltageV = p.getFloat("volt_v", 0f).toDouble(),
                isSensorBlocked = p.getBoolean("sensor_blocked", false),
                statusNote = p.getString("status_note", "").orEmpty()
            )
        }

        fun resetState(context: Context) {
            SystemInfoCollector.clearAllBatteryMeasurements(context)
        }
    }
}
