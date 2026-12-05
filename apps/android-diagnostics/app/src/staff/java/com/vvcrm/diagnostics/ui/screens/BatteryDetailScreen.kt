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
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.BatteryChargingFull
import androidx.compose.material.icons.rounded.Bolt
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.vvcrm.diagnostics.diagnostics.BatteryCalibrationService
import com.vvcrm.diagnostics.diagnostics.BatteryCalibrationState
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
    var lastTestSummary by remember { mutableStateOf<SystemInfoCollector.UnifiedBatteryTestResult?>(null) }

    LaunchedEffect(Unit) {
        while (isActive) {
            if (!isRunningProbe) {
                val updated = withContext(Dispatchers.IO) {
                    SystemInfoCollector.collect(context)
                }
                liveInfo = updated
                val state = BatteryCalibrationService.readState(context)
                calState = state
                // Auto-resume stalled service if OS or APK update interrupted it while session was active
                if (state.isRunning && state.isStalled) {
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
                    text = "Детальний огляд АКБ",
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.Bold,
                    color = TextPrimary
                )
                Text(
                    text = "Живі дані контролера живлення (оновлення 1 с)",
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

        // Single Inverse Hero Plate for Battery Health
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
                Column {
                    Text(
                        text = "СТАН ЗДОРОВ'Я БАТАРЕЇ",
                        style = MaterialTheme.typography.labelSmall,
                        color = AccentOnInverse,
                        fontWeight = FontWeight.Bold
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = if (healthPct != null) "$healthPct% ємності" else liveInfo.batteryHealth,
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
                if (liveInfo.batteryEstimateSource.isNotBlank()) {
                    append("\nДжерело: ${liveInfo.batteryEstimateSource}")
                }
                if (isEmpty()) append("Контролер не віддає ємність у mAh на цьому ROM")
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
                    Text("Застосувати $healthPct% у приймання", fontWeight = FontWeight.SemiBold)
                }
            }
        }

        // SINGLE UNIFIED BATTERY DIAGNOSTIC CARD (Express 30s + 95%+ Charge Calibration in one pipeline)
        val isChargingNowTop = liveInfo.batteryStatus == "Charging" || liveInfo.batteryPlugged != "Від батареї"
        val isAccuracy95Ready = liveInfo.batteryEstimateSource.contains("95%+")
        val calDeltaPct = (calState.currentPct - calState.startPct).coerceAtLeast(0)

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
                    "Єдиний тест здоров'я АКБ",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = TextPrimary,
                    modifier = Modifier.weight(1f)
                )
                Surface(
                    color = if (isAccuracy95Ready) StatusPassBg else BgSecondary,
                    shape = RoundedCornerShape(50)
                ) {
                    Text(
                        text = if (isAccuracy95Ready) "Точність 95%+" else if (healthPct != null) "Експрес ~85%" else "Очікує тесту",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = if (isAccuracy95Ready) StatusPass else TextSecondary,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                    )
                }
            }

            Text(
                "Один цикл поєднує всі датчики: аудит контролера, 20-сек DCIR опір (mΩ), релаксацію OCV та кулонометрію. Для підтвердженої точності 95%+ виконайте умови калібрування зарядкою.",
                style = MaterialTheme.typography.bodySmall,
                color = TextSecondary
            )

            // Conditions checklist for 95%+ accuracy
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(8.dp))
                    .background(BgSecondary)
                    .padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Text("Умови для точності 95%+:", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = TextPrimary)
                Text("• Крок 1 (30с, без кабелю): DCIR опір + релаксація напруги", style = MaterialTheme.typography.bodySmall, color = TextSecondary)
                Text("• Крок 2 (15+ хв, з кабелем): старт при 10–75%, набрати +15% заряду з вимкненим екраном", style = MaterialTheme.typography.bodySmall, color = TextSecondary)
            }

            if (liveInfo.batteryInternalResistanceMohm != null) {
                val esr = liveInfo.batteryInternalResistanceMohm ?: 0
                val esrVerdict = when {
                    esr <= 155 -> "Відмінний (<155 mΩ)"
                    esr <= 270 -> "Норма (155–270 mΩ)"
                    esr <= 420 -> "Помітний знос"
                    else -> "Критичний знос банки!"
                }
                BatteryMetricRow("Внутрішній опір (DCIR)", "$esr mΩ • $esrVerdict")
            }

            lastTestSummary?.let { res ->
                if (!res.isChargerConnectedError) {
                    res.fuelGaugePct?.let { fg ->
                        BatteryMetricRow("Апаратний Fuel Gauge", "$fg%")
                    }
                    if (res.esrMohm > 0) {
                        BatteryMetricRow("Релаксація OCV", "${res.vIdleMv} → ${res.vLoadMv} → ${res.vRecoveryMv} mV")
                    } else {
                        BatteryMetricRow("Опір DCIR", "Недоступно (мВ-датчик обмежено ROM)")
                    }
                    BatteryMetricRow("Витрачено за 30с тест", "${res.drainedMah} mAh (падіння: ${res.socDropPct}%)")
                }
            }

            if (calState.isRunning || calState.elapsedSec > 0L) {
                val mins = calState.elapsedSec / 60
                val secs = calState.elapsedSec % 60
                val timeStr = "%02d:%02d".format(mins, secs)
                BatteryMetricRow("Калібрування зарядкою", "${calState.startPct}% → ${calState.currentPct}% (+$calDeltaPct% / 15% • $timeStr)")
                BatteryMetricRow("Влито в банку", "+${calState.addedMah.toInt()} mAh")
                if (calDeltaPct in 5..14 && calState.estimatedCapacityMah != null) {
                    BatteryMetricRow("Попередня оцінка", "${calState.estimatedCapacityMah} mAh (${calState.estimatedHealthPct}%) — ще +${15 - calDeltaPct}% до 95%")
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

            // Primary unified action buttons
            if (!calState.isRunning) {
                Button(
                    onClick = {
                        if (!isRunningProbe) {
                            probeErrorText = null
                            isRunningProbe = true
                            lastTestSummary = null
                            scope.launch {
                                val probeRes = withContext(Dispatchers.IO) {
                                    val r = SystemInfoCollector.runUnifiedBatteryDiagnostic(context) { p ->
                                        probeProgressState = p
                                    }
                                    val refreshed = SystemInfoCollector.collect(context)
                                    r to refreshed
                                }
                                liveInfo = probeRes.second
                                val res = probeRes.first
                                if (res?.isChargerConnectedError == true) {
                                    probeErrorText = "⚠ Відключіть кабель для 30-сек DCIR-тесту, або натисніть «Підтвердити 95%+ зарядкою» нижче."
                                } else if (res != null) {
                                    lastTestSummary = res
                                    onApplyHealthPct(probeRes.second.batteryHealthPct ?: res.finalHealthPct)
                                } else {
                                    probeErrorText = "⚠ Не вдалося отримати дані від контролера батареї."
                                }
                                probeProgressState = null
                                isRunningProbe = false
                            }
                        }
                    },
                    enabled = !isRunningProbe,
                    colors = ButtonDefaults.buttonColors(containerColor = AccentCobalt, contentColor = Color.White),
                    shape = RoundedCornerShape(10.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    if (isRunningProbe) {
                        CircularProgressIndicator(modifier = Modifier.size(18.dp), color = Color.White, strokeWidth = 2.dp)
                        Spacer(Modifier.width(8.dp))
                        Text("Виконується експрес-тест (30 сек)...", maxLines = 1, softWrap = false)
                    } else {
                        Icon(Icons.Rounded.Bolt, contentDescription = null)
                        Spacer(Modifier.width(6.dp))
                        Text("1. Експрес-тест АКБ (30 сек • без кабелю)", maxLines = 1, softWrap = false)
                    }
                }

                FilledTonalButton(
                    onClick = {
                        if (!isChargingNowTop) {
                            probeErrorText = "⚠ Підключіть кабель зарядки, щоб запустити підтвердження 95%+ точності."
                        } else if (liveInfo.batteryLevel > 80) {
                            probeErrorText = "⚠ Заряд > 80%. Для точності 95%+ потрібна лінійна фаза зарядки (10%–75%)."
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
                                calState = calState.copy(isRunning = true, isStalled = false)
                            }.onFailure { err ->
                                probeErrorText = "Помилка запуску фонового сервісу: ${err.message}"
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
                    Text("2. Підтвердити 95%+ зарядкою (+15%)", maxLines = 1, softWrap = false)
                }
            } else {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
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
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(Icons.Rounded.Stop, contentDescription = null)
                        Spacer(Modifier.width(6.dp))
                        Text("Зупинити замір", maxLines = 1, softWrap = false)
                    }
                    if (!calState.isRunning && calState.elapsedSec > 0L) {
                        OutlinedButton(
                            onClick = {
                                BatteryCalibrationService.resetState(context)
                                calState = BatteryCalibrationState()
                            },
                            shape = RoundedCornerShape(10.dp)
                        ) {
                            Text("Скинути")
                        }
                    }
                }
            }
        }

        // Capacity & Wear Card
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
            BatteryMetricRow("Внутрішній опір (ESR / DCIR)", liveInfo.batteryInternalResistanceMohm?.let { "$it mΩ" } ?: "Натисніть DCIR-тест вище")
            BatteryMetricRow(
                "Тип лічильника ROM",
                if (liveInfo.batteryIsSyntheticCounter) "Синтетичний (SOC × Design, потрібна OCV/DCIR оцінка)" else "Апаратний Coulomb Fuel Gauge"
            )
            BatteryMetricRow("Залишок заряду (Charge Counter)", liveInfo.batteryChargeCounterMah?.let { "$it mAh" } ?: "Недоступно")
            BatteryMetricRow("Енергія (Energy Counter)", liveInfo.batteryEnergyMwh?.let { "$it mWh" } ?: "Недоступно")
            BatteryMetricRow("Кількість циклів", liveInfo.batteryCycleCount?.toString() ?: "Недоступно (обмежено ROM)")
            BatteryMetricRow("Технологія", liveInfo.batteryTechnology)
        }

        // Live Electrical Card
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
            BatteryMetricRow("Напруга на банці АКБ", "${"%.2f".format(voltageV)} V (${liveInfo.batteryVoltageMv} mV)")
            BatteryMetricRow(
                if (isChargingNow) "Струм зарядки (на банці АКБ)" else "Струм розряду (споживання)",
                currentAmps?.let { "${if (isChargingNow) "+" else "-"}${"%.2f".format(abs(it))} A" } ?: "Недоступно"
            )
            if (isChargingNow && wattage != null) {
                val usb5vAmps = (wattage / 0.92) / 5.0
                BatteryMetricRow(
                    "Струм по кабелю (USB 5V тестер)",
                    "~${"%.2f".format(usb5vAmps)} A"
                )
            }
            BatteryMetricRow(
                "Середній струм",
                avgAmps?.let { "${if (isChargingNow) "+" else "-"}${"%.2f".format(abs(it))} A" } ?: "Недоступно"
            )
            BatteryMetricRow(
                if (isChargingNow) "Потужність зарядки" else "Потужність розряду",
                wattage?.let { w ->
                    val fast = if (w >= 12.0 && isChargingNow) " • Швидка" else ""
                    "${if (isChargingNow) "+" else "-"}${"%.2f".format(w)} W$fast"
                } ?: "Недоступно"
            )
            if (liveInfo.batteryNegotiatedWatts != null) {
                BatteryMetricRow("Порт (USB-C PD / AFC)", "${"%.1f".format(liveInfo.batteryNegotiatedWatts)} W макс.")
            }
            BatteryMetricRow("Температура", "${liveInfo.batteryTempC}°C")
            BatteryMetricRow("Системний статус (Health)", liveInfo.batteryHealth)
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
