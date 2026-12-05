package com.vvcrm.diagnostics.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.VolumeUp
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.vvcrm.diagnostics.model.DiagnosticTestItem
import com.vvcrm.diagnostics.model.SystemInfoSnapshot
import com.vvcrm.diagnostics.model.TestCategory
import com.vvcrm.diagnostics.model.TestStatus
import com.vvcrm.diagnostics.ui.theme.*

@Composable
fun DashboardScreen(
    systemInfo: SystemInfoSnapshot,
    tests: List<DiagnosticTestItem>,
    onRefreshSystemInfo: () -> Unit,
    onOpenBatteryDetail: () -> Unit,
    onOpenTest: (DiagnosticTestItem) -> Unit,
    onResetAll: () -> Unit,
    onOpenReport: () -> Unit
) {
    val passed = androidx.compose.runtime.remember(tests) { tests.count { it.status == TestStatus.PASSED } }
    val failed = androidx.compose.runtime.remember(tests) { tests.count { it.status == TestStatus.FAILED } }
    val total = tests.size
    val progress = if (total > 0) (passed + failed).toFloat() / total else 0f

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(BgPrimary),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Single Inverse Dark KPI Plate per screen (DESIGN.md §2.1)
        item {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(16.dp))
                    .background(InverseSurface)
                    .border(1.dp, InverseBorder, RoundedCornerShape(16.dp))
                    .padding(16.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(
                        modifier = Modifier.weight(1f),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        // MobiMarket MM Brand Capsule
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .background(Color.White)
                                .border(1.5.dp, AccentLime, RoundedCornerShape(10.dp))
                                .padding(horizontal = 8.dp, vertical = 5.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Row {
                                Text("M", color = AccentLime, fontWeight = FontWeight.ExtraBold, style = MaterialTheme.typography.titleMedium)
                                Text("M", color = AccentCobalt, fontWeight = FontWeight.ExtraBold, style = MaterialTheme.typography.titleMedium)
                            }
                        }
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "MOBIMARKET DIAG • ДІАГНОСТИКА",
                                style = MaterialTheme.typography.labelSmall,
                                color = AccentOnInverse,
                                fontWeight = FontWeight.Bold
                            )
                            Spacer(Modifier.height(2.dp))
                            Text(
                                text = "${systemInfo.brand} ${systemInfo.model}",
                                style = MaterialTheme.typography.titleLarge,
                                fontWeight = FontWeight.Bold,
                                color = InverseInk
                            )
                            Text(
                                text = "Android ${systemInfo.androidVersion} (SDK ${systemInfo.sdkInt}) • ${systemInfo.cpuAbi}",
                                style = MaterialTheme.typography.bodySmall,
                                color = InverseMuted
                            )
                        }
                    }
                    IconButton(onClick = onRefreshSystemInfo) {
                        Icon(Icons.Rounded.Refresh, contentDescription = "Оновити", tint = AccentOnInverse)
                    }
                }

                Spacer(modifier = Modifier.height(14.dp))
                LinearProgressIndicator(
                    progress = { progress },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(7.dp)
                        .clip(RoundedCornerShape(4.dp)),
                    color = if (failed > 0) StatusWarn else AccentOnInverse,
                    trackColor = InverseElevated
                )
                Spacer(modifier = Modifier.height(12.dp))

                Text(
                    text = "Пройдено: $passed/$total • Помилок: $failed",
                    style = MaterialTheme.typography.labelLarge,
                    color = InverseInk
                )

                Spacer(modifier = Modifier.height(12.dp))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    OutlinedButton(
                        onClick = onResetAll,
                        shape = RoundedCornerShape(10.dp),
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
                        border = androidx.compose.foundation.BorderStroke(1.dp, InverseBorder)
                    ) {
                        Text("Скинути", color = InverseMuted, maxLines = 1, softWrap = false)
                    }
                    Button(
                        onClick = onOpenReport,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = AccentTeal,
                            contentColor = Color.White
                        ),
                        shape = RoundedCornerShape(10.dp),
                        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 10.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text(
                            "Оформити в CRM",
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1,
                            softWrap = false
                        )
                    }
                }
            }
        }

        // System Health Quick Specs (Light Surface Card)
        item {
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
                    text = "Характеристики та стан",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold,
                    color = TextPrimary
                )
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    val chargeText = if (systemInfo.batteryLevel >= 0) "${systemInfo.batteryLevel}% (${systemInfo.batteryStatus})" else "Завантаження..."
                    SpecChip(
                        label = "Заряд та температура",
                        value = "$chargeText • ${systemInfo.batteryTempC}°C",
                        modifier = Modifier.weight(1f)
                    )
                    val healthText = buildString {
                        if (systemInfo.batteryHealthPct != null) {
                            append("${systemInfo.batteryHealthPct}% ")
                        } else {
                            append("${systemInfo.batteryHealth} ")
                        }
                        if (systemInfo.batteryEstimatedFullMah != null && systemInfo.batteryDesignMah != null) {
                            append("(${systemInfo.batteryEstimatedFullMah}/${systemInfo.batteryDesignMah} mAh)")
                        } else if (systemInfo.batteryEstimatedFullMah != null) {
                            append("(~${systemInfo.batteryEstimatedFullMah} mAh)")
                        } else if (systemInfo.batteryDesignMah != null) {
                            append("(Проект: ${systemInfo.batteryDesignMah} mAh)")
                        }
                        if (systemInfo.batteryCycleCount != null) {
                            append(" • ${systemInfo.batteryCycleCount} ц.")
                        }
                    }.trim()
                    SpecChip(
                        label = "Здоров'я АКБ →",
                        value = healthText,
                        highlight = when {
                            (systemInfo.batteryHealthPct ?: 100) < 75 -> StatusFail
                            (systemInfo.batteryHealthPct ?: 100) < 85 -> StatusWarn
                            else -> StatusPass
                        },
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(10.dp))
                            .clickable(onClick = onOpenBatteryDetail)
                    )
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    SpecChip(
                        label = "RAM",
                        value = "${systemInfo.ramAvailableGb}/${systemInfo.ramTotalGb} GB",
                        modifier = Modifier.weight(1f)
                    )
                    SpecChip(
                        label = "Пам'ять",
                        value = "${systemInfo.storageFreeGb}/${systemInfo.storageTotalGb} GB",
                        modifier = Modifier.weight(1f)
                    )
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    SpecChip(
                        label = "Root",
                        value = if (systemInfo.isRooted) "ВИЯВЛЕНО" else "Чистий",
                        highlight = if (systemInfo.isRooted) StatusFail else StatusPass,
                        modifier = Modifier.weight(1f)
                    )
                    SpecChip(
                        label = "Bootloader",
                        value = systemInfo.bootloaderStatus,
                        modifier = Modifier.weight(1f)
                    )
                }
            }
        }

        // Passive P1 Security & Modules Card
        item {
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
                    text = "Безпека та модулі (автоперевірка)",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold,
                    color = TextPrimary
                )
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    SpecChip(
                        label = "Widevine DRM",
                        value = systemInfo.widevineLevel,
                        highlight = if (systemInfo.widevineLevel == "L1") StatusPass else StatusWarn,
                        modifier = Modifier.weight(1f)
                    )
                    SpecChip(
                        label = "Knox / MDM",
                        value = if (systemInfo.mdmAdminCount > 0) "MDM: ${systemInfo.mdmAdminCount}" else systemInfo.knoxWarrantyBit,
                        highlight = if (systemInfo.mdmAdminCount > 0 || systemInfo.knoxWarrantyBit.contains("0x1")) StatusFail else StatusPass,
                        modifier = Modifier.weight(1f)
                    )
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    SpecChip(
                        label = "SIM / eSIM",
                        value = "${systemInfo.simSlotCount} SIM • eSIM: ${if (systemInfo.hasEsim) "Так" else "Ні"}",
                        modifier = Modifier.weight(1f)
                    )
                    SpecChip(
                        label = "NFC / Камери",
                        value = "NFC: ${if (systemInfo.hasNfc) (if (systemInfo.nfcEnabled) "ВКЛ" else "Є") else "Ні"} • ${systemInfo.cameraCount} модулів",
                        modifier = Modifier.weight(1f)
                    )
                }
                SpecChip(
                    label = "Біометрія (відбиток / обличчя)",
                    value = systemInfo.biometricStatus,
                    highlight = if (systemInfo.biometricStatus.contains("Відсутній") || systemInfo.biometricStatus.contains("Недоступний")) StatusFail else StatusPass,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        }

        item {
            Text(
                text = "Чек-лист перевірки (${tests.size})",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
                color = TextPrimary,
                modifier = Modifier.padding(top = 4.dp)
            )
        }

        items(
            items = tests,
            key = { it.id },
            contentType = { it.category }
        ) { test ->
            TestRowCard(test = test, onClick = { onOpenTest(test) })
        }

        item { Spacer(modifier = Modifier.height(16.dp)) }
    }
}

@Composable
private fun SpecChip(
    label: String,
    value: String,
    modifier: Modifier = Modifier,
    highlight: Color = TextPrimary
) {
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(10.dp))
            .background(BgSecondary)
            .padding(horizontal = 10.dp, vertical = 8.dp)
    ) {
        Text(text = label, style = MaterialTheme.typography.labelSmall, color = TextSecondary)
        Text(
            text = value,
            style = MaterialTheme.typography.bodyMedium,
            fontWeight = FontWeight.SemiBold,
            color = highlight
        )
    }
}

@Composable
private fun TestRowCard(test: DiagnosticTestItem, onClick: () -> Unit) {
    val statusColor = when (test.status) {
        TestStatus.PASSED -> StatusPass
        TestStatus.FAILED -> StatusFail
        TestStatus.SKIPPED -> StatusWarn
        TestStatus.PENDING -> StatusNeutral
    }
    val statusBg = when (test.status) {
        TestStatus.PASSED -> StatusPassBg
        TestStatus.FAILED -> StatusFailBg
        TestStatus.SKIPPED -> StatusWarnBg
        TestStatus.PENDING -> StatusNeutralBg
    }
    val icon: ImageVector = when (test.category) {
        TestCategory.DISPLAY -> Icons.Rounded.Smartphone
        TestCategory.AUDIO -> Icons.AutoMirrored.Rounded.VolumeUp
        TestCategory.CAMERA -> Icons.Rounded.CameraAlt
        TestCategory.HARDWARE -> Icons.Rounded.Vibration
        TestCategory.SENSORS -> Icons.Rounded.Sensors
        TestCategory.CONNECTIVITY -> Icons.Rounded.Wifi
    }

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(BgSurface)
            .border(1.dp, BorderSubtle, RoundedCornerShape(12.dp))
            .clickable(onClick = onClick)
            .padding(14.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            modifier = Modifier
                .size(40.dp)
                .clip(CircleShape)
                .background(if (test.status == TestStatus.PENDING) AccentTealSubtle else statusBg),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                icon,
                contentDescription = null,
                tint = if (test.status == TestStatus.PENDING) AccentTealInk else statusColor
            )
        }
        Spacer(modifier = Modifier.width(12.dp))
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = test.name,
                style = MaterialTheme.typography.bodyLarge,
                fontWeight = FontWeight.SemiBold,
                color = TextPrimary
            )
            Text(
                text = test.details ?: test.description,
                style = MaterialTheme.typography.bodySmall,
                color = TextSecondary,
                maxLines = 1
            )
        }
        Spacer(modifier = Modifier.width(8.dp))
        Surface(
            color = statusBg,
            shape = RoundedCornerShape(50)
        ) {
            Text(
                text = test.status.labelUk,
                style = MaterialTheme.typography.labelSmall,
                color = statusColor,
                fontWeight = FontWeight.Bold,
                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
            )
        }
    }
}
