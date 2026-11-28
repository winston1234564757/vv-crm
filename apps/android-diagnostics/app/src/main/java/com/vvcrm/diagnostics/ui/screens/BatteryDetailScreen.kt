package com.vvcrm.diagnostics.ui.screens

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
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.vvcrm.diagnostics.diagnostics.SystemInfoCollector
import com.vvcrm.diagnostics.model.SystemInfoSnapshot
import com.vvcrm.diagnostics.ui.theme.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.withContext
import kotlin.math.abs

@Composable
fun BatteryDetailScreen(
    initialInfo: SystemInfoSnapshot,
    onApplyHealthPct: (Int) -> Unit,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    var liveInfo by remember { mutableStateOf(initialInfo) }

    LaunchedEffect(Unit) {
        while (isActive) {
            val updated = withContext(Dispatchers.IO) {
                SystemInfoCollector.collect(context)
            }
            liveInfo = updated
            delay(1000)
        }
    }

    val voltageV = liveInfo.batteryVoltageMv / 1000.0
    val currentMa = liveInfo.batteryCurrentMa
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
            .padding(16.dp)
            .verticalScroll(rememberScrollState()),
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
                liveInfo = SystemInfoCollector.collect(context)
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
            BatteryMetricRow("Рівень заряду", "${liveInfo.batteryLevel}% (${liveInfo.batteryStatus})")
            BatteryMetricRow("Джерело живлення", liveInfo.batteryPlugged)
            BatteryMetricRow("Напруга", "${liveInfo.batteryVoltageMv} mV (${"%.2f".format(voltageV)} V)")
            BatteryMetricRow(
                "Струм (Current Now)",
                currentMa?.let { "${if (it > 0) "+" else ""}$it mA" } ?: "Недоступно"
            )
            BatteryMetricRow(
                "Середній струм (Avg)",
                liveInfo.batteryAverageCurrentMa?.let { "${if (it > 0) "+" else ""}$it mA" } ?: "Недоступно"
            )
            BatteryMetricRow(
                "Потужність на АКБ (Wattage)",
                wattage?.let { w ->
                    val fast = if (w >= 12.0 && liveInfo.batteryStatus == "Charging") " • Швидка зарядка" else ""
                    "${"%.2f".format(w)} W$fast"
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
        Text(label, style = MaterialTheme.typography.bodySmall, color = TextSecondary, modifier = Modifier.weight(1f))
        Spacer(Modifier.width(8.dp))
        Text(value, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, color = TextPrimary)
    }
}
