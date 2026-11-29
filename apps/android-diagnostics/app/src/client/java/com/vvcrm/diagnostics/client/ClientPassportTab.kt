package com.vvcrm.diagnostics.client

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.foundation.Canvas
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
import androidx.compose.material.icons.automirrored.rounded.FactCheck
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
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
import kotlinx.coroutines.delay
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private const val MOBIMARKET_SHOP_URL = "https://mobimarket-ua.vercel.app/shop"

@Composable
fun ClientPassportTab(
    state: ClientUiState.Active,
    onRefresh: () -> Unit,
    onGoToCertificate: () -> Unit,
    onGoToSelfCheck: () -> Unit,
    onGoToService: () -> Unit,
    onReset: () -> Unit,
) {
    val context = LocalContext.current
    val passport = state.passport
    var showResetDialog by remember { mutableStateOf(false) }
    var imeiCopied by remember { mutableStateOf(false) }

    fun openShop() {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(MOBIMARKET_SHOP_URL))
        runCatching { context.startActivity(intent) }
            .onFailure { Toast.makeText(context, "Не вдалося відкрити магазин", Toast.LENGTH_SHORT).show() }
    }

    LaunchedEffect(imeiCopied) {
        if (imeiCopied) {
            delay(2000)
            imeiCopied = false
        }
    }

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
        // 1. Top Brand Shell Bar
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(11.dp),
            ) {
                Surface(
                    shape = RoundedCornerShape(13.dp),
                    color = BgSurface,
                    modifier = Modifier.border(1.5.dp, AccentLime, RoundedCornerShape(13.dp)),
                ) {
                    Text(
                        text = buildAnnotatedString {
                            withStyle(SpanStyle(color = AccentLime, fontWeight = FontWeight.ExtraBold)) { append("M") }
                            withStyle(SpanStyle(color = AccentCobalt, fontWeight = FontWeight.ExtraBold)) { append("M") }
                        },
                        fontSize = 18.sp,
                        modifier = Modifier.padding(horizontal = 11.dp, vertical = 7.dp),
                    )
                }
                Column {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Text(
                            text = "MobiMarket Care",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.ExtraBold,
                            color = TextPrimary,
                        )
                        Box(
                            modifier = Modifier
                                .size(7.dp)
                                .clip(CircleShape)
                                .background(if (state.isOffline) StatusWarn else StatusPass),
                        )
                    }
                    Text(
                        text = if (state.isOffline) "Офлайн-режим • дані збережено" else "Цифровий паспорт та захист",
                        style = MaterialTheme.typography.labelSmall,
                        color = TextSecondary,
                    )
                }
            }

            Surface(
                shape = CircleShape,
                color = BgSurface,
                modifier = Modifier
                    .size(44.dp)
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
                shape = RoundedCornerShape(14.dp),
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
                    .border(1.dp, BorderSubtle, RoundedCornerShape(12.dp)),
                shape = RoundedCornerShape(12.dp),
                color = BgSecondary,
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(Icons.Rounded.CloudOff, contentDescription = null, tint = TextSecondary, modifier = Modifier.size(16.dp))
                    Text(
                        text = "Останнє оновлення: $formattedCache",
                        style = MaterialTheme.typography.labelMedium,
                        color = TextSecondary,
                    )
                }
            }
        }

        // 2. Holographic Warranty Vault Card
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
            Brush.linearGradient(
                colors = listOf(Color(0xFF071347), InverseSurface, Color(0xFF1338BE)),
                start = Offset(0f, 0f),
                end = Offset(900f, 600f),
            )
        }

        Box(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(24.dp))
                .background(heroBrush)
                .border(1.dp, InverseBorder, RoundedCornerShape(24.dp)),
        ) {
            Canvas(modifier = Modifier.matchParentSize()) {
                drawCircle(
                    color = AccentLime.copy(alpha = 0.08f),
                    radius = size.width * 0.38f,
                    center = Offset(size.width * 0.92f, size.height * 0.15f),
                )
                drawCircle(
                    color = Color.White.copy(alpha = 0.05f),
                    radius = size.width * 0.28f,
                    center = Offset(size.width * 0.1f, size.height * 0.9f),
                )
            }

            Column(
                modifier = Modifier.padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    val statusLabel = when {
                        isRevoked -> "ТАЛОН АНУЛЬОВАНО"
                        isExpired -> "ТЕРМІН ЗАВЕРШЕНО"
                        else -> "ГАРАНТІЯ АКТИВНА"
                    }
                    val badgeBg = when {
                        isRevoked -> StatusFail
                        isExpired -> StatusWarn
                        else -> AccentLime
                    }
                    val badgeText = if (isRevoked || isExpired) Color.White else TextPrimary

                    Surface(shape = RoundedCornerShape(20.dp), color = badgeBg) {
                        Row(
                            modifier = Modifier.padding(horizontal = 11.dp, vertical = 5.dp),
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
                                maxLines = 1,
                                softWrap = false,
                            )
                        }
                    }

                    Text(
                        text = "CARE #${passport.passportId.take(6).uppercase()}",
                        color = InverseMuted,
                        fontFamily = FontFamily.Monospace,
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.SemiBold,
                    )
                }

                val deviceTitle = listOf(passport.device.brand, passport.device.model)
                    .filter { it.isNotBlank() }
                    .joinToString(" ")
                    .ifBlank { "Смартфон MobiMarket" }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.Bottom,
                ) {
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        Text(
                            text = deviceTitle,
                            color = InverseInk,
                            fontSize = 23.sp,
                            fontWeight = FontWeight.ExtraBold,
                            lineHeight = 28.sp,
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

                    if (!isRevoked && !isExpired) {
                        Column(horizontalAlignment = Alignment.End) {
                            Text(
                                text = "${passport.daysRemaining}",
                                color = AccentLime,
                                fontSize = 28.sp,
                                fontWeight = FontWeight.ExtraBold,
                                lineHeight = 28.sp,
                            )
                            Text(
                                text = "дн. захисту",
                                color = InverseMuted,
                                style = MaterialTheme.typography.labelSmall,
                            )
                        }
                    }
                }

                if (!passport.customerName.isNullOrBlank()) {
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = Color.White.copy(alpha = 0.1f),
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Icon(
                                Icons.Rounded.Person,
                                contentDescription = null,
                                tint = AccentLime,
                                modifier = Modifier.size(15.dp),
                            )
                            Text(
                                text = "Власник: ${passport.customerName}",
                                color = InverseInk,
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.SemiBold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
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
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.height(46.dp),
                    ) {
                        Text("Зв'язатися з підтримкою", fontWeight = FontWeight.Bold, maxLines = 1, softWrap = false)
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
                            Text(
                                text = "Початок: ${formatShortDate(passport.warrantyStart)}",
                                color = InverseMuted,
                                style = MaterialTheme.typography.labelMedium,
                            )
                            Text(
                                text = "Діє до: ${formatShortDate(passport.warrantyEnd)}",
                                color = InverseInk,
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.Bold,
                            )
                        }
                    }
                }
            }
        }

        // 3. Bento Interactive Hub (2 Tiles + 1 Full-Width Service Banner)
        val cert = passport.diagnosticCertificate
        val certBadge = if (cert != null) "${cert.passedCount} тестів ОК" else "Перевірено"

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            BentoFeatureTile(
                modifier = Modifier.weight(1f),
                icon = Icons.AutoMirrored.Rounded.FactCheck,
                iconBg = AccentCobaltSubtle,
                iconTint = AccentCobalt,
                badgeText = certBadge,
                badgeColor = StatusPass,
                title = "Сертифікат",
                subtitle = "Звіт інженера",
                onClick = onGoToCertificate,
            )
            BentoFeatureTile(
                modifier = Modifier.weight(1f),
                icon = Icons.Rounded.TouchApp,
                iconBg = Color(0xFFF0FDF4),
                iconTint = StatusPass,
                badgeText = "6 модулів",
                badgeColor = AccentCobalt,
                title = "Самоперевірка",
                subtitle = "Екран, звук, камера",
                onClick = onGoToSelfCheck,
            )
        }

        val openReq = passport.openServiceRequest
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(18.dp))
                .border(
                    width = 1.dp,
                    color = if (openReq != null) AccentCobalt.copy(alpha = 0.4f) else BorderSubtle,
                    shape = RoundedCornerShape(18.dp),
                )
                .clickable(onClick = onGoToService),
            shape = RoundedCornerShape(18.dp),
            color = BgSurface,
        ) {
            Row(
                modifier = Modifier.padding(14.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Box(
                    modifier = Modifier
                        .size(44.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(if (openReq != null) AccentCobalt else AccentCobaltSubtle),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        imageVector = Icons.Rounded.SupportAgent,
                        contentDescription = null,
                        tint = if (openReq != null) Color.White else AccentCobalt,
                        modifier = Modifier.size(22.dp),
                    )
                }
                Column(modifier = Modifier.weight(1f)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Text(
                            text = if (openReq != null) "Активна заявка в сервісі" else "Сервіс та підтримка 24/7",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                            color = TextPrimary,
                        )
                        if (openReq != null) {
                            Surface(shape = RoundedCornerShape(6.dp), color = AccentCobaltSubtle) {
                                Text(
                                    text = "В ОБРОБЦІ",
                                    color = AccentCobalt,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                                )
                            }
                        }
                    }
                    Text(
                        text = if (openReq != null) {
                            openReq.description
                        } else {
                            "Швидкий зв'язок у Telegram або запис на гарантійний огляд"
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = TextSecondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                Icon(
                    Icons.AutoMirrored.Rounded.ArrowForward,
                    contentDescription = null,
                    tint = AccentCobalt,
                    modifier = Modifier.size(18.dp),
                )
            }
        }

        // 4. High-Impact Promotional Bento Ad Banner -> /shop
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(24.dp))
                .background(
                    Brush.linearGradient(
                        colors = listOf(Color(0xFF06103A), Color(0xFF0F2D9E), Color(0xFF0B5FFF)),
                        start = Offset(0f, 0f),
                        end = Offset(1000f, 700f),
                    )
                )
                .border(1.5.dp, AccentLime.copy(alpha = 0.75f), RoundedCornerShape(24.dp))
                .clickable { openShop() },
        ) {
            // Luminous Electric Lime & Cobalt glow orbs
            Canvas(modifier = Modifier.matchParentSize()) {
                drawCircle(
                    color = AccentLime.copy(alpha = 0.22f),
                    radius = size.width * 0.42f,
                    center = Offset(size.width * 0.92f, size.height * 0.12f),
                )
                drawCircle(
                    color = Color.White.copy(alpha = 0.08f),
                    radius = size.width * 0.32f,
                    center = Offset(size.width * 0.08f, size.height * 0.85f),
                )
            }

            Column(
                modifier = Modifier.padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                // Promo Top Row: Live Badge + Hot Offer Tag
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Surface(
                        shape = RoundedCornerShape(20.dp),
                        color = AccentLime,
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            Icon(
                                Icons.Rounded.AutoAwesome,
                                contentDescription = null,
                                tint = TextPrimary,
                                modifier = Modifier.size(13.dp),
                            )
                            Text(
                                text = "MOBIMARKET SHOP",
                                color = TextPrimary,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.ExtraBold,
                                maxLines = 1,
                                softWrap = false,
                            )
                        }
                    }

                    Surface(
                        shape = RoundedCornerShape(20.dp),
                        color = Color.White.copy(alpha = 0.14f),
                        modifier = Modifier.border(1.dp, Color.White.copy(alpha = 0.22f), RoundedCornerShape(20.dp)),
                    ) {
                        Text(
                            text = "TRADE-IN • ГАРАНТІЯ",
                            color = Color.White,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                            maxLines = 1,
                            softWrap = false,
                        )
                    }
                }

                // Ad Headline & Subcopy
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(
                        text = "Оновлюйся вигідно або добирай захист до смартфона",
                        color = Color.White,
                        fontSize = 20.sp,
                        fontWeight = FontWeight.ExtraBold,
                        lineHeight = 25.sp,
                    )
                    Text(
                        text = "Перевірені флагмани, чохли, захисне скло та швидкі зарядки з доставкою по всій Україні",
                        color = Color.White.copy(alpha = 0.82f),
                        style = MaterialTheme.typography.bodySmall,
                    )
                }

                // 3 Glassmorphic Mini-Bento Category Cards inside the Ad Banner
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    PromoMiniBentoCard(
                        modifier = Modifier.weight(1f),
                        icon = Icons.Rounded.Smartphone,
                        title = "Смартфони",
                        subtitle = "Вигідний обмін",
                    )
                    PromoMiniBentoCard(
                        modifier = Modifier.weight(1f),
                        icon = Icons.Rounded.Shield,
                        title = "Захист 360°",
                        subtitle = "Скло та чохли",
                    )
                    PromoMiniBentoCard(
                        modifier = Modifier.weight(1f),
                        icon = Icons.Rounded.Bolt,
                        title = "Зарядки",
                        subtitle = "Fast Charge",
                    )
                }

                // Irresistible Electric Lime CTA Button
                Button(
                    onClick = { openShop() },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(50.dp),
                    shape = RoundedCornerShape(14.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = AccentLime,
                        contentColor = TextPrimary,
                    ),
                    contentPadding = PaddingValues(horizontal = 16.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Icon(
                                Icons.Rounded.Storefront,
                                contentDescription = null,
                                tint = TextPrimary,
                                modifier = Modifier.size(20.dp),
                            )
                            Text(
                                text = "Відкрити магазин MobiMarket",
                                color = TextPrimary,
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = 14.sp,
                                maxLines = 1,
                                softWrap = false,
                            )
                        }
                        Box(
                            modifier = Modifier
                                .size(28.dp)
                                .clip(CircleShape)
                                .background(TextPrimary),
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(
                                Icons.AutoMirrored.Rounded.ArrowForward,
                                contentDescription = null,
                                tint = AccentLime,
                                modifier = Modifier.size(16.dp),
                            )
                        }
                    }
                }
            }
        }

        // 5. Device Technical Passport (2-Column Bento Specs + Open Price + Interactive IMEI Pill)
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, BorderSubtle, RoundedCornerShape(18.dp)),
            shape = RoundedCornerShape(18.dp),
            color = BgSurface,
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = "Технічний паспорт пристрою",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        color = TextPrimary,
                    )
                    Icon(
                        Icons.Rounded.Memory,
                        contentDescription = null,
                        tint = TextSecondary,
                        modifier = Modifier.size(18.dp),
                    )
                }

                val config = listOfNotNull(
                    passport.device.ram?.takeIf { it.isNotBlank() },
                    passport.device.storage?.takeIf { it.isNotBlank() },
                ).joinToString(" / ").ifBlank { "Стандарт" }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    SpecMiniCell(
                        modifier = Modifier.weight(1f),
                        label = "Пам'ять",
                        value = config,
                    )
                    SpecMiniCell(
                        modifier = Modifier.weight(1f),
                        label = "Дата покупки",
                        value = formatShortDate(passport.warrantyStart),
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    SpecMiniCell(
                        modifier = Modifier.weight(1f),
                        label = "Гарантія",
                        value = "${passport.daysTotal} днів",
                    )
                    SpecMiniCell(
                        modifier = Modifier.weight(1f),
                        label = "Вартість покупки",
                        value = passport.purchasePrice?.let { "${it.toInt()} ₴" } ?: "—",
                    )
                }

                if (!passport.device.imei.isNullOrBlank()) {
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .border(
                                1.dp,
                                if (imeiCopied) StatusPass.copy(alpha = 0.5f) else BorderSubtle,
                                RoundedCornerShape(12.dp),
                            )
                            .clickable {
                                val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                                cm.setPrimaryClip(ClipData.newPlainText("IMEI", passport.device.imei))
                                imeiCopied = true
                                Toast.makeText(context, "IMEI скопійовано в буфер", Toast.LENGTH_SHORT).show()
                            },
                        shape = RoundedCornerShape(12.dp),
                        color = if (imeiCopied) StatusPassBg else BgPrimary,
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column {
                                Text(
                                    text = "IMEI / Ідентифікатор",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = TextSecondary,
                                )
                                Text(
                                    text = passport.device.imei,
                                    style = MaterialTheme.typography.bodyMedium,
                                    fontWeight = FontWeight.Bold,
                                    fontFamily = FontFamily.Monospace,
                                    color = TextPrimary,
                                )
                            }
                            Surface(
                                shape = RoundedCornerShape(8.dp),
                                color = if (imeiCopied) StatusPass else BgSurface,
                                modifier = Modifier.border(
                                    1.dp,
                                    if (imeiCopied) StatusPass else BorderSubtle,
                                    RoundedCornerShape(8.dp),
                                ),
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 9.dp, vertical = 5.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                                ) {
                                    Icon(
                                        imageVector = if (imeiCopied) Icons.Rounded.Check else Icons.Rounded.ContentCopy,
                                        contentDescription = "Копіювати IMEI",
                                        tint = if (imeiCopied) Color.White else AccentCobalt,
                                        modifier = Modifier.size(13.dp),
                                    )
                                    Text(
                                        text = if (imeiCopied) "Скопійовано" else "Копіювати",
                                        color = if (imeiCopied) Color.White else AccentCobalt,
                                        style = MaterialTheme.typography.labelSmall,
                                        fontWeight = FontWeight.Bold,
                                        maxLines = 1,
                                        softWrap = false,
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        // 6. Warranty Terms Card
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
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Icon(Icons.Rounded.Policy, contentDescription = null, tint = AccentCobalt, modifier = Modifier.size(17.dp))
                        Text(
                            text = "Умови гарантії MobiMarket",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                            color = TextPrimary,
                        )
                    }
                    Text(
                        text = passport.warrantyTerms,
                        style = MaterialTheme.typography.bodySmall,
                        color = TextSecondary,
                    )
                }
            }
        }

        // 7. Reset session option
        TextButton(
            onClick = { showResetDialog = true },
            modifier = Modifier
                .align(Alignment.CenterHorizontally)
                .heightIn(min = 48.dp),
        ) {
            Icon(Icons.Rounded.SwapHoriz, contentDescription = null, modifier = Modifier.size(18.dp), tint = TextSecondary)
            Spacer(Modifier.width(6.dp))
            Text("Активувати інший пристрій", color = TextSecondary, maxLines = 1, softWrap = false)
        }
    }
}

@Composable
private fun PromoMiniBentoCard(
    modifier: Modifier = Modifier,
    icon: ImageVector,
    title: String,
    subtitle: String,
) {
    Surface(
        modifier = modifier.border(
            1.dp,
            Color.White.copy(alpha = 0.16f),
            RoundedCornerShape(13.dp),
        ),
        shape = RoundedCornerShape(13.dp),
        color = Color.White.copy(alpha = 0.10f),
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 9.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = AccentLime,
                modifier = Modifier.size(18.dp),
            )
            Text(
                text = title,
                color = Color.White,
                fontSize = 12.sp,
                fontWeight = FontWeight.ExtraBold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Text(
                text = subtitle,
                color = Color.White.copy(alpha = 0.72f),
                fontSize = 10.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
private fun BentoFeatureTile(
    modifier: Modifier = Modifier,
    icon: ImageVector,
    iconBg: Color,
    iconTint: Color,
    badgeText: String,
    badgeColor: Color,
    title: String,
    subtitle: String,
    onClick: () -> Unit,
) {
    Surface(
        modifier = modifier
            .clip(RoundedCornerShape(18.dp))
            .border(1.dp, BorderSubtle, RoundedCornerShape(18.dp))
            .clickable(onClick = onClick),
        shape = RoundedCornerShape(18.dp),
        color = BgSurface,
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Box(
                    modifier = Modifier
                        .size(38.dp)
                        .clip(RoundedCornerShape(11.dp))
                        .background(iconBg),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(icon, contentDescription = null, tint = iconTint, modifier = Modifier.size(20.dp))
                }
                Surface(
                    shape = RoundedCornerShape(7.dp),
                    color = badgeColor.copy(alpha = 0.12f),
                ) {
                    Text(
                        text = badgeText,
                        color = badgeColor,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.ExtraBold,
                        maxLines = 1,
                        softWrap = false,
                        modifier = Modifier.padding(horizontal = 7.dp, vertical = 3.dp),
                    )
                }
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
private fun SpecMiniCell(
    modifier: Modifier = Modifier,
    label: String,
    value: String,
) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(12.dp),
        color = BgPrimary,
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(2.dp),
        ) {
            Text(label, style = MaterialTheme.typography.labelSmall, color = TextSecondary)
            Text(
                text = value,
                style = MaterialTheme.typography.bodyMedium,
                fontWeight = FontWeight.Bold,
                color = TextPrimary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

internal fun formatShortDate(iso: String): String {
    if (iso.length < 10) return iso
    val y = iso.substring(0, 4)
    val m = iso.substring(5, 7)
    val d = iso.substring(8, 10)
    return "$d.$m.$y"
}
