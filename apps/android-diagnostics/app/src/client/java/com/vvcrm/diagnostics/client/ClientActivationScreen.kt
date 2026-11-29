package com.vvcrm.diagnostics.client

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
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
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.google.zxing.BinaryBitmap
import com.google.zxing.MultiFormatReader
import com.google.zxing.PlanarYUVLuminanceSource
import com.google.zxing.common.HybridBinarizer
import com.vvcrm.diagnostics.ui.theme.*
import java.util.concurrent.Executors

@Composable
fun ClientActivationScreen(
    state: ClientUiState.NeedsActivation,
    onActivateQr: (String) -> Unit,
    onPickDevice: (String) -> Unit,
    onScanImei: (String) -> Unit,
    onRefreshStatus: () -> Unit,
    onRetryAutoDetect: () -> Unit,
) {
    val context = LocalContext.current
    var manualCode by remember { mutableStateOf("") }
    var scanTarget by remember { mutableStateOf("qr") }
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
                Text("Щоб відсканувати QR або штрих-код, увімкніть дозвіл на камеру в налаштуваннях.")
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
                if (scanTarget == "imei") {
                    onScanImei(code.filter { it.isDigit() })
                } else {
                    manualCode = code
                    onActivateQr(code)
                }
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
                        )
                    }
                }
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(
                        text = "Паспорт вашого пристрою",
                        color = InverseInk,
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.ExtraBold,
                    )
                    Text(
                        text = "${Build.MANUFACTURER} ${Build.MODEL}",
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

        // Case 1: Bound to an in_stock device — waiting for sale in CRM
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
                        text = "Щойно менеджер проведе продаж цього пристрою в VV CRM, гарантійний талон відкриється автоматично.",
                        style = MaterialTheme.typography.bodySmall,
                        color = TextSecondary,
                    )
                    Button(
                        onClick = onRefreshStatus,
                        modifier = Modifier.fillMaxWidth().height(48.dp),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = AccentCobalt),
                    ) {
                        Icon(Icons.Rounded.Refresh, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Перевірити статус зараз", fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        } else if (state.candidateDevices.isNotEmpty()) {
            // Case 2: Multiple in_stock devices of this model — pick or scan IMEI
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
                        text = "Знайдено ${state.candidateDevices.size} пристрої цієї моделі на складі",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        color = TextPrimary,
                    )
                    Text(
                        text = "Оберіть IMEI цього телефону або відскануйте штрих-код з коробки:",
                        style = MaterialTheme.typography.bodySmall,
                        color = TextSecondary,
                    )
                    OutlinedButton(
                        onClick = {
                            scanTarget = "imei"
                            val granted = ContextCompat.checkSelfPermission(
                                context,
                                Manifest.permission.CAMERA
                            ) == PackageManager.PERMISSION_GRANTED
                            if (granted) showScanner = true else cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
                        },
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(10.dp),
                    ) {
                        Icon(Icons.Rounded.QrCodeScanner, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Відсканувати IMEI з коробки")
                    }

                    state.candidateDevices.forEach { dev ->
                        val title = listOfNotNull(dev.brand, dev.model).joinToString(" ")
                        val specs = listOfNotNull(dev.ram, dev.storage, dev.color).joinToString(" / ")
                        Surface(
                            modifier = Modifier
                                .fillMaxWidth()
                                .border(1.dp, BorderSubtle, RoundedCornerShape(12.dp))
                                .clickable { onPickDevice(dev.id) },
                            shape = RoundedCornerShape(12.dp),
                            color = BgPrimary,
                        ) {
                            Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                ) {
                                    Text(title, fontWeight = FontWeight.Bold, color = TextPrimary)
                                    Text("${dev.price.toInt()} ₴", fontWeight = FontWeight.Bold, color = AccentCobalt)
                                }
                                if (specs.isNotBlank()) {
                                    Text(specs, style = MaterialTheme.typography.bodySmall, color = TextSecondary)
                                }
                                if (!dev.imei.isNullOrBlank()) {
                                    Text("IMEI: ${dev.imei}", fontFamily = FontFamily.Monospace, style = MaterialTheme.typography.labelSmall, color = TextFaint)
                                }
                            }
                        }
                    }
                }
            }
        } else {
            OutlinedButton(
                onClick = onRetryAutoDetect,
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp),
                enabled = !state.isSubmitting,
            ) {
                if (state.isSubmitting) {
                    CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
                    Spacer(Modifier.width(8.dp))
                } else {
                    Icon(Icons.Rounded.Search, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                }
                Text("Знайти цей телефон на складі")
            }
        }

        // Buyer QR Activation (always available)
        Button(
            onClick = {
                scanTarget = "qr"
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
                .height(54.dp),
            shape = RoundedCornerShape(14.dp),
            colors = ButtonDefaults.buttonColors(
                containerColor = if (state.boundStockDevice != null) BgSecondary else AccentCobalt,
                contentColor = if (state.boundStockDevice != null) TextPrimary else Color.White,
            ),
            enabled = !state.isSubmitting,
        ) {
            Icon(Icons.Rounded.QrCodeScanner, contentDescription = null)
            Spacer(Modifier.width(10.dp))
            Text("Сканувати QR-код з чека", fontWeight = FontWeight.SemiBold, maxLines = 1, softWrap = false)
        }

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
                    text = "Або введіть код із чека вручну",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold,
                    color = TextPrimary,
                )
                OutlinedTextField(
                    value = manualCode,
                    onValueChange = { manualCode = it },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true,
                    placeholder = { Text("mmcare:...") },
                    shape = RoundedCornerShape(12.dp),
                )
                Button(
                    onClick = { onActivateQr(manualCode) },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp),
                    enabled = !state.isSubmitting && manualCode.trim().length >= 8,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = BgSecondary,
                        contentColor = TextPrimary,
                    ),
                ) {
                    Text("Активувати паспорт", fontWeight = FontWeight.SemiBold)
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
            Text("Немає чека? Написати в підтримку", textAlign = TextAlign.Center)
        }
    }
}

@Composable
private fun ClientQrScannerView(
    onScanned: (String) -> Unit,
    onClose: () -> Unit,
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    var handled by remember { mutableStateOf(false) }

    Box(modifier = Modifier.fillMaxSize().background(Color.Black)) {
        AndroidView(
            modifier = Modifier.fillMaxSize(),
            factory = { ctx ->
                val previewView = PreviewView(ctx)
                val cameraProviderFuture = ProcessCameraProvider.getInstance(ctx)
                val executor = Executors.newSingleThreadExecutor()
                val reader = MultiFormatReader()

                cameraProviderFuture.addListener({
                    val cameraProvider = cameraProviderFuture.get()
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
                                    val buffer = plane.buffer
                                    val bytes = ByteArray(buffer.remaining())
                                    buffer.get(bytes)
                                    val source = PlanarYUVLuminanceSource(
                                        bytes,
                                        imageProxy.width,
                                        imageProxy.height,
                                        0, 0,
                                        imageProxy.width,
                                        imageProxy.height,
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
