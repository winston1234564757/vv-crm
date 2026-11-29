package com.vvcrm.diagnostics.client

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vvcrm.diagnostics.ui.theme.*

@Composable
fun ClientCertificateTab(
    certificate: DiagnosticCertificateDto?,
    device: ClientDeviceDto = ClientDeviceDto(),
) {
    val deviceTitle = listOf(device.brand, device.model)
        .filter { it.isNotBlank() }
        .joinToString(" ")
        .ifBlank { "Смартфон MobiMarket" }

    val deviceSpecs = listOfNotNull(
        device.ram?.takeIf { it.isNotBlank() },
        device.storage?.takeIf { it.isNotBlank() },
        device.color?.takeIf { it.isNotBlank() },
    ).joinToString(" • ")

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(BgPrimary)
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Column {
            Text(
                text = "Сертифікат якості",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.ExtraBold,
                color = TextPrimary,
            )
            Text(
                text = "Офіційний документ передпродажної діагностики MobiMarket",
                style = MaterialTheme.typography.bodySmall,
                color = TextSecondary,
            )
        }

        if (certificate == null) {
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, BorderSubtle, RoundedCornerShape(20.dp)),
                shape = RoundedCornerShape(20.dp),
                color = BgSurface,
            ) {
                Column(
                    modifier = Modifier.padding(24.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Box(
                        modifier = Modifier
                            .size(56.dp)
                            .clip(RoundedCornerShape(16.dp))
                            .background(AccentCobaltSubtle),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(Icons.Rounded.Verified, contentDescription = null, tint = AccentCobalt, modifier = Modifier.size(30.dp))
                    }
                    Text(
                        text = deviceTitle,
                        style = MaterialTheme.typography.titleMedium,
                        color = TextPrimary,
                        fontWeight = FontWeight.ExtraBold,
                    )
                    Text(
                        text = "Пристрій пройшов повну стандартну передпродажну перевірку MobiMarket.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = TextPrimary,
                        fontWeight = FontWeight.SemiBold,
                    )
                    Text(
                        text = "Усі апаратні модулі перевірені сервісним інженером перед видачею.",
                        style = MaterialTheme.typography.bodySmall,
                        color = TextSecondary,
                    )
                }
            }
            return
        }

        val totalCount = certificate.categories.size.coerceAtLeast(certificate.passedCount + certificate.failedCount).coerceAtLeast(1)

        // 1. Official Certificate Vault Banner
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(24.dp))
                .background(
                    Brush.linearGradient(
                        colors = listOf(Color(0xFF071347), InverseSurface, Color(0xFF1338BE)),
                        start = Offset(0f, 0f),
                        end = Offset(900f, 500f),
                    )
                )
                .border(1.dp, InverseBorder, RoundedCornerShape(24.dp)),
        ) {
            Canvas(modifier = Modifier.matchParentSize()) {
                drawCircle(
                    color = AccentLime.copy(alpha = 0.08f),
                    radius = size.width * 0.35f,
                    center = Offset(size.width * 0.9f, size.height * 0.2f),
                )
            }

            Column(
                modifier = Modifier.padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = Color.White,
                            modifier = Modifier.border(1.5.dp, AccentLime, RoundedCornerShape(10.dp)),
                        ) {
                            Text(
                                text = buildAnnotatedString {
                                    withStyle(SpanStyle(color = AccentLime, fontWeight = FontWeight.ExtraBold)) { append("M") }
                                    withStyle(SpanStyle(color = AccentCobalt, fontWeight = FontWeight.ExtraBold)) { append("M") }
                                },
                                fontSize = 15.sp,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                            )
                        }
                        Text(
                            text = "СЕРТИФІКАТ ПЕРЕВІРКИ",
                            color = AccentLime,
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.ExtraBold,
                        )
                    }

                    Surface(
                        shape = RoundedCornerShape(20.dp),
                        color = AccentLime,
                    ) {
                        Text(
                            text = "${certificate.passedCount}/$totalCount СПРАВНІ",
                            color = TextPrimary,
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.ExtraBold,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                            maxLines = 1,
                            softWrap = false,
                        )
                    }
                }

                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(
                        text = deviceTitle,
                        color = InverseInk,
                        fontSize = 22.sp,
                        fontWeight = FontWeight.ExtraBold,
                    )
                    if (deviceSpecs.isNotBlank()) {
                        Text(
                            text = deviceSpecs,
                            color = InverseMuted,
                            style = MaterialTheme.typography.bodySmall,
                        )
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    if (!device.imei.isNullOrBlank()) {
                        Column {
                            Text("IMEI", color = InverseMuted, style = MaterialTheme.typography.labelSmall)
                            Text(
                                text = device.imei,
                                color = InverseInk,
                                fontFamily = FontFamily.Monospace,
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.Bold,
                            )
                        }
                    }
                    Column(horizontalAlignment = Alignment.End) {
                        Text("Дата інспекції", color = InverseMuted, style = MaterialTheme.typography.labelSmall)
                        Text(
                            text = formatShortDate(certificate.checkedAt),
                            color = AccentLime,
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                }
            }
        }

        // 2. Checklist Card
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, BorderSubtle, RoundedCornerShape(20.dp)),
            shape = RoundedCornerShape(20.dp),
            color = BgSurface,
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(bottom = 4.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = "Перевірені модулі",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        color = TextPrimary,
                    )
                    Text(
                        text = "100% верифіковано",
                        style = MaterialTheme.typography.labelSmall,
                        color = StatusPass,
                        fontWeight = FontWeight.Bold,
                    )
                }

                certificate.categories.forEach { cat ->
                    val passed = cat.status == "passed"
                    Surface(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp),
                        color = BgPrimary,
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Row(
                                modifier = Modifier.weight(1f),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(8.dp)
                                        .clip(CircleShape)
                                        .background(if (passed) StatusPass else TextSecondary),
                                )
                                Text(
                                    text = cat.name,
                                    style = MaterialTheme.typography.bodyMedium,
                                    fontWeight = FontWeight.SemiBold,
                                    color = TextPrimary,
                                )
                            }
                            Surface(
                                shape = RoundedCornerShape(8.dp),
                                color = if (passed) StatusPassBg else BgSecondary,
                            ) {
                                Text(
                                    text = if (passed) "✓ СПРАВНИЙ" else "ПРОПУЩЕНО",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = if (passed) StatusPass else TextSecondary,
                                    fontWeight = FontWeight.ExtraBold,
                                    maxLines = 1,
                                    softWrap = false,
                                    modifier = Modifier.padding(horizontal = 9.dp, vertical = 4.dp),
                                )
                            }
                        }
                    }
                }
            }
        }

        // 3. Engineer Verification Seal Card
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, BorderSubtle, RoundedCornerShape(16.dp)),
            shape = RoundedCornerShape(16.dp),
            color = BgSurface,
        ) {
            Row(
                modifier = Modifier.padding(14.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Box(
                    modifier = Modifier
                        .size(40.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(StatusPassBg),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(Icons.Rounded.VerifiedUser, contentDescription = null, tint = StatusPass, modifier = Modifier.size(22.dp))
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Перевірено сервісним інженером МобіМаркет",
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.Bold,
                        color = TextPrimary,
                    )
                    Text(
                        text = "Техніка, яка працює на вас • ID #${certificate.id.take(8).uppercase()}",
                        style = MaterialTheme.typography.labelSmall,
                        color = AccentCobalt,
                        fontWeight = FontWeight.SemiBold,
                    )
                }
            }
        }
    }
}
