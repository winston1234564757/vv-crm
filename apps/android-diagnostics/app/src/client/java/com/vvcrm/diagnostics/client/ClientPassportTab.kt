package com.vvcrm.diagnostics.client

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.horizontalScroll
import androidx.core.content.ContextCompat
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
import androidx.compose.foundation.text.KeyboardOptions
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vvcrm.diagnostics.ui.theme.*
import kotlinx.coroutines.delay
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
fun ClientPassportTab(
    state: ClientUiState.Active,
    onRefresh: () -> Unit,
    onDismissBanner: () -> Unit = {},
    onGoToCertificate: () -> Unit,
    onGoToSelfCheck: () -> Unit,
    onGoToService: () -> Unit,
    onAttachRepair: (String, String?, (AttachRepairResult) -> Unit) -> Unit,
    onReset: () -> Unit,
) {
    val context = LocalContext.current
    val passport = state.passport
    var showResetDialog by remember { mutableStateOf(false) }
    var showAttachRepairDialog by remember { mutableStateOf(false) }
    var scanningRepair by remember { mutableStateOf(false) }
    val cameraPermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) scanningRepair = true
        else Toast.makeText(context, "Дозвольте камеру або вставте приватне посилання.", Toast.LENGTH_SHORT).show()
    }
    val repairHistory = passport.repairHistory.ifEmpty { listOfNotNull(passport.repairSummary) }
    var knownRepairIds by remember(passport.passportId) {
        mutableStateOf(repairHistory.map { it.repairId }.toSet())
    }
    var selectedRepairId by remember(passport.passportId) {
        mutableStateOf(passport.repairSummary?.repairId ?: repairHistory.firstOrNull()?.repairId)
    }
    LaunchedEffect(repairHistory) {
        val currentIds = repairHistory.map { it.repairId }
        val newlyAdded = currentIds.firstOrNull { it !in knownRepairIds }
        knownRepairIds = currentIds.toSet()
        when {
            newlyAdded != null -> selectedRepairId = newlyAdded
            selectedRepairId == null || selectedRepairId !in knownRepairIds -> {
                selectedRepairId = passport.repairSummary?.repairId ?: repairHistory.firstOrNull()?.repairId
            }
        }
    }
    val selectedRepair = repairHistory.firstOrNull { it.repairId == selectedRepairId } ?: repairHistory.firstOrNull()
    var imeiCopied by remember { mutableStateOf(false) }
    val isRepairPassport = passport.passportType == "repair"
    val hasActiveWarrantyPeriod = !isRepairPassport || (passport.repairSummary?.warrantyMonths ?: 1) > 0

    fun openShop(targetUrl: String) {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(targetUrl))
        runCatching { context.startActivity(intent) }
            .onFailure { Toast.makeText(context, "Не вдалося відкрити магазин", Toast.LENGTH_SHORT).show() }
    }

    LaunchedEffect(imeiCopied) {
        if (imeiCopied) {
            delay(2000)
            imeiCopied = false
        }
    }

    fun attachRepair(token: String, phoneLast4: String?, onDone: (AttachRepairResult) -> Unit) {
        onAttachRepair(token, phoneLast4) { result ->
            if (result is AttachRepairResult.Attached) {
                showAttachRepairDialog = false
                Toast.makeText(context, "Ремонт додано до паспорта", Toast.LENGTH_SHORT).show()
            }
            onDone(result)
        }
    }

    if (scanningRepair) {
        ClientQrScannerView(
            onScanned = { code ->
                scanningRepair = false
                attachRepair(code, null) { result ->
                    if (result is AttachRepairResult.Error) {
                        Toast.makeText(context, result.message, Toast.LENGTH_LONG).show()
                    }
                }
            },
            onClose = { scanningRepair = false },
        )
        return
    }

    if (showAttachRepairDialog) {
        AttachRepairDialog(
            onDismiss = { showAttachRepairDialog = false },
            onScan = {
                if (ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    scanningRepair = true
                } else {
                    cameraPermission.launch(Manifest.permission.CAMERA)
                }
            },
            onAttach = ::attachRepair,
        )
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

        // Banner message (e.g. deep link feedback or repair attached)
        if (!state.bannerMessage.isNullOrBlank()) {
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, AccentCobalt.copy(alpha = 0.25f), RoundedCornerShape(14.dp)),
                shape = RoundedCornerShape(14.dp),
                color = AccentCobaltSubtle,
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(Icons.Rounded.Info, contentDescription = null, tint = AccentCobalt, modifier = Modifier.size(18.dp))
                    Text(
                        text = state.bannerMessage,
                        style = MaterialTheme.typography.bodySmall,
                        color = TextPrimary,
                        modifier = Modifier.weight(1f),
                    )
                    IconButton(onClick = onDismissBanner, modifier = Modifier.size(28.dp)) {
                        Icon(Icons.Rounded.Close, contentDescription = "Закрити", tint = TextSecondary, modifier = Modifier.size(16.dp))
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
        val deviceTitle = listOf(passport.device.brand, passport.device.model)
            .filter { it.isNotBlank() }
            .joinToString(" ")
            .ifBlank { "Смартфон MobiMarket" }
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
                        isRepairPassport && !hasActiveWarrantyPeriod -> "РЕМОНТ ВИКОНАНО"
                        isExpired -> "ТЕРМІН ЗАВЕРШЕНО"
                        isRepairPassport -> "СЕРВІСНА ГАРАНТІЯ"
                        else -> "ГАРАНТІЯ АКТИВНА"
                    }
                    val badgeBg = when {
                        isRevoked -> StatusFail
                        isRepairPassport && !hasActiveWarrantyPeriod -> AccentLime
                        isExpired -> StatusWarn
                        else -> AccentLime
                    }
                    val badgeText = if (isRevoked || (isExpired && !(isRepairPassport && !hasActiveWarrantyPeriod))) Color.White else TextPrimary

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

                    val headerCode = if (isRepairPassport && !passport.repairSummary?.trackingToken.isNullOrBlank()) {
                        "РЕМОНТ #${passport.repairSummary?.trackingToken}"
                    } else {
                        "CARE #${passport.passportId.take(6).uppercase()}"
                    }
                    Text(
                        text = headerCode,
                        color = InverseMuted,
                        fontFamily = FontFamily.Monospace,
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.SemiBold,
                    )
                }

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

                    if (!isRevoked && !isExpired && hasActiveWarrantyPeriod) {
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
                } else if (isRepairPassport && !hasActiveWarrantyPeriod) {
                    Text(
                        text = "Виконано ${formatShortDate(passport.warrantyStart)} • Сервісний звіт про відновлення пристрою.",
                        color = InverseMuted,
                        style = MaterialTheme.typography.bodySmall,
                    )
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

        // 2.5 Repair Device Blueprint & Replaced Module Illustration (or Attach Repair CTA)
        if (repairHistory.isNotEmpty()) {
            Text("Історія ремонтів", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = TextPrimary)
            if (repairHistory.size > 1) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    repairHistory.forEach { repair ->
                        FilterChip(
                            selected = selectedRepairId == repair.repairId,
                            onClick = { selectedRepairId = repair.repairId },
                            label = {
                                val receipt = repair.trackingToken?.let { "Квитанція #$it" } ?: "Ремонт"
                                Text(if (repair.status == "cancelled") "$receipt · Скасовано" else receipt)
                            },
                        )
                    }
                }
            }
            if (selectedRepair != null) {
                if (selectedRepair.status in setOf("ready", "handed_over", "completed")) {
                    if (selectedRepair.replacedModules.isNotEmpty()) {
                        PhoneModuleIllustrationCard(repairSummary = selectedRepair, deviceTitle = deviceTitle)
                    } else {
                        Surface(
                            modifier = Modifier
                                .fillMaxWidth()
                                .border(1.dp, BorderSubtle, RoundedCornerShape(16.dp)),
                            shape = RoundedCornerShape(16.dp),
                            color = BgSurface,
                        ) {
                            Column(
                                modifier = Modifier.padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                Text(
                                    text = selectedRepair.diagnosisResult ?: "Ремонт виконано",
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = TextPrimary,
                                )
                                if (selectedRepair.warrantyMonths > 0) {
                                    Text(
                                        text = "Гарантія на ремонт · ${selectedRepair.warrantyMonths} міс.",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = AccentCobalt,
                                        fontWeight = FontWeight.SemiBold,
                                    )
                                }
                            }
                        }
                    }
                } else {
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, BorderSubtle, RoundedCornerShape(14.dp)),
                        shape = RoundedCornerShape(14.dp),
                        color = BgSurface,
                    ) {
                        Text(
                            text = if (selectedRepair.status == "cancelled") "Ремонт скасовано" else "Ремонт у роботі",
                            color = TextSecondary,
                            style = MaterialTheme.typography.bodyMedium,
                            modifier = Modifier.padding(14.dp),
                        )
                    }
                }
            }
        } else {
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(18.dp))
                    .border(1.dp, AccentCobalt.copy(alpha = 0.25f), RoundedCornerShape(18.dp))
                    .clickable { showAttachRepairDialog = true },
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
                            .background(AccentCobaltSubtle),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Build,
                            contentDescription = null,
                            tint = AccentCobalt,
                            modifier = Modifier.size(21.dp),
                        )
                    }
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(
                            text = "Телефон був у ремонті?",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                            color = TextPrimary,
                        )
                        Text(
                            text = "Додайте квитанцію, щоб бачити замінений модуль та бонуси",
                            style = MaterialTheme.typography.bodySmall,
                            color = TextSecondary,
                        )
                    }
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = AccentCobalt,
                    ) {
                        Text(
                            text = "Додати",
                            color = Color.White,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
                            maxLines = 1,
                            softWrap = false,
                        )
                    }
                }
            }
        }

        // 3. Bento Interactive Hub (2 Tiles + 1 Full-Width Service Banner)
        val cert = passport.diagnosticCertificate
        val certBadge = if (cert != null) "${cert.passedCount} справних" else "Деталі"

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
                badgeColor = AccentCobalt,
                title = "Сертифікат",
                subtitle = if (isRepairPassport || cert?.repairId != null) "Звіт про ремонт" else "Результати тестів",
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
                            text = if (openReq != null) "Активна заявка в сервісі" else "Сервіс та підтримка",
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
                        label = if (isRepairPassport) "Дата ремонту" else "Дата покупки",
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
                        value = if (isRepairPassport && !hasActiveWarrantyPeriod) "Сервісний звіт" else formatDaysUk(passport.daysTotal),
                    )
                    SpecMiniCell(
                        modifier = Modifier.weight(1f),
                        label = if (isRepairPassport) "Вартість ремонту" else "Вартість покупки",
                        value = passport.purchasePrice?.let { formatUah(it) } ?: "—",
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

        CareShopSection(
            marketing = passport.marketing,
            afterRepair = isRepairPassport || passport.repairSummary != null,
            onOpenShop = ::openShop,
        )

        // 7. Secondary actions (Attach/Update Repair + Reset session)
        OutlinedButton(
            onClick = { showAttachRepairDialog = true },
            modifier = Modifier
                .fillMaxWidth()
                .height(48.dp),
            shape = RoundedCornerShape(14.dp),
        ) {
            Icon(Icons.Rounded.Build, contentDescription = null, modifier = Modifier.size(18.dp), tint = AccentCobalt)
            Spacer(Modifier.width(8.dp))
            Text(
                text = if (repairHistory.isNotEmpty()) "Додати інший ремонт" else "Додати ремонт до паспорта",
                color = AccentCobalt,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
                softWrap = false,
            )
        }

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
private fun AttachRepairDialog(
    onDismiss: () -> Unit,
    onScan: () -> Unit,
    onAttach: (String, String?, (AttachRepairResult) -> Unit) -> Unit,
) {
    var repairNumber by remember { mutableStateOf("") }
    var phoneLast4 by remember { mutableStateOf("") }
    var isLoading by remember { mutableStateOf(false) }
    var errorMessage by remember { mutableStateOf<String?>(null) }

    AlertDialog(
        onDismissRequest = { if (!isLoading) onDismiss() },
        containerColor = BgSurface,
        title = { Text("Додати ремонт до паспорта") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("Відскануйте QR із квитанції або введіть номер ремонту й останні 4 цифри телефону.")
                OutlinedButton(
                    onClick = onScan,
                    enabled = !isLoading,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Icon(Icons.Rounded.QrCodeScanner, contentDescription = null)
                    Spacer(Modifier.width(8.dp))
                    Text("Сканувати QR квитанції")
                }
                OutlinedTextField(
                    value = repairNumber,
                    onValueChange = {
                        repairNumber = it
                        errorMessage = null
                    },
                    label = { Text("Номер ремонту (напр. 0146)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    enabled = !isLoading,
                )
                OutlinedTextField(
                    value = phoneLast4,
                    onValueChange = {
                        phoneLast4 = it.filter(Char::isDigit).take(4)
                        errorMessage = null
                    },
                    label = { Text("Останні 4 цифри телефону") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    enabled = !isLoading,
                )
                errorMessage?.let { Text(it, color = StatusFail, style = MaterialTheme.typography.bodySmall) }
            }
        },
        confirmButton = {
            val cleaned = repairNumber.trim().removePrefix("#").removePrefix("№").trim()
            val isToken = Regex("^r[A-Za-z0-9_-]{9,127}$").matches(cleaned) || cleaned.contains("/")
            Button(
                onClick = {
                    isLoading = true
                    errorMessage = null
                    onAttach(cleaned, phoneLast4.ifBlank { null }) { result ->
                        isLoading = false
                        errorMessage = (result as? AttachRepairResult.Error)?.message
                    }
                },
                enabled = !isLoading && cleaned.isNotBlank() && (isToken || phoneLast4.length == 4),
            ) {
                Text(if (isLoading) "Додаємо…" else "Додати")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, enabled = !isLoading) { Text("Скасувати") }
        },
    )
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

internal fun formatDaysUk(n: Int): String {
    val abs = kotlin.math.abs(n)
    val mod100 = abs % 100
    val mod10 = abs % 10
    val word = when {
        mod100 in 11..14 -> "днів"
        mod10 == 1 -> "день"
        mod10 in 2..4 -> "дні"
        else -> "днів"
    }
    return "$n $word"
}

internal fun formatUah(amount: Double): String {
    val rounded = kotlin.math.round(amount).toLong()
    val formatted = rounded.toString().reversed().chunked(3).joinToString(" ").reversed()
    return "$formatted ₴"
}
