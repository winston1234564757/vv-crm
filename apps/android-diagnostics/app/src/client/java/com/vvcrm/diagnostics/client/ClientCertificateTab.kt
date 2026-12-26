package com.vvcrm.diagnostics.client

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.vvcrm.diagnostics.ui.theme.*

@Composable
fun ClientCertificateTab(passport: ClientPassportPayload) {
    val certificate = passport.diagnosticCertificate
    val repairId = certificate?.repairId
    val isRepair = passport.passportType == "repair" || repairId != null
    val repair = if (repairId != null) {
        passport.repairHistory.firstOrNull { it.repairId == repairId }
            ?: passport.repairSummary?.takeIf { it.repairId == repairId }
    } else {
        passport.repairSummary?.takeIf { isRepair }
    }
    val deviceTitle = listOf(passport.device.brand, passport.device.model)
        .filter(String::isNotBlank).joinToString(" ").ifBlank { "Смартфон" }

    Column(
        modifier = Modifier.fillMaxSize().background(BgPrimary)
            .verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 18.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Text(
            if (isRepair) "Сервісний звіт" else "Сертифікат перевірки",
            style = MaterialTheme.typography.headlineSmall,
            color = TextPrimary,
            fontWeight = FontWeight.Bold,
        )
        Surface(modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(24.dp), color = InverseSurface) {
            Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(9.dp)) {
                Text(deviceTitle, style = MaterialTheme.typography.titleLarge, color = InverseInk)
                if (repair != null) {
                    val details = listOfNotNull(
                        repair.trackingToken?.takeIf(String::isNotBlank)?.let { "Квитанція №$it" },
                        repair.completedAt?.takeIf(String::isNotBlank)?.let { "Завершено ${formatShortDate(it)}" },
                    )
                    if (details.isNotEmpty()) {
                        Text(details.joinToString(" · "), color = InverseMuted, style = MaterialTheme.typography.bodyMedium)
                    }
                    Text(
                        text = when (repair.status) {
                            "ready" -> "Готовий до видачі"
                            "handed_over", "completed" -> "Ремонт виконано"
                            "cancelled" -> "Ремонт скасовано"
                            else -> "Ремонт у роботі"
                        },
                        color = AccentLime,
                        style = MaterialTheme.typography.labelLarge,
                    )
                }
                if (certificate != null) {
                    Text(
                        "Дата діагностики · ${formatShortDate(certificate.checkedAt)}",
                        color = InverseMuted,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
            }
        }

        val diagnosis = repair?.diagnosisResult?.takeIf(String::isNotBlank)
        val modules = repair?.replacedModules.orEmpty()
        if (diagnosis != null || modules.isNotEmpty()) {
            Surface(modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(20.dp), color = BgSurface) {
                Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (diagnosis != null) {
                        Text("Висновок майстра", style = MaterialTheme.typography.titleMedium, color = TextPrimary)
                        Text(diagnosis, style = MaterialTheme.typography.bodyMedium, color = TextSecondary)
                    }
                    if (modules.isNotEmpty()) {
                        Text("Замінені деталі", style = MaterialTheme.typography.titleMedium, color = TextPrimary)
                        modules.forEach { module ->
                            val quantity = if (module.quantity > 1) " ×${module.quantity}" else ""
                            Text(module.name + quantity, color = TextSecondary, style = MaterialTheme.typography.bodyMedium)
                        }
                    }
                }
            }
        }

        Surface(modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(20.dp), color = BgSurface) {
            Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(
                    when {
                        isRepair -> "Діагностика в межах ремонту"
                        passport.repairSummary != null -> "Діагностика пристрою"
                        else -> "Передпродажна діагностика"
                    },
                    style = MaterialTheme.typography.titleMedium,
                    color = TextPrimary,
                )
                if (certificate == null) {
                    Text(
                        if (isRepair) "Результати тестів ще не додані до цього ремонту."
                        else "Сертифікат із результатами тестів поки недоступний.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = TextSecondary,
                    )
                } else {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        CertificateCount(certificate.passedCount, "Справні", StatusPass, Modifier.weight(1f))
                        CertificateCount(certificate.failedCount, "Несправні", StatusFail, Modifier.weight(1f))
                        CertificateCount(certificate.skippedCount, "Пропущені", TextSecondary, Modifier.weight(1f))
                    }
                    certificate.categories.forEach { test ->
                        HorizontalDivider(color = BorderSubtle)
                        val (label, color) = when (test.status) {
                            "passed" -> "Справний" to StatusPass
                            "failed" -> "Несправний" to StatusFail
                            "skipped" -> "Пропущено" to TextSecondary
                            else -> "Очікує перевірки" to TextSecondary
                        }
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            Text(test.name, Modifier.weight(1f), color = TextPrimary, style = MaterialTheme.typography.bodyMedium)
                            Text(label, color = color, style = MaterialTheme.typography.labelMedium)
                        }
                    }
                    Text("Номер звіту ${certificate.id.take(8).uppercase()}", color = TextSecondary, style = MaterialTheme.typography.labelMedium)
                }
            }
        }
    }
}

@Composable
private fun CertificateCount(value: Int, label: String, color: Color, modifier: Modifier) {
    Column(modifier.padding(vertical = 4.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
        Text(value.toString(), style = MaterialTheme.typography.titleLarge, color = color, fontWeight = FontWeight.Bold)
        Text(label, style = MaterialTheme.typography.bodySmall, color = TextSecondary)
    }
}
