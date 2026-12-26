package com.vvcrm.diagnostics.ui.screens

import android.content.Intent
import android.net.Uri
import android.os.PowerManager
import android.provider.Settings
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.BatteryChargingFull
import androidx.compose.material.icons.rounded.Bolt
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material.icons.rounded.Warning
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.vvcrm.diagnostics.diagnostics.BatteryCalibrationService
import com.vvcrm.diagnostics.diagnostics.BatteryCalibrationState
import com.vvcrm.diagnostics.diagnostics.BatteryMathEngine
import com.vvcrm.diagnostics.diagnostics.SystemInfoCollector
import com.vvcrm.diagnostics.model.SystemInfoSnapshot
import com.vvcrm.diagnostics.ui.theme.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlin.math.abs

@Composable
fun BatteryDetailScreen(
    initialInfo: SystemInfoSnapshot,
    onApplyHealthPct: (Int) -> Unit,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var liveInfo by remember { mutableStateOf(initialInfo) }
    var calState by remember { mutableStateOf(BatteryCalibrationService.readState(context)) }
    var isRunningProbe by remember { mutableStateOf(false) }
    var probeProgressState by remember { mutableStateOf<SystemInfoCollector.UnifiedBatteryTestProgress?>(null) }
    var probeErrorText by remember { mutableStateOf<String?>(null) }
    var lastHppcResult by remember { mutableStateOf<SystemInfoCollector.HppcBatteryTestResult?>(null) }

    LaunchedEffect(Unit) {
        while (isActive) {
            if (!isRunningProbe) {
                val updated = withContext(Dispatchers.IO) {
                    SystemInfoCollector.collect(context)
                }
                liveInfo = updated
                val state = BatteryCalibrationService.readState(context)
                calState = state
                if (state.isRunning && state.isStalled && !state.isInterrupted && !state.isCompletedAtLinearCap) {
                    runCatching {
                        val resumeIntent = Intent(context, BatteryCalibrationService::class.java).apply {
                            action = BatteryCalibrationService.ACTION_RESUME
                        }
                        ContextCompat.startForegroundService(context, resumeIntent)
                    }
                }
            }
            delay(1000)
        }
    }

    val voltageV = liveInfo.batteryVoltageMv / 1000.0
    val currentMa = liveInfo.batteryCurrentMa
    val currentAmps = currentMa?.let { it / 1000.0 }
    val avgAmps = liveInfo.batteryAverageCurrentMa?.let { it / 1000.0 }
    val wattage = if (currentMa != null && liveInfo.batteryVoltageMv > 0) {
        voltageV * (abs(currentMa) / 1000.0)
    } else null

    val healthPct = liveInfo.batteryHealthPct
    val healthColor = when {
        healthPct == null -> AccentOnInverse
        healthPct < 75 -> StatusFail
        healthPct < 85 -> StatusWarn
        else -> AccentOnInverse
    }
    val gradeEnum = BatteryMathEngine.ConfidenceGrade.entries.firstOrNull { it.code == liveInfo.batteryConfidenceGrade }
        ?: BatteryMathEngine.ConfidenceGrade.NONE

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(BgPrimary)
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 18.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically
        ) {
            IconButton(onClick = onBack) {
                Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Назад", tint = TextPrimary)
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Battery Lab v3 • Діагностика АКБ",
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.Bold,
                    color = TextPrimary
                )
                Text(
                    text = "Роздільний аналіз ємності (SoH) та хімії (DCIR)",
                    style = MaterialTheme.typography.bodySmall,
                    color = TextSecondary
                )
            }
            IconButton(onClick = {
                scope.launch {
                    liveInfo = withContext(Dispatchers.IO) {
                        SystemInfoCollector.collect(context)
                    }
                }
            }) {
                Icon(Icons.Rounded.Refresh, contentDescription = "Оновити", tint = AccentTealInk)
            }
        }

        // HERO CARD: Capacity SoH + Confidence Grade
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(16.dp))
                .background(InverseSurface)
                .border(1.dp, InverseBorder, RoundedCornerShape(16.dp))
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(
                            text = "РЕАЛЬНА ЄМНІСТЬ (SoH)",
                            style = MaterialTheme.typography.labelSmall,
                            color = AccentOnInverse,
                            fontWeight = FontWeight.Bold
                        )
                        Surface(
                            color = when (gradeEnum) {
                                BatteryMathEngine.ConfidenceGrade.A_PLUS,
                                BatteryMathEngine.ConfidenceGrade.A -> StatusPass
                                BatteryMathEngine.ConfidenceGrade.B -> AccentCobalt
                                BatteryMathEngine.ConfidenceGrade.C -> StatusWarn
                                else -> InverseElevated
                            },
                            shape = RoundedCornerShape(50)
                        ) {
                            Text(
                                text = gradeEnum.labelUk,
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                color = Color.White,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                            )
                        }
                    }
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = if (healthPct != null) "$healthPct% ємності" else "Потрібен замір",
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.Bold,
                        color = InverseInk
                    )
                }
                Icon(
                    Icons.Rounded.BatteryChargingFull,
                    contentDescription = null,
                    tint = healthColor,
                    modifier = Modifier.size(36.dp)
                )
            }

            if (healthPct != null) {
                LinearProgressIndicator(
                    progress = { (healthPct / 100f).coerceIn(0f, 1f) },
                    modifier = Modifier.fillMaxWidth().height(8.dp).clip(RoundedCornerShape(4.dp)),
                    color = healthColor,
                    trackColor = InverseElevated
                )
            }

            val capSummary = buildString {
                if (liveInfo.batteryEstimatedFullMah != null) append("Оцінка: ${liveInfo.batteryEstimatedFullMah} mAh")
                if (liveInfo.batteryDesignMah != null) {
                    if (isNotEmpty()) append(" / ")
                    append("Завод: ${liveInfo.batteryDesignMah} mAh")
                }
                if (liveInfo.batteryIsDualCell) append(" (2S Dual-Cell)")
                val method = liveInfo.batteryMeasurementMethod.ifBlank { liveInfo.batteryEstimateSource }
                if (method.isNotBlank()) {
                    append("\nМетод: $method")
                }
            }
            Text(capSummary, style = MaterialTheme.typography.bodySmall, color = InverseMuted)

            if (healthPct != null) {
                Button(
                    onClick = {
                        onApplyHealthPct(healthPct)
                        onBack()
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = AccentTeal, contentColor = Color.White),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Застосувати $healthPct% (${gradeEnum.code}) у приймання", fontWeight = FontWeight.SemiBold)
                }
            }
        }

        // RED FLAG / WARNING BANNER (if cross-check detected contradiction or anomaly)
        if (liveInfo.batteryWarningFlags.isNotEmpty()) {
            val hasRedFlag = liveInfo.batteryWarningFlags.any { it.contains("RED FLAG") }
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(if (hasRedFlag) Color(0xFFFEE2E2) else Color(0xFFFEF3C7))
                    .border(
                        1.dp,
                        if (hasRedFlag) StatusFail else StatusWarn,
                        RoundedCornerShape(12.dp)
                    )
                    .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(
                        Icons.Rounded.Warning,
                        contentDescription = null,
                        tint = if (hasRedFlag) StatusFail else StatusWarn,
                        modifier = Modifier.size(18.dp)
                    )
                    Text(
                        text = if (hasRedFlag) "Виявлено конфлікт метрик АКБ" else "Примітки діагностики",
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.Bold,
                        color = if (hasRedFlag) StatusFail else StatusWarn
                    )
                }
                liveInfo.batteryWarningFlags.forEach { flag ->
                    Text(
                        text = "• $flag",
                        style = MaterialTheme.typography.bodySmall,
                        color = TextPrimary
                    )
                }
            }
        }

        // CARD 1: 35-SECOND 2-PULSE HPPC DCIR + SYNTHETIC COUNTER AUDIT
        val isChargingNowTop = liveInfo.batteryStatus == "Charging" || liveInfo.batteryPlugged != "Від батареї"
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .background(BgSurface)
                .border(1.dp, BorderSubtle, RoundedCornerShape(12.dp))
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    "1. Тест хімії та опору (HPPC DCIR • 35 с)",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = TextPrimary,
                    modifier = Modifier.weight(1f)
                )
                Surface(
                    color = if (liveInfo.batteryDcirNormalizedMohm != null) StatusPassBg else BgSecondary,
                    shape = RoundedCornerShape(50)
                ) {
                    Text(
                        text = liveInfo.batteryDcirPowerGrade.ifBlank { "Не пройдено" },
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = if (liveInfo.batteryDcirNormalizedMohm != null) StatusPass else TextSecondary,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                    )
                }
            }

            Text(
                "2 імпульси 100% CPU (10 с + 5 с релаксації ×2) з двосторонньою компенсацією температури (Арреніус до 25°C), нормуванням на ємність комірки та динамічним аудитом синтетичного CHARGE_COUNTER.",
                style = MaterialTheme.typography.bodySmall,
                color = TextSecondary
            )

            // Pre-flight readiness summary
            val preflightStatus = buildString {
                append(if (!isChargingNowTop) "✓ Без кабелю" else "✗ Відключіть кабель")
                append("  •  ")
                append(if (liveInfo.batteryLevel in 20..90) "✓ SOC ${liveInfo.batteryLevel}%" else "⚠ SOC ${liveInfo.batteryLevel}% (оптим. 20–90%)")
                append("  •  ")
                append(if (liveInfo.batteryTempC in 18.0..35.0) "✓ ${liveInfo.batteryTempC}°C" else "⚠ ${liveInfo.batteryTempC}°C (Арреніус)")
            }
            Text(
                text = preflightStatus,
                style = MaterialTheme.typography.labelSmall,
                color = TextSecondary,
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(8.dp))
                    .background(BgSecondary)
                    .padding(horizontal = 10.dp, vertical = 8.dp)
            )

            if (liveInfo.batteryDcirNormalizedMohm != null) {
                BatteryMetricRow(
                    "Нормований DCIR (25°C / 4.5Ah)",
                    "${liveInfo.batteryDcirNormalizedMohm} mΩ • ${liveInfo.batteryDcirPowerGrade}"
                )
                liveInfo.batteryInternalResistanceMohm?.let { raw ->
                    BatteryMetricRow("Сирий DCIR (до компенсацій)", "$raw mΩ")
                }
            }

            lastHppcResult?.let { res ->
                if (!res.isChargerConnectedError && !res.isLowSocError) {
                    if (res.pulse1Mohm != null || res.pulse2Mohm != null) {
                        val p1 = res.pulse1Mohm?.let { "$it mΩ" } ?: "—"
                        val p2 = res.pulse2Mohm?.let { "$it mΩ" } ?: "—"
                        val stab = if (res.isStable) "стабільно" else "розкид >30%"
                        BatteryMetricRow("Імпульс 1 / Імпульс 2", "$p1 / $p2 ($stab)")
                        BatteryMetricRow("Напруга (спокій → навант. → відн.)", "${res.vIdleMv} → ${res.vLoadMv} → ${res.vRecoveryMv} mV")
                        BatteryMetricRow("Струм (спокій → навант.)", "${res.iIdleMa} → ${res.iLoadMa} mA (${res.drainedMah} mAh)")
                    } else if (!res.hasCurrentSensor) {
                        BatteryMetricRow("DCIR недоступний", "HAL блокує струм комірки (${res.currentSource})")
                    }
                    val counterLabel = when (res.counterAuthenticity) {
                        BatteryMathEngine.CounterAuthenticity.HARDWARE -> "Підтверджено апаратний"
                        BatteryMathEngine.CounterAuthenticity.SYNTHETIC -> "Синтетичний (фіксований ROM)"
                        BatteryMathEngine.CounterAuthenticity.UNKNOWN -> "Невизначено (малий дренаж)"
                    }
                    BatteryMetricRow("Аудит CHARGE_COUNTER", counterLabel)
                }
            }

            if (probeErrorText != null) {
                Text(
                    text = probeErrorText.orEmpty(),
                    style = MaterialTheme.typography.bodySmall,
                    fontWeight = FontWeight.SemiBold,
                    color = StatusFail
                )
            }

            probeProgressState?.let { prog ->
                LinearProgressIndicator(
                    progress = { prog.progress.coerceIn(0f, 1f) },
                    modifier = Modifier.fillMaxWidth().height(7.dp).clip(RoundedCornerShape(4.dp)),
                    color = AccentCobalt,
                    trackColor = BgSecondary
                )
                Text(
                    text = "${prog.phaseTitle} — ${prog.detailText}",
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.SemiBold,
                    color = AccentCobalt
                )
            }

            Button(
                onClick = {
                    if (!isRunningProbe) {
                        probeErrorText = null
                        isRunningProbe = true
                        lastHppcResult = null
                        scope.launch {
                            val probeRes = withContext(Dispatchers.IO) {
                                val r = SystemInfoCollector.runHppcBatteryDiagnostic(context) { p ->
                                    probeProgressState = p
                                }
                                val refreshed = SystemInfoCollector.collect(context)
                                r to refreshed
                            }
                            liveInfo = probeRes.second
                            val res = probeRes.first
                            when {
                                res == null -> probeErrorText = "⚠ Не вдалося звернутися до контролера батареї."
                                res.isChargerConnectedError ->
                                    probeErrorText = "⚠ Відключіть кабель зарядки для 35-сек HPPC-тесту."
                                res.isLowSocError ->
                                    probeErrorText = "⚠ Заряд ${res.socStart}% занадто низький (<10%). Підзарядіть телефон до 20%+."
                                res.normalizedDcirMohm > 0 -> {
                                    lastHppcResult = res
                                    probeRes.second.batteryHealthPct?.let { onApplyHealthPct(it) }
                                }
                                else -> {
                                    lastHppcResult = res
                                    probeErrorText = "⚠ HAL блокує струм комірки або точні мВ. Для точного заміру ємності використайте калькулятор USB-тестера нижче."
                                }
                            }
                            probeProgressState = null
                            isRunningProbe = false
                        }
                    }
                },
                enabled = !isRunningProbe && !calState.isRunning,
                colors = ButtonDefaults.buttonColors(containerColor = AccentCobalt, contentColor = Color.White),
                shape = RoundedCornerShape(10.dp),
                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                if (isRunningProbe) {
                    CircularProgressIndicator(modifier = Modifier.size(18.dp), color = Color.White, strokeWidth = 2.dp)
                    Spacer(Modifier.width(8.dp))
                    Text("Виконується HPPC-тест (35 с)...", maxLines = 1, softWrap = false)
                } else {
                    Icon(Icons.Rounded.Bolt, contentDescription = null)
                    Spacer(Modifier.width(6.dp))
                    Text("Запустити HPPC-тест опору (35 с • без кабелю)", maxLines = 1, softWrap = false)
                }
            }
        }

        // CARD 2: LAB-GRADE CHARGING COULOMETRY (OLS REGRESSION + R²)
        val lockedDeltaPct = (calState.lastBoundaryPct - calState.startPct).coerceAtLeast(0)
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .background(BgSurface)
                .border(1.dp, BorderSubtle, RoundedCornerShape(12.dp))
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    "2. Еталонний замір зарядкою (OLS + R²)",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = TextPrimary,
                    modifier = Modifier.weight(1f)
                )
                Surface(
                    color = if (calState.confidenceGradeCode == "A+" || calState.confidenceGradeCode == "A") StatusPassBg else BgSecondary,
                    shape = RoundedCornerShape(50)
                ) {
                    Text(
                        text = when (calState.confidenceGradeCode) {
                            "A+" -> "Еталон A+"
                            "A" -> "Клас A"
                            else -> if (calState.isRunning) "Активний" else "15–82% SOC"
                        },
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = if (calState.confidenceGradeCode == "A+" || calState.confidenceGradeCode == "A") StatusPass else TextSecondary,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                    )
                }
            }

            Text(
                "Трапецоїдальне інтегрування струму комірки між точними межами переходу % + лінійна регресія (R²). Автофіксація до 82% (без CV-хвоста). +15% = Клас A, +25% = Еталон A+.",
                style = MaterialTheme.typography.bodySmall,
                color = TextSecondary
            )

            if (calState.isRunning || calState.elapsedSec > 0L) {
                val mins = calState.elapsedSec / 60
                val secs = calState.elapsedSec % 60
                val timeStr = "%02d:%02d".format(mins, secs)
                BatteryMetricRow(
                    "Зафіксовані межі",
                    if (calState.isBoundaryAligned) {
                        "${calState.startPct}% → ${calState.lastBoundaryPct}% (+$lockedDeltaPct% • ${calState.boundaryCount} точок • $timeStr)"
                    } else {
                        "Очікування ${calState.startPct + 1}.00% ($timeStr)"
                    }
                )
                if (calState.isSensorBlocked) {
                    BatteryMetricRow("Датчик струму комірки", "Заблоковано HAL — використайте USB-тестер нижче")
                } else {
                    BatteryMetricRow("Інтеграл у комірку", "+${calState.addedMah.toInt()} mAh")
                }
                calState.estimatedCapacityMah?.let { estCap ->
                    val r2Str = calState.rSquared?.let { " • R²=${"%.3f".format(it)}" } ?: ""
                    BatteryMetricRow(
                        "Оцінка регресії (${calState.confidenceGradeCode})",
                        "$estCap mAh (${calState.estimatedHealthPct ?: "—"}%$r2Str)"
                    )
                }
                if (calState.lostGapSec > 0L) {
                    BatteryMetricRow("Паузи Doze (не домальовані)", "${calState.lostGapSec} с")
                }
                if (calState.statusNote.isNotBlank()) {
                    Text(
                        text = calState.statusNote,
                        style = MaterialTheme.typography.bodySmall,
                        color = if (calState.isInterrupted) StatusWarn else AccentCobalt,
                        fontWeight = FontWeight.Medium
                    )
                }
            }

            if (!calState.isRunning) {
                FilledTonalButton(
                    onClick = {
                        if (!isChargingNowTop) {
                            probeErrorText = "⚠ Підключіть кабель зарядки, щоб запустити кулонометричний замір."
                        } else if (liveInfo.batteryLevel > 67) {
                            probeErrorText = "⚠ Заряд ${liveInfo.batteryLevel}% (>67%). Для чистого заміру до лінійної відсічки 82% розрядіть нижче 65%."
                        } else {
                            probeErrorText = null
                            runCatching {
                                val pm = context.getSystemService(android.content.Context.POWER_SERVICE) as? PowerManager
                                if (pm != null && !pm.isIgnoringBatteryOptimizations(context.packageName)) {
                                    runCatching {
                                        val optIntent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                                            data = Uri.parse("package:${context.packageName}")
                                        }
                                        context.startActivity(optIntent)
                                    }
                                }
                                val svcIntent = Intent(context, BatteryCalibrationService::class.java)
                                ContextCompat.startForegroundService(context, svcIntent)
                                calState = calState.copy(isRunning = true, isStalled = false, isInterrupted = false)
                            }.onFailure { err ->
                                probeErrorText = "Помилка запуску сервісу: ${err.message}"
                            }
                        }
                    },
                    enabled = !isRunningProbe,
                    shape = RoundedCornerShape(10.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Rounded.PlayArrow, contentDescription = null)
                    Spacer(Modifier.width(6.dp))
                    Text("Запустити кулонометрію зарядкою (+15–25%)", maxLines = 1, softWrap = false)
                }
            } else {
                Button(
                    onClick = {
                        val stopIntent = Intent(context, BatteryCalibrationService::class.java).apply {
                            action = BatteryCalibrationService.ACTION_STOP
                        }
                        context.startService(stopIntent)
                        calState = calState.copy(isRunning = false)
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = StatusFail, contentColor = Color.White),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Rounded.Stop, contentDescription = null)
                    Spacer(Modifier.width(6.dp))
                    Text("Зупинити замір", maxLines = 1, softWrap = false)
                }
            }

            OutlinedButton(
                onClick = {
                    BatteryCalibrationService.resetState(context)
                    calState = BatteryCalibrationState()
                    lastHppcResult = null
                    scope.launch {
                        liveInfo = withContext(Dispatchers.IO) { SystemInfoCollector.collect(context) }
                    }
                },
                enabled = !isRunningProbe && !calState.isRunning,
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("Скинути всі заміри АКБ (після заміни батареї)")
            }
        }

        // CARD 3: CAPACITY & TELEMETRY
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .background(BgSurface)
                .border(1.dp, BorderSubtle, RoundedCornerShape(12.dp))
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Text("Ємність та ресурс", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = TextPrimary)
            BatteryMetricRow("Заводська ємність (Design)", liveInfo.batteryDesignMah?.let { "$it mAh" } ?: "Недоступно")
            BatteryMetricRow("Поточна повна (Estimated)", liveInfo.batteryEstimatedFullMah?.let { "$it mAh" } ?: "Недоступно")
            BatteryMetricRow("Топологія паку", if (liveInfo.batteryIsDualCell) "Dual-Cell 2S (послідовна)" else "Single-Cell 1S")
            BatteryMetricRow(
                "Нормований DCIR (25°C)",
                liveInfo.batteryDcirNormalizedMohm?.let { "$it mΩ • ${liveInfo.batteryDcirPowerGrade}" } ?: "Запустіть HPPC-тест"
            )
            BatteryMetricRow(
                "Аудит лічильника ROM",
                if (liveInfo.batteryIsSyntheticCounter) "Синтетичний (фіксований ROM)" else "Апаратний / не спростовано"
            )
            BatteryMetricRow("Залишок заряду (Charge Counter)", liveInfo.batteryChargeCounterMah?.let { "$it mAh" } ?: "Недоступно")
            BatteryMetricRow("Енергія (Energy Counter)", liveInfo.batteryEnergyMwh?.let { "$it mWh" } ?: "Недоступно")
            BatteryMetricRow("Кількість циклів", liveInfo.batteryCycleCount?.toString() ?: "Недоступно (обмежено ROM)")
            BatteryMetricRow("Технологія", liveInfo.batteryTechnology)
        }

        // CARD 4: LIVE ELECTRICAL TELEMETRY
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .background(BgSurface)
                .border(1.dp, BorderSubtle, RoundedCornerShape(12.dp))
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Icon(Icons.Rounded.Bolt, contentDescription = null, tint = AccentTealInk, modifier = Modifier.size(18.dp))
                Text("Електричні параметри (Live)", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = TextPrimary)
            }
            val isChargingNow = liveInfo.batteryStatus == "Charging" || liveInfo.batteryPlugged != "Від батареї"
            BatteryMetricRow("Рівень заряду", "${liveInfo.batteryLevel}% (${if (isChargingNow) "Зарядка" else "Розрядка"})")
            BatteryMetricRow("Джерело живлення", liveInfo.batteryPlugged)
            BatteryMetricRow(
                if (liveInfo.batteryIsDualCell) "Напруга на 1 комірці (2S ÷ 2)" else "Напруга на банці АКБ",
                "${"%.3f".format(voltageV)} V (${liveInfo.batteryVoltageMv} mV)"
            )
            BatteryMetricRow(
                if (isChargingNow) "Струм зарядки" else "Струм розряду",
                currentAmps?.let {
                    val sign = if (it >= 0) "+" else "-"
                    "$sign${"%.2f".format(abs(it))} A (${liveInfo.batteryCurrentSource})"
                } ?: "Недоступно (${liveInfo.batteryCurrentSource})"
            )
            BatteryMetricRow(
                "Середній струм",
                avgAmps?.let { "${if (it >= 0) "+" else "-"}${"%.2f".format(abs(it))} A" } ?: "Недоступно"
            )
            BatteryMetricRow(
                if (isChargingNow) "Потужність зарядки" else "Потужність розряду",
                wattage?.let { w ->
                    val fast = if (w >= 12.0 && isChargingNow) " • Швидка" else ""
                    "${if ((currentMa ?: 0) >= 0) "+" else "-"}${"%.2f".format(w)} W$fast"
                } ?: "Недоступно"
            )
            if (liveInfo.batteryNegotiatedWatts != null) {
                val busStr = liveInfo.batteryBusVoltageV?.let { " @ ${"%.1f".format(it)}V" } ?: ""
                BatteryMetricRow("Порт (USB-C PD / AFC)", "${"%.1f".format(liveInfo.batteryNegotiatedWatts)} W макс.$busStr")
            }
            liveInfo.batteryMaxDesignVoltageMv?.let { maxMv ->
                BatteryMetricRow("Профіль хімії АКБ", "${"%.2f".format(maxMv / 1000.0)} V max")
            }
            BatteryMetricRow("Температура", "${liveInfo.batteryTempC}°C")
            BatteryMetricRow("Системний статус (Health)", liveInfo.batteryHealth)
        }

        // CARD 5: CALIBRATED EXTERNAL USB TESTER CALCULATOR
        var testerWhInput by remember { mutableStateOf("") }
        var testerStartPctInput by remember { mutableStateOf("20") }
        var testerEndPctInput by remember { mutableStateOf("70") }
        var testerMinutesInput by remember { mutableStateOf("") }
        var selectedUsbMode by remember { mutableStateOf(BatteryMathEngine.UsbChargeMode.FAST_QC_PD) }

        val whVal = testerWhInput.replace(",", ".").toDoubleOrNull()
        val startPctVal = testerStartPctInput.toIntOrNull()
        val endPctVal = testerEndPctInput.toIntOrNull()
        val minsVal = testerMinutesInput.replace(",", ".").toDoubleOrNull()
        val designMahVal = liveInfo.batteryDesignMah ?: 4500
        val maxCellMv = liveInfo.batteryMaxDesignVoltageMv ?: 4400

        val usbResult = if (whVal != null && startPctVal != null && endPctVal != null) {
            BatteryMathEngine.computeUsbTesterCapacity(
                whAdded = whVal,
                startPct = startPctVal,
                endPct = endPctVal,
                mode = selectedUsbMode,
                designMah = designMahVal,
                durationMinutes = minsVal,
                maxCellMv = maxCellMv
            )
        } else null

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .background(BgSurface)
                .border(1.dp, BorderSubtle, RoundedCornerShape(12.dp))
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Text(
                "3. Калібрований калькулятор USB-тестера",
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.Bold,
                color = TextPrimary
            )
            Text(
                "Для закритих ROM (MTK/MIUI/Vivo). Рахує середню напругу комірки саме на відрізку Старт→Фініш % по OCV-кривій, враховує ККД протоколу і фонове споживання. Не перетирається DCIR чи сервером.",
                style = MaterialTheme.typography.bodySmall,
                color = TextSecondary
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                BatteryMathEngine.UsbChargeMode.entries.forEach { mode ->
                    FilterChip(
                        selected = selectedUsbMode == mode,
                        onClick = { selectedUsbMode = mode },
                        label = {
                            Text(
                                text = when (mode) {
                                    BatteryMathEngine.UsbChargeMode.STANDARD_5V -> "5V (88%)"
                                    BatteryMathEngine.UsbChargeMode.FAST_QC_PD -> "QC/PD (86%)"
                                    BatteryMathEngine.UsbChargeMode.DIRECT_PPS -> "PPS (93%)"
                                },
                                maxLines = 1,
                                softWrap = false
                            )
                        },
                        modifier = Modifier.weight(1f)
                    )
                }
            }

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = testerWhInput,
                    onValueChange = { testerWhInput = it },
                    label = { Text("Залито Wh") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    singleLine = true,
                    modifier = Modifier.weight(1f)
                )
                OutlinedTextField(
                    value = testerMinutesInput,
                    onValueChange = { testerMinutesInput = it },
                    label = { Text("Час (хв)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    singleLine = true,
                    modifier = Modifier.weight(1f)
                )
            }

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = testerStartPctInput,
                    onValueChange = { testerStartPctInput = it },
                    label = { Text("Старт %") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    singleLine = true,
                    modifier = Modifier.weight(1f)
                )
                OutlinedTextField(
                    value = testerEndPctInput,
                    onValueChange = { testerEndPctInput = it },
                    label = { Text("Фініш %") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    singleLine = true,
                    modifier = Modifier.weight(1f)
                )
            }

            if (usbResult != null) {
                BatteryMetricRow(
                    "Середня V на відрізку ${startPctVal}%→${endPctVal}%",
                    "${"%.3f".format(usbResult.averageCellVoltageV)} V • +${usbResult.netAddedMah.toInt()} mAh"
                )
                BatteryMetricRow(
                    "Розрахована ємність (Клас A)",
                    "${usbResult.estimatedFullMah} mAh (${usbResult.healthPct}%)"
                )
                Button(
                    onClick = {
                        val deltaInt = usbResult.deltaPct.toInt()
                        val note = "USB-тестер ($startPctVal%→$endPctVal%, ${testerWhInput}Wh, ${selectedUsbMode.code.uppercase()})"
                        SystemInfoCollector.saveUsbTesterMeasurement(
                            context = context,
                            estimatedFullMah = usbResult.estimatedFullMah,
                            healthPct = usbResult.healthPct,
                            deltaPct = deltaInt,
                            note = note
                        )
                        onApplyHealthPct(usbResult.healthPct)
                        onBack()
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = AccentCobalt, contentColor = Color.White),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Застосувати ${usbResult.healthPct}% (USB-тестер • Клас A)", fontWeight = FontWeight.SemiBold)
                }
            }
        }
    }
}

@Composable
private fun BatteryMetricRow(label: String, value: String) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(8.dp))
            .background(BgSecondary)
            .padding(horizontal = 12.dp, vertical = 9.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.bodySmall,
            color = TextSecondary,
            modifier = Modifier.weight(0.45f)
        )
        Spacer(Modifier.width(8.dp))
        Text(
            text = value,
            style = MaterialTheme.typography.bodyMedium,
            fontWeight = FontWeight.SemiBold,
            color = TextPrimary,
            textAlign = TextAlign.End,
            modifier = Modifier.weight(0.55f)
        )
    }
}
