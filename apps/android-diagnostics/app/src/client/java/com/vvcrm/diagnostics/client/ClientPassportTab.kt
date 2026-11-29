package com.vvcrm.diagnostics.client

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vvcrm.diagnostics.ui.theme.*
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private const val MOBIMARKET_SHOP_URL = "https://mobimarket-ua.vercel.app/shop"

@Composable
fun ClientPassportTab(
    state: ClientUiState.Active,
    onRefresh: () -> Unit,
    onGoToSelfCheck: () -> Unit,
    onGoToService: () -> Unit,
    onReset: () -> Unit,
) {
    val context = LocalContext.current
    val passport = state.passport
    var showPrice by remember { mutableStateOf(false) }
    var showResetDialog by remember { mutableStateOf(false) }

    if (showResetDialog) {
        AlertDialog(
            onDismissRequest = { showResetDialog = false },
            containerColor = BgSurface,
            title = { Text("Змінити пристрій?", fontWeight = FontWeight.Bold, color = TextPrimary) },
            text = {
                Text(
                    "Поточний цифровий паспорт буде відключено від цього пристрою. Ви зможете активувати його знову за QR-кодом або IMEI.",
                    color = TextSecondary,
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        showResetDialog = false
                        onReset()
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = StatusFail),
                ) {
                    Text("Змінити", maxLines = 1, softWrap = false)
                }
            },
            dismissButton = {
                TextButton(onClick = { showResetDialog = false }) {
                    Text("Скасувати", color = TextSecondary, maxLines = 1, softWrap = false)
                }
            },
        )
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(BgPrimary)
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        // Brand Header with MM Logo Capsule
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
                    shape = RoundedCornerShape(12.dp),
                    color = BgSurface,
                    modifier = Modifier.border(1.5.dp, AccentLime, RoundedCornerShape(12.dp)),
                ) {
                    Text(
                        text = buildAnnotatedString {
                            withStyle(SpanStyle(color = AccentLime, fontWeight = FontWeight.ExtraBold)) {
                                append("M")
                            }
                            withStyle(SpanStyle(color = AccentCobalt, fontWeight = FontWeight.ExtraBold)) {
                                append("M")
                            }
                        },
                        fontSize = 18.sp,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                    )
                }
                Column {
                    Text(
                        text = "MobiMarket Care",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.ExtraBold,
                        color = TextPrimary,
                    )
                    Text(
                        text = "Цифровий паспорт та гарантія",
                        style = MaterialTheme.typography.labelMedium,
                        color = TextSecondary,
                    )
                }
            }

            Surface(
                shape = CircleShape,
                color = BgSurface,
                modifier = Modifier
                    .size(40.dp)
                    .border(1.dp, BorderSubtle, CircleShape)
                    .clip(CircleShape)
                    .clickable(enabled = !state.isRefreshing) { onRefresh() },
            ) {
                Box(contentAlignment = Alignment.Center) {
                    if (state.isRefreshing) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(18.dp),
                            strokeWidth = 2.dp,
                            color = AccentCobalt,
                        )
                    } else {
                        Icon(
                            Icons.Rounded.Refresh,
                            contentDescription = "Оновити",
                            tint = AccentCobalt,
                            modifier = Modifier.size(20.dp),
                        )
                    }
                }
            }
        }

        // Non-blocking update banner
        if (passport.appVersionStatus.updateRequired) {
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp),
                color = StatusWarnBg,
            ) {
                Row(
                    modifier = Modifier.padding(12.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(Icons.Rounded.SystemUpdate, contentDescription = null, tint = StatusWarn)
                    Text(
                        text = "Доступне оновлення MobiMarket Care. Ваш збережений талон продовжує працювати.",
                        style = MaterialTheme.typography.bodySmall,
                        color = TextPrimary,
                    )
                }
            }
        }

        // Offline badge
        if (state.isOffline && state.cachedAtMillis > 0L) {
            val formattedCache = remember(state.cachedAtMillis) {
                SimpleDateFormat("dd.MM HH:mm", Locale.getDefault()).format(Date(state.cachedAtMillis))
            }
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, BorderSubtle, RoundedCornerShape(10.dp)),
                shape = RoundedCornerShape(10.dp),
                color = BgSecondary,
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(Icons.Rounded.CloudOff, contentDescription = null, tint = TextSecondary, modifier = Modifier.size(16.dp))
                    Text(
                        text = "Останнє оновлення: $formattedCache (офлайн)",
                        style = MaterialTheme.typography.labelMedium,
                        color = TextSecondary,
                    )
                }
            }
        }

        // Premium Warranty Hero Card
        val isRevoked = passport.status == "revoked"
        val isExpired = passport.status == "expired"
        val progress = if (isRevoked || isExpired || passport.daysTotal <= 0) {
            0f
        } else {
            (passport.daysRemaining.toFloat() / passport.daysTotal.toFloat()).coerceIn(0f, 1f)
        }

        val heroBrush = if (isRevoked) {
            Brush.linearGradient(listOf(Color(0xFF45101B), Color(0xFF2B0910)))
        } else {
            Brush.linearGradient(listOf(InverseSurface, Color(0xFF1338BE)))
        }

        Box(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(22.dp))
                .background(heroBrush)
                .border(1.dp, InverseBorder, RoundedCornerShape(22.dp))
                .padding(20.dp),
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    val statusLabel = when {
                        isRevoked -> "АНУЛЬОВАНО"
                        isExpired -> "ЗАКІНЧИЛАСЬ"
                        else -> "ГАРАНТІЯ АКТИВНА"
                    }
                    val badgeBg = when {
                        isRevoked -> StatusFail
                        isExpired -> StatusWarn
                        else -> AccentLime
                    }
                    val badgeText = if (isRevoked || isExpired) Color.White else TextPrimary

                    Surface(shape = RoundedCornerShape(8.dp), color = badgeBg) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp),
                        ) {
                            Icon(
                                imageVector = if (isRevoked) Icons.Rounded.GppBad else Icons.Rounded.VerifiedUser,
                                contentDescription = null,
                                tint = badgeText,
                                modifier = Modifier.size(14.dp),
                            )
                            Text(
                                text = statusLabel,
                                color = badgeText,
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.ExtraBold,
                            )
                        }
                    }

                    if (!isRevoked && !isExpired) {
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = Color.White.copy(alpha = 0.12f),
                        ) {
                            Text(
                                text = "${passport.daysRemaining} дн. залишилось",
                                color = AccentLime,
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                            )
                        }
                    }
                }

                val deviceTitle = listOf(passport.device.brand, passport.device.model)
                    .filter { it.isNotBlank() }
                    .joinToString(" ")
                    .ifBlank { "Смартфон MobiMarket" }

                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(
                        text = deviceTitle,
                        color = InverseInk,
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.ExtraBold,
                    )
                    val subtitleSpecs = listOfNotNull(
                        passport.device.ram?.takeIf { it.isNotBlank() },
                        passport.device.storage?.takeIf { it.isNotBlank() },
                        passport.device.color?.takeIf { it.isNotBlank() },
                    ).joinToString(" • ")
                    if (subtitleSpecs.isNotBlank()) {
                        Text(
                            text = subtitleSpecs,
                            color = InverseMuted,
                            style = MaterialTheme.typography.bodySmall,
                        )
                    }
                }

                if (isRevoked) {
                    Text(
                        text = passport.revokedReason
                            ?: "Гарантійний талон анульовано (товар повернуто або обміняно). Якщо це помилка — зв'яжіться з підтримкою.",
                        color = InverseMuted,
                        style = MaterialTheme.typography.bodySmall,
                    )
                    Button(
                        onClick = onGoToService,
                        colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = TextPrimary),
                        shape = RoundedCornerShape(10.dp),
                    ) {
                        Text("Зв'язатися з підтримкою", fontWeight = FontWeight.SemiBold, maxLines = 1, softWrap = false)
                    }
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        LinearProgressIndicator(
                            progress = { progress },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(8.dp)
                                .clip(RoundedCornerShape(4.dp)),
                            color = AccentLime,
                            trackColor = Color.White.copy(alpha = 0.16f),
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Column {
                                Text("Початок гарантії", color = InverseMuted, style = MaterialTheme.typography.labelSmall)
                                Text(
                                    text = formatShortDate(passport.warrantyStart),
                                    color = InverseInk,
                                    style = MaterialTheme.typography.labelLarge,
                                    fontWeight = FontWeight.SemiBold,
                                )
                            }
                            Column(horizontalAlignment = Alignment.End) {
                                Text("Діє до", color = InverseMuted, style = MaterialTheme.typography.labelSmall)
                                Text(
                                    text = formatShortDate(passport.warrantyEnd),
                                    color = AccentLime,
                                    style = MaterialTheme.typography.labelLarge,
                                    fontWeight = FontWeight.Bold,
                                )
                            }
                        }
                    }
                }
            }
        }

        // Quick Actions Grid
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            QuickActionTile(
                modifier = Modifier.weight(1f),
                icon = Icons.Rounded.TouchApp,
                iconBg = AccentCobaltSubtle,
                iconTint = AccentCobalt,
                title = "Самоперевірка",
                subtitle = "Екран, звук, камера",
                onClick = onGoToSelfCheck,
            )
            QuickActionTile(
                modifier = Modifier.weight(1f),
                icon = Icons.Rounded.SupportAgent,
                iconBg = Color(0xFFF0FDF4),
                iconTint = StatusPass,
                title = "Сервіс 24/7",
                subtitle = if (passport.openServiceRequest != null) "Є активна заявка" else "Оформити звернення",
                onClick = onGoToService,
            )
        }

        // Premium Shop CTA Card -> /shop
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(20.dp))
                .clickable {
                    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(MOBIMARKET_SHOP_URL))
                    runCatching { context.startActivity(intent) }
                        .onFailure { Toast.makeText(context, "Не вдалося відкрити магазин", Toast.LENGTH_SHORT).show() }
                },
            shape = RoundedCornerShape(20.dp),
            color = BgSurface,
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.5.dp, AccentCobalt.copy(alpha = 0.25f), RoundedCornerShape(20.dp))
                    .background(
                        Brush.horizontalGradient(
                            listOf(Color(0xFFFFFFFF), Color(0xFFEDF1FA))
                        )
                    )
                    .padding(16.dp),
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = AccentLime.copy(alpha = 0.2f),
                        ) {
                            Text(
                                text = "КАТАЛОГ MOBIMARKET",
                                color = Color(0xFF3F6212),
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.ExtraBold,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                            )
                        }
                        Icon(
                            Icons.Rounded.Storefront,
                            contentDescription = null,
                            tint = AccentCobalt,
                            modifier = Modifier.size(22.dp),
                        )
                    }

                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            text = "Техніка, яка працює на вас",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = TextPrimary,
                        )
                        Text(
                            text = "Перевірені смартфони з гарантією, аксесуари та вигідний Trade-In у нашому магазині.",
                            style = MaterialTheme.typography.bodySmall,
                            color = TextSecondary,
                        )
                    }

                    Button(
                        onClick = {
                            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(MOBIMARKET_SHOP_URL))
                            runCatching { context.startActivity(intent) }
                                .onFailure { Toast.makeText(context, "Не вдалося відкрити магазин", Toast.LENGTH_SHORT).show() }
                        },
                        modifier = Modifier.fillMaxWidth().height(46.dp),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = AccentCobalt,
                            contentColor = Color.White,
                        ),
                    ) {
                        Text(
                            text = "Перейти в магазин",
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            softWrap = false,
                        )
                        Spacer(Modifier.width(8.dp))
                        Icon(
                            Icons.AutoMirrored.Rounded.ArrowForward,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp),
                        )
                    }
                }
            }
        }

        // Purchase & Device Details
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, BorderSubtle, RoundedCornerShape(16.dp)),
            shape = RoundedCornerShape(16.dp),
            color = BgSurface,
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text(
                    text = "Деталі покупки та пристрою",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = TextPrimary,
                )

                val config = listOfNotNull(
                    passport.device.ram,
                    passport.device.storage,
                    passport.device.color,
                ).joinToString(" • ")
                if (config.isNotBlank()) {
                    DetailRow("Конфігурація", config)
                }
                if (!passport.device.imei.isNullOrBlank()) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(8.dp))
                            .clickable {
                                val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                                cm.setPrimaryClip(ClipData.newPlainText("IMEI", passport.device.imei))
                                Toast.makeText(context, "IMEI скопійовано", Toast.LENGTH_SHORT).show()
                            }
                            .padding(vertical = 2.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text("IMEI", style = MaterialTheme.typography.bodySmall, color = TextSecondary)
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Text(
                                text = passport.device.imei,
                                style = MaterialTheme.typography.bodyMedium,
                                fontWeight = FontWeight.SemiBold,
                                fontFamily = FontFamily.Monospace,
                                color = TextPrimary,
                            )
                            Icon(
                                Icons.Rounded.ContentCopy,
                                contentDescription = "Копіювати IMEI",
                                tint = AccentCobalt,
                                modifier = Modifier.size(15.dp),
                            )
                        }
                    }
                }
                if (!passport.device.serialNumber.isNullOrBlank()) {
                    DetailRow("Серійний №", passport.device.serialNumber, mono = true)
                }
                DetailRow("Дата покупки", formatShortDate(passport.warrantyStart))

                if (passport.purchasePrice != null) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text("Вартість", style = MaterialTheme.typography.bodySmall, color = TextSecondary)
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                text = if (showPrice) "${passport.purchasePrice.toInt()} ₴" else "••••• ₴",
                                style = MaterialTheme.typography.bodyMedium,
                                fontWeight = FontWeight.SemiBold,
                                color = TextPrimary,
                            )
                            IconButton(
                                onClick = { showPrice = !showPrice },
                                modifier = Modifier.size(28.dp),
                            ) {
                                Icon(
                                    imageVector = if (showPrice) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility,
                                    contentDescription = "Показати/сховати ціну",
                                    tint = TextSecondary,
                                    modifier = Modifier.size(18.dp),
                                )
                            }
                        }
                    }
                }
            }
        }

        // Warranty Terms
        if (!passport.warrantyTerms.isNullOrBlank()) {
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, BorderSubtle, RoundedCornerShape(16.dp)),
                shape = RoundedCornerShape(16.dp),
                color = BgSurface,
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Text(
                        text = "Умови гарантії",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        color = TextPrimary,
                    )
                    Text(
                        text = passport.warrantyTerms,
                        style = MaterialTheme.typography.bodySmall,
                        color = TextSecondary,
                    )
                }
            }
        }

        // Reset session option
        TextButton(
            onClick = { showResetDialog = true },
            modifier = Modifier.align(Alignment.CenterHorizontally),
        ) {
            Icon(Icons.Rounded.SwapHoriz, contentDescription = null, modifier = Modifier.size(18.dp), tint = TextSecondary)
            Spacer(Modifier.width(6.dp))
            Text("Активувати інший пристрій", color = TextSecondary, maxLines = 1, softWrap = false)
        }
    }
}

@Composable
private fun QuickActionTile(
    modifier: Modifier = Modifier,
    icon: ImageVector,
    iconBg: Color,
    iconTint: Color,
    title: String,
    subtitle: String,
    onClick: () -> Unit,
) {
    Surface(
        modifier = modifier
            .clip(RoundedCornerShape(16.dp))
            .border(1.dp, BorderSubtle, RoundedCornerShape(16.dp))
            .clickable(onClick = onClick),
        shape = RoundedCornerShape(16.dp),
        color = BgSurface,
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(36.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(iconBg),
                contentAlignment = Alignment.Center,
            ) {
                Icon(icon, contentDescription = null, tint = iconTint, modifier = Modifier.size(20.dp))
            }
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = TextPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.labelSmall,
                    color = TextSecondary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}

@Composable
private fun DetailRow(label: String, value: String, mono: Boolean = false) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(label, style = MaterialTheme.typography.bodySmall, color = TextSecondary)
        Text(
            text = value,
            style = MaterialTheme.typography.bodyMedium,
            fontWeight = FontWeight.SemiBold,
            fontFamily = if (mono) FontFamily.Monospace else FontFamily.Default,
            color = TextPrimary,
        )
    }
}

internal fun formatShortDate(iso: String): String {
    if (iso.length < 10) return iso
    val y = iso.substring(0, 4)
    val m = iso.substring(5, 7)
    val d = iso.substring(8, 10)
    return "$d.$m.$y"
}
