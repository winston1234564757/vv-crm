package com.vvcrm.diagnostics.client

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.google.zxing.BarcodeFormat
import com.google.zxing.BinaryBitmap
import com.google.zxing.DecodeHintType
import com.google.zxing.MultiFormatReader
import com.google.zxing.PlanarYUVLuminanceSource
import com.google.zxing.common.HybridBinarizer
import com.vvcrm.diagnostics.diagnostics.SystemInfoCollector
import com.vvcrm.diagnostics.ui.theme.*
import java.util.concurrent.Executors

private fun repairStatusUk(status: String): String {
    return when (status) {
        "received" -> "Прийнято"
        "diagnostics" -> "Діагностика"
        "awaiting_parts" -> "Очікуємо деталь"
        "in_progress" -> "В роботі"
        "ready" -> "Готово до видачі"
        "handed_over", "completed" -> "Видано"
        else -> status
    }
}

@Composable
fun ClientActivationScreen(
    state: ClientUiState.NeedsActivation,
    onScannedCode: (String) -> Unit,
    onLookupRepair: (String, String) -> Unit,
    onLookupImei: (String) -> Unit,
    onRefreshStatus: () -> Unit,
    onClearPending: () -> Unit,
) {
    val context = LocalContext.current
    var manualTab by remember { mutableStateOf("repair") } // "repair" | "imei"
    var repairNumber by remember { mutableStateOf("") }
    var phoneLast4 by remember { mutableStateOf("") }
    var manualImei by remember { mutableStateOf("") }
    var showScanner by remember { mutableStateOf(false) }
    var showCameraSettingsDialog by remember { mutableStateOf(false) }

    val cameraPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            showScanner = true
        } else {
            showCameraSettingsDialog = true
        }
    }

    if (showCameraSettingsDialog) {
        AlertDialog(
            onDismissRequest = { showCameraSettingsDialog = false },
            title = { Text("Потрібен доступ до камери") },
            text = {
                Text("Щоб відсканувати QR із чека або квитанції, увімкніть дозвіл на камеру в налаштуваннях.")
            },
            confirmButton = {
                TextButton(onClick = {
                    showCameraSettingsDialog = false
                    val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                        data = Uri.fromParts("package", context.packageName, null)
                    }
                    context.startActivity(intent)
                }) {
                    Text("Налаштування")
                }
            },
            dismissButton = {
                TextButton(onClick = { showCameraSettingsDialog = false }) {
                    Text("Закрити")
                }
            }
        )
    }

    if (showScanner) {
        ClientQrScannerView(
            onScanned = { code ->
                showScanner = false
                onScannedCode(code)
            },
            onClose = { showScanner = false },
        )
        return
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(BgPrimary)
            .safeDrawingPadding()
            .padding(20.dp)
            .verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        // Branded Hero Card
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(22.dp))
                .background(Brush.linearGradient(listOf(InverseSurface, Color(0xFF1338BE))))
                .border(1.dp, InverseBorder, RoundedCornerShape(22.dp))
                .padding(20.dp),
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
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
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = AccentLime.copy(alpha = 0.2f),
                    ) {
                        Text(
                            text = "MOBIMARKET CARE",
                            color = AccentLime,
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.ExtraBold,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                            maxLines = 1,
                            softWrap = false,
                        )
                    }
                }
                val displayDeviceTitle = remember(context) {
                    val rawBrand = Build.BRAND.ifBlank { Build.MANUFACTURER }
                    val resolvedRaw = SystemInfoCollector.resolveMarketingModel(
                        context = context,
                        brand = rawBrand,
                        rawModel = Build.MODEL,
                        rawDevice = Build.DEVICE,
                    )
                    val brandName = SystemInfoCollector.normalizeBrandName(rawBrand, resolvedRaw)
                    val modelName = resolvedRaw.removePrefix("$brandName ").trim().ifBlank { resolvedRaw }
                    "$brandName $modelName"
                }
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(
                        text = "Паспорт вашого пристрою",
                        color = InverseInk,
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.ExtraBold,
                    )
                    Text(
                        text = displayDeviceTitle,
                        color = InverseMuted,
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
            }
        }

        if (!state.errorMessage.isNullOrBlank()) {
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp),
                color = StatusFailBg,
            ) {
                Row(
                    modifier = Modifier.padding(12.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(Icons.Rounded.ErrorOutline, contentDescription = null, tint = StatusFail)
                    Text(state.errorMessage, color = StatusFail, style = MaterialTheme.typography.bodySmall)
                }
            }
        }

        // Pending state: Stock device waiting for sale OR Repair in progress
        if (state.boundStockDevice != null) {
            val dev = state.boundStockDevice
            val title = listOfNotNull(dev.brand, dev.model).joinToString(" ").ifBlank { "Пристрій MobiMarket" }
            val specs = listOfNotNull(dev.ram, dev.storage, dev.color).joinToString(" • ")

            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, AccentCobalt.copy(alpha = 0.35f), RoundedCornerShape(16.dp)),
                shape = RoundedCornerShape(16.dp),
                color = BgSurface,
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Surface(shape = RoundedCornerShape(8.dp), color = AccentCobaltSubtle) {
                        Text(
                            text = "НА СКЛАДІ • ОЧІКУЄ ПРОДАЖУ",
                            color = AccentCobalt,
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                        )
                    }
                    Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = TextPrimary)
                    if (specs.isNotBlank()) {
                        Text(specs, style = MaterialTheme.typography.bodySmall, color = TextSecondary)
                    }
                    if (!dev.imei.isNullOrBlank()) {
                        Text(
                            text = "IMEI: ${dev.imei}",
                            fontFamily = FontFamily.Monospace,
                            style = MaterialTheme.typography.bodySmall,
                            color = TextSecondary,
                        )
                    }
                    Text(
                        text = "Щойно менеджер проведе продаж цього пристрою в CRM, гарантійний талон відкриється автоматично.",
                        style = MaterialTheme.typography.bodySmall,
                        color = TextSecondary,
                    )
                    Button(
                        onClick = onRefreshStatus,
                        enabled = !state.isCheckingStatus,
                        modifier = Modifier.fillMaxWidth().height(48.dp),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = AccentCobalt),
                    ) {
                        if (state.isCheckingStatus) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(18.dp),
                                strokeWidth = 2.dp,
                                color = Color.White,
                            )
                            Spacer(Modifier.width(8.dp))
                            Text("Перевіряємо...", fontWeight = FontWeight.SemiBold, maxLines = 1, softWrap = false)
                        } else {
                            Icon(Icons.Rounded.Refresh, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("Перевірити статус зараз", fontWeight = FontWeight.SemiBold, maxLines = 1, softWrap = false)
                        }
                    }
                    TextButton(
                        onClick = onClearPending,
                        modifier = Modifier.align(Alignment.CenterHorizontally),
                    ) {
                        Text("Відсканувати інший код", color = TextSecondary)
                    }
                }
            }
        } else if (state.boundRepair != null) {
            val rep = state.boundRepair
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, AccentCobalt.copy(alpha = 0.35f), RoundedCornerShape(16.dp)),
                shape = RoundedCornerShape(16.dp),
                color = BgSurface,
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Surface(shape = RoundedCornerShape(8.dp), color = AccentCobaltSubtle) {
                            Text(
                                text = "СЕРВІС • ${repairStatusUk(rep.status).uppercase()}",
                                color = AccentCobalt,
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                maxLines = 1,
                                softWrap = false,
                            )
                        }
                        if (!rep.trackingToken.isNullOrBlank()) {
                            Text(
                                text = "#${rep.trackingToken}",
                                fontFamily = FontFamily.Monospace,
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.Bold,
                                color = TextSecondary,
                            )
                        }
                    }
                    Text(rep.deviceName, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = TextPrimary)
                    if (rep.issue.isNotBlank()) {
                        Text(rep.issue, style = MaterialTheme.typography.bodySmall, color = TextSecondary)
                    }
                    Text(
                        text = "Щойно майстер переведе ремонт у статус «Готово» або «Видано», сервісний паспорт відкриється автоматично.",
                        style = MaterialTheme.typography.bodySmall,
                        color = TextSecondary,
                    )
                    Button(
                        onClick = onRefreshStatus,
                        enabled = !state.isCheckingStatus,
                        modifier = Modifier.fillMaxWidth().height(48.dp),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = AccentCobalt),
                    ) {
                        if (state.isCheckingStatus) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(18.dp),
                                strokeWidth = 2.dp,
                                color = Color.White,
                            )
                            Spacer(Modifier.width(8.dp))
                            Text("Перевіряємо...", fontWeight = FontWeight.SemiBold, maxLines = 1, softWrap = false)
                        } else {
                            Icon(Icons.Rounded.Refresh, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("Перевірити готовність зараз", fontWeight = FontWeight.SemiBold, maxLines = 1, softWrap = false)
                        }
                    }
                    TextButton(
                        onClick = onClearPending,
                        modifier = Modifier.align(Alignment.CenterHorizontally),
                    ) {
                        Text("Ввести інший номер ремонту", color = TextSecondary)
                    }
                }
            }
        } else {
            // Primary Action: One universal QR / Barcode scanner
            Button(
                onClick = {
                    val granted = ContextCompat.checkSelfPermission(
                        context,
                        Manifest.permission.CAMERA
                    ) == PackageManager.PERMISSION_GRANTED
                    if (granted) {
                        showScanner = true
                    } else {
                        cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
                    }
                },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(58.dp),
                shape = RoundedCornerShape(16.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = AccentCobalt,
                    contentColor = Color.White,
                ),
                enabled = !state.isSubmitting,
            ) {
                if (state.isSubmitting) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(20.dp),
                        strokeWidth = 2.dp,
                        color = Color.White,
                    )
                    Spacer(Modifier.width(10.dp))
                    Text("Перевіряємо...", fontWeight = FontWeight.Bold, fontSize = 16.sp)
                } else {
                    Icon(Icons.Rounded.QrCodeScanner, contentDescription = null, modifier = Modifier.size(22.dp))
                    Spacer(Modifier.width(10.dp))
                    Text(
                        text = "Сканувати QR",
                        fontWeight = FontWeight.Bold,
                        fontSize = 16.sp,
                        maxLines = 1,
                        softWrap = false,
                    )
                }
            }

            Text(
                text = "QR із чека покупки, квитанції ремонту або штрих-код IMEI з коробки",
                style = MaterialTheme.typography.bodySmall,
                color = TextSecondary,
                textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth(),
            )

            // Secondary Action: Repair number (+ last 4 phone digits) OR Stock IMEI (no phone)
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
                    Text(
                        text = "Або відкрийте без QR",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        color = TextPrimary,
                    )

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        ManualModeChip(
                            modifier = Modifier.weight(1f),
                            selected = manualTab == "repair",
                            icon = Icons.Rounded.Build,
                            label = "Номер ремонту",
                            onClick = { manualTab = "repair" },
                        )
                        ManualModeChip(
                            modifier = Modifier.weight(1f),
                            selected = manualTab == "imei",
                            icon = Icons.Rounded.Smartphone,
                            label = "IMEI (до покупки)",
                            onClick = { manualTab = "imei" },
                        )
                    }

                    if (manualTab == "repair") {
                        val cleanedRepairInput = repairNumber.trim().removePrefix("#").removePrefix("№").trim()
                        val isPrivateRepairToken =
                            Regex("^r[A-Za-z0-9_-]{9,127}$").matches(cleanedRepairInput) || cleanedRepairInput.contains("/")

                        OutlinedTextField(
                            value = repairNumber,
                            onValueChange = { repairNumber = it },
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true,
                            label = { Text("Номер ремонту або посилання") },
                            placeholder = { Text("Наприклад, 0146") },
                            shape = RoundedCornerShape(12.dp),
                            enabled = !state.isSubmitting,
                        )
                        if (!isPrivateRepairToken) {
                            OutlinedTextField(
                                value = phoneLast4,
                                onValueChange = { phoneLast4 = it.filter(Char::isDigit).take(4) },
                                modifier = Modifier.fillMaxWidth(),
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                label = { Text("Останні 4 цифри телефону") },
                                placeholder = { Text("Наприклад, 4567") },
                                shape = RoundedCornerShape(12.dp),
                                enabled = !state.isSubmitting,
                            )
                        }
                        Button(
                            onClick = { onLookupRepair(repairNumber, phoneLast4) },
                            modifier = Modifier.fillMaxWidth().height(48.dp),
                            shape = RoundedCornerShape(12.dp),
                            enabled = !state.isSubmitting && cleanedRepairInput.isNotBlank() && (isPrivateRepairToken || phoneLast4.length == 4),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = BgSecondary,
                                contentColor = TextPrimary,
                            ),
                        ) {
                            Text("Відкрити ремонт", fontWeight = FontWeight.SemiBold, maxLines = 1, softWrap = false)
                        }
                    } else {
                        OutlinedTextField(
                            value = manualImei,
                            onValueChange = { manualImei = it.filter(Char::isDigit).take(15) },
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            label = { Text("IMEI з коробки (15 цифр)") },
                            shape = RoundedCornerShape(12.dp),
                            enabled = !state.isSubmitting,
                        )
                        Button(
                            onClick = { onLookupImei(manualImei) },
                            modifier = Modifier.fillMaxWidth().height(48.dp),
                            shape = RoundedCornerShape(12.dp),
                            enabled = !state.isSubmitting && manualImei.length == 15,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = BgSecondary,
                                contentColor = TextPrimary,
                            ),
                        ) {
                            Text("Звірити IMEI", fontWeight = FontWeight.SemiBold, maxLines = 1, softWrap = false)
                        }
                    }
                }
            }
        }

        TextButton(
            onClick = {
                val intent = Intent(Intent.ACTION_VIEW, Uri.parse("https://t.me/mobimarket_ua"))
                runCatching { context.startActivity(intent) }
            },
            modifier = Modifier.align(Alignment.CenterHorizontally),
        ) {
            Icon(Icons.Rounded.SupportAgent, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(6.dp))
            Text("Потрібна допомога? Написати в підтримку", textAlign = TextAlign.Center)
        }
    }
}

@Composable
private fun ManualModeChip(
    modifier: Modifier = Modifier,
    selected: Boolean,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    label: String,
    onClick: () -> Unit,
) {
    Surface(
        modifier = modifier
            .clip(RoundedCornerShape(12.dp))
            .border(
                width = 1.dp,
                color = if (selected) AccentCobalt else BorderSubtle,
                shape = RoundedCornerShape(12.dp),
            )
            .clickable(onClick = onClick),
        shape = RoundedCornerShape(12.dp),
        color = if (selected) AccentCobaltSubtle else BgPrimary,
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center,
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = if (selected) AccentCobalt else TextSecondary,
                modifier = Modifier.size(16.dp),
            )
            Spacer(Modifier.width(6.dp))
            Text(
                text = label,
                color = if (selected) AccentCobalt else TextPrimary,
                style = MaterialTheme.typography.labelMedium,
                fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                maxLines = 1,
                softWrap = false,
            )
        }
    }
}

@Composable
internal fun ClientQrScannerView(
    onScanned: (String) -> Unit,
    onClose: () -> Unit,
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    var handled by remember { mutableStateOf(false) }
    val executor = remember { Executors.newSingleThreadExecutor() }
    var boundCameraProvider by remember { mutableStateOf<ProcessCameraProvider?>(null) }

    BackHandler(onBack = onClose)

    DisposableEffect(Unit) {
        onDispose {
            runCatching { boundCameraProvider?.unbindAll() }
            runCatching { executor.shutdownNow() }
        }
    }

    Box(modifier = Modifier.fillMaxSize().background(Color.Black)) {
        AndroidView(
            modifier = Modifier.fillMaxSize(),
            factory = { ctx ->
                val previewView = PreviewView(ctx)
                val cameraProviderFuture = ProcessCameraProvider.getInstance(ctx)
                val reader = MultiFormatReader().apply {
                    setHints(
                        mapOf(
                            DecodeHintType.TRY_HARDER to true,
                            DecodeHintType.POSSIBLE_FORMATS to listOf(
                                BarcodeFormat.QR_CODE,
                                BarcodeFormat.CODE_128,
                                BarcodeFormat.EAN_13,
                                BarcodeFormat.DATA_MATRIX,
                            ),
                        )
                    )
                }

                cameraProviderFuture.addListener({
                    val cameraProvider = runCatching { cameraProviderFuture.get() }.getOrNull() ?: return@addListener
                    boundCameraProvider = cameraProvider
                    val preview = Preview.Builder().build().also {
                        it.surfaceProvider = previewView.surfaceProvider
                    }
                    val analysis = ImageAnalysis.Builder()
                        .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                        .build()
                        .also { imageAnalysis ->
                            imageAnalysis.setAnalyzer(executor) { imageProxy ->
                                if (handled) {
                                    imageProxy.close()
                                    return@setAnalyzer
                                }
                                try {
                                    val plane = imageProxy.planes[0]
                                    val width = imageProxy.width
                                    val height = imageProxy.height
                                    val rowStride = plane.rowStride
                                    val buffer = plane.buffer
                                    val bytes = if (rowStride == width) {
                                        ByteArray(buffer.remaining()).also { buffer.get(it) }
                                    } else {
                                        val row = ByteArray(rowStride)
                                        ByteArray(width * height).also { out ->
                                            for (y in 0 until height) {
                                                val toRead = minOf(rowStride, buffer.remaining())
                                                buffer.get(row, 0, toRead)
                                                System.arraycopy(row, 0, out, y * width, width)
                                            }
                                        }
                                    }
                                    val source = PlanarYUVLuminanceSource(
                                        bytes,
                                        width,
                                        height,
                                        0, 0,
                                        width,
                                        height,
                                        false
                                    )
                                    val result = reader.decodeWithState(BinaryBitmap(HybridBinarizer(source)))
                                    if (!result.text.isNullOrBlank()) {
                                        handled = true
                                        ContextCompat.getMainExecutor(ctx).execute {
                                            onScanned(result.text)
                                        }
                                    }
                                } catch (_: Exception) {
                                } finally {
                                    reader.reset()
                                    imageProxy.close()
                                }
                            }
                        }

                    runCatching {
                        cameraProvider.unbindAll()
                        cameraProvider.bindToLifecycle(
                            lifecycleOwner,
                            CameraSelector.DEFAULT_BACK_CAMERA,
                            preview,
                            analysis
                        )
                    }
                }, ContextCompat.getMainExecutor(ctx))

                previewView
            }
        )

        Box(
            modifier = Modifier
                .size(240.dp)
                .align(Alignment.Center)
                .border(2.dp, AccentLime, RoundedCornerShape(16.dp))
        )

        Surface(
            modifier = Modifier
                .align(Alignment.TopCenter)
                .statusBarsPadding()
                .padding(top = 16.dp),
            shape = RoundedCornerShape(24.dp),
            color = Color.Black.copy(alpha = 0.65f),
        ) {
            Row(
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text("Наведіть камеру на QR або штрих-код", color = Color.White, style = MaterialTheme.typography.bodySmall)
                IconButton(onClick = onClose, modifier = Modifier.size(28.dp)) {
                    Icon(Icons.Rounded.Close, contentDescription = "Закрити", tint = Color.White)
                }
            }
        }
    }
}
