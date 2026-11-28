package com.vvcrm.diagnostics.ui.screens

import android.Manifest
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.provider.Settings
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.google.zxing.BinaryBitmap
import com.google.zxing.MultiFormatReader
import com.google.zxing.PlanarYUVLuminanceSource
import com.google.zxing.common.HybridBinarizer
import com.vvcrm.diagnostics.diagnostics.CertificateGenerator
import com.vvcrm.diagnostics.diagnostics.DiagnosticViewModel
import com.vvcrm.diagnostics.diagnostics.SyncState
import com.vvcrm.diagnostics.model.ConditionGrade
import com.vvcrm.diagnostics.model.TestStatus
import com.vvcrm.diagnostics.ui.theme.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.util.concurrent.Executors

@Composable
fun ReportAndSyncScreen(
    viewModel: DiagnosticViewModel,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    val tests by viewModel.tests.collectAsState()
    val systemInfo by viewModel.systemInfo.collectAsState()

    val createDevice by viewModel.createDevice.collectAsState()
    val costPrice by viewModel.costPrice.collectAsState()
    val salePrice by viewModel.salePrice.collectAsState()
    val conditionGrade by viewModel.conditionGrade.collectAsState()
    val color by viewModel.color.collectAsState()
    val ramLabel by viewModel.ramLabel.collectAsState()
    val storageLabel by viewModel.storageLabel.collectAsState()
    val batteryHealthPct by viewModel.batteryHealthPct.collectAsState()

    val imei by viewModel.imei.collectAsState()
    val notes by viewModel.notes.collectAsState()
    val serverUrl by viewModel.serverUrl.collectAsState()
    val apiKey by viewModel.apiKey.collectAsState()
    val syncState by viewModel.syncState.collectAsState()

    val scope = rememberCoroutineScope()
    var showQrScanner by remember { mutableStateOf(false) }
    var showSettings by remember { mutableStateOf(false) }

    val passed = tests.count { it.status == TestStatus.PASSED }
    val failed = tests.count { it.status == TestStatus.FAILED }
    val skipped = tests.count { it.status == TestStatus.SKIPPED || it.status == TestStatus.PENDING }

    if (showQrScanner) {
        QrScannerView(
            onScanned = { code ->
                viewModel.applyScannedQr(code)
                showQrScanner = false
                Toast.makeText(context, "Зчитано: $code", Toast.LENGTH_SHORT).show()
            },
            onClose = { showQrScanner = false }
        )
        return
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(BgPrimary)
            .padding(16.dp)
            .verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack) {
                Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Назад", tint = TextPrimary)
            }
            Column {
                Text(
                    text = "Приймання на продаж",
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.Bold,
                    color = TextPrimary
                )
                Text(
                    text = "${systemInfo.brand} ${systemInfo.model}",
                    style = MaterialTheme.typography.bodySmall,
                    color = TextSecondary
                )
            }
        }

        // Summary Card
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .background(BgSurface)
                .border(1.dp, BorderSubtle, RoundedCornerShape(12.dp))
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Text("Результат діагностики", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = TextPrimary)
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                SummaryBadge("Справні", passed.toString(), StatusPass, StatusPassBg, Modifier.weight(1f))
                SummaryBadge("Дефекти", failed.toString(), StatusFail, StatusFailBg, Modifier.weight(1f))
                SummaryBadge("Інші", skipped.toString(), StatusWarn, StatusWarnBg, Modifier.weight(1f))
            }
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(
                    onClick = {
                        val intent = Intent(Intent.ACTION_SEND).apply {
                            type = "text/plain"
                            putExtra(Intent.EXTRA_TEXT, viewModel.buildPlainTextSummary())
                        }
                        context.startActivity(Intent.createChooser(intent, "Поділитися звітом"))
                    },
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Rounded.Share, contentDescription = null)
                    Spacer(Modifier.width(6.dp))
                    Text("Поділитися")
                }
                OutlinedButton(
                    onClick = {
                        val cb = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                        cb.setPrimaryClip(ClipData.newPlainText("VV Diagnostics JSON", viewModel.buildReportJson()))
                        Toast.makeText(context, "JSON скопійовано", Toast.LENGTH_SHORT).show()
                    },
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Rounded.ContentCopy, contentDescription = null)
                    Spacer(Modifier.width(6.dp))
                    Text("JSON")
                }
            }
            FilledTonalButton(
                onClick = {
                    scope.launch {
                        val res = withContext(Dispatchers.IO) {
                            CertificateGenerator.saveCertificateToGallery(
                                context = context,
                                systemInfo = systemInfo,
                                tests = tests,
                                ramLabel = ramLabel,
                                storageLabel = storageLabel,
                                batteryHealthPct = batteryHealthPct,
                                imei = imei,
                                salePrice = salePrice
                            )
                        }
                        res.onSuccess { name ->
                            Toast.makeText(context, "Сертифікат збережено в Галерею ($name)", Toast.LENGTH_LONG).show()
                        }.onFailure { err ->
                            Toast.makeText(context, "Помилка збереження: ${err.message}", Toast.LENGTH_LONG).show()
                        }
                    }
                },
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Icon(Icons.Rounded.Image, contentDescription = null)
                Spacer(Modifier.width(8.dp))
                Text("Зберегти сертифікат у Галерею (PNG)", maxLines = 1, softWrap = false)
            }
        }

        // Device Intake Card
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
                Column(modifier = Modifier.weight(1f)) {
                    Text("Створити товар у VV CRM", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = TextPrimary)
                    Text("Автоматично додати в базу devices", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                }
                Switch(
                    checked = createDevice,
                    onCheckedChange = viewModel::updateCreateDevice
                )
            }

            if (createDevice) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = costPrice,
                        onValueChange = viewModel::updateCostPrice,
                        label = { Text("Закупівля (₴)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = salePrice,
                        onValueChange = viewModel::updateSalePrice,
                        label = { Text("Продаж (₴) *") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                }

                Text("Зовнішній стан", style = MaterialTheme.typography.labelMedium, color = TextSecondary)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    ConditionGrade.entries.forEach { grade ->
                        FilterChip(
                            selected = conditionGrade == grade,
                            onClick = { viewModel.updateConditionGrade(grade) },
                            label = { Text(grade.labelUk) }
                        )
                    }
                }

                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = ramLabel,
                        onValueChange = viewModel::updateRamLabel,
                        label = { Text("RAM") },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = storageLabel,
                        onValueChange = viewModel::updateStorageLabel,
                        label = { Text("Пам'ять") },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                }

                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = color,
                        onValueChange = viewModel::updateColor,
                        label = { Text("Колір") },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = batteryHealthPct,
                        onValueChange = viewModel::updateBatteryHealthPct,
                        label = { Text("АКБ %") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                OutlinedTextField(
                    value = imei,
                    onValueChange = viewModel::updateImei,
                    label = { Text("IMEI / Серійний номер") },
                    singleLine = true,
                    modifier = Modifier.weight(1f)
                )
                FilledTonalIconButton(onClick = { showQrScanner = true }) {
                    Icon(Icons.Rounded.QrCodeScanner, contentDescription = "Сканувати IMEI/QR")
                }
                FilledTonalIconButton(
                    onClick = {
                        val infoIntent = Intent(Settings.ACTION_DEVICE_INFO_SETTINGS)
                        runCatching { context.startActivity(infoIntent) }
                            .onFailure {
                                Toast.makeText(context, "Відкрийте Налаштування → Про телефон", Toast.LENGTH_SHORT).show()
                            }
                    }
                ) {
                    Icon(Icons.Rounded.PermDeviceInformation, contentDescription = "Про телефон (скопіювати IMEI)")
                }
            }

            OutlinedTextField(
                value = notes,
                onValueChange = viewModel::updateNotes,
                label = { Text("Коментар / комплектація") },
                minLines = 2,
                modifier = Modifier.fillMaxWidth()
            )

            TextButton(onClick = { showSettings = !showSettings }) {
                Icon(Icons.Rounded.Settings, contentDescription = null, tint = AccentTealInk)
                Spacer(Modifier.width(6.dp))
                Text(if (showSettings) "Сховати налаштування сервера" else "Налаштування сервера VV CRM", color = AccentTealInk)
            }

            if (showSettings) {
                OutlinedTextField(
                    value = serverUrl,
                    onValueChange = viewModel::updateServerUrl,
                    label = { Text("URL сервера (https://...)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = apiKey,
                    onValueChange = viewModel::updateApiKey,
                    label = { Text("DIAGNOSTICS_API_KEY") },
                    singleLine = true,
                    visualTransformation = PasswordVisualTransformation(),
                    modifier = Modifier.fillMaxWidth()
                )
            }

            Button(
                onClick = { viewModel.submitToCrm() },
                enabled = syncState !is SyncState.Loading,
                colors = ButtonDefaults.buttonColors(containerColor = AccentTeal, contentColor = Color.White),
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.fillMaxWidth().height(52.dp)
            ) {
                if (syncState is SyncState.Loading) {
                    CircularProgressIndicator(modifier = Modifier.size(20.dp), color = Color.White, strokeWidth = 2.dp)
                    Spacer(Modifier.width(8.dp))
                } else {
                    Icon(Icons.Rounded.CloudUpload, contentDescription = null)
                    Spacer(Modifier.width(8.dp))
                }
                Text(
                    if (createDevice) "Прийняти на склад + зберегти звіт" else "Відправити звіт у VV CRM",
                    fontWeight = FontWeight.SemiBold
                )
            }

            when (val state = syncState) {
                is SyncState.Success -> Text(state.message, color = StatusPass, fontWeight = FontWeight.SemiBold)
                is SyncState.Error -> Text(state.message, color = StatusFail, fontWeight = FontWeight.SemiBold)
                else -> Unit
            }
        }
    }
}

@Composable
private fun SummaryBadge(
    label: String,
    value: String,
    color: Color,
    bgColor: Color,
    modifier: Modifier
) {
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(10.dp))
            .background(bgColor)
            .padding(vertical = 10.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text(value, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = color)
        Text(label, style = MaterialTheme.typography.labelSmall, color = TextSecondary)
    }
}

@Composable
private fun QrScannerView(onScanned: (String) -> Unit, onClose: () -> Unit) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    var hasPermission by remember {
        mutableStateOf(ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED)
    }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {
        hasPermission = it
    }
    var alreadyHandled by remember { mutableStateOf(false) }
    val executor = remember { Executors.newSingleThreadExecutor() }

    DisposableEffect(Unit) {
        onDispose { executor.shutdown() }
    }

    Column(modifier = Modifier.fillMaxSize().background(BgPrimary).padding(16.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onClose) {
                Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Закрити", tint = TextPrimary)
            }
            Text("Сканування IMEI / QR-коду", style = MaterialTheme.typography.titleMedium, color = TextPrimary, fontWeight = FontWeight.Bold)
        }
        Spacer(Modifier.height(12.dp))
        if (!hasPermission) {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Button(onClick = { launcher.launch(Manifest.permission.CAMERA) }, shape = RoundedCornerShape(10.dp)) {
                    Text("Надати дозвіл на камеру")
                }
            }
        } else {
            AndroidView(
                factory = { ctx ->
                    val previewView = PreviewView(ctx)
                    val reader = MultiFormatReader()
                    val providerFuture = ProcessCameraProvider.getInstance(ctx)
                    providerFuture.addListener({
                        val provider = providerFuture.get()
                        val preview = Preview.Builder().build().also {
                            it.surfaceProvider = previewView.surfaceProvider
                        }
                        val analysis = ImageAnalysis.Builder()
                            .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                            .build()
                            .also { imageAnalysis ->
                                imageAnalysis.setAnalyzer(executor) { imageProxy ->
                                    if (!alreadyHandled) {
                                        val buffer = imageProxy.planes[0].buffer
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
                                        val bitmap = BinaryBitmap(HybridBinarizer(source))
                                        runCatching {
                                            val result = reader.decode(bitmap)
                                            if (result.text.isNotBlank()) {
                                                alreadyHandled = true
                                                ContextCompat.getMainExecutor(ctx).execute {
                                                    onScanned(result.text)
                                                }
                                            }
                                        }
                                    }
                                    imageProxy.close()
                                }
                            }
                        runCatching {
                            provider.unbindAll()
                            provider.bindToLifecycle(lifecycleOwner, CameraSelector.DEFAULT_BACK_CAMERA, preview, analysis)
                        }
                    }, ContextCompat.getMainExecutor(ctx))
                    previewView
                },
                modifier = Modifier.fillMaxSize().clip(RoundedCornerShape(16.dp))
            )
        }
    }
}
