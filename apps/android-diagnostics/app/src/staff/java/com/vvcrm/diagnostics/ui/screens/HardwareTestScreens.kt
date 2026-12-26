package com.vvcrm.diagnostics.ui.screens

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.location.LocationManager
import android.media.*
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.wifi.WifiManager
import android.os.BatteryManager
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.Settings
import android.telephony.TelephonyManager
import kotlin.math.roundToInt
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.camera.camera2.interop.Camera2CameraInfo
import androidx.camera.core.CameraSelector
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.fragment.app.FragmentActivity
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.VolumeUp
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.vvcrm.diagnostics.model.TestStatus
import com.vvcrm.diagnostics.ui.theme.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlin.math.abs
import kotlin.math.sin

@Composable
fun TestScaffold(
    title: String,
    subtitle: String,
    onBack: () -> Unit,
    onResult: (TestStatus, String?) -> Unit,
    content: @Composable ColumnScope.() -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(BgPrimary)
            .padding(16.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack) {
                Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Назад", tint = TextPrimary)
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = TextPrimary)
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = TextSecondary)
            }
        }
        Spacer(modifier = Modifier.height(12.dp))
        Column(modifier = Modifier.weight(1f), content = content)
        Spacer(modifier = Modifier.height(12.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            OutlinedButton(
                onClick = { onResult(TestStatus.SKIPPED, "Пропущено майстром") },
                shape = RoundedCornerShape(10.dp),
                contentPadding = PaddingValues(horizontal = 6.dp, vertical = 12.dp),
                modifier = Modifier.weight(1f)
            ) {
                Text("Пропуск", color = StatusWarn, fontWeight = FontWeight.SemiBold, maxLines = 1, softWrap = false)
            }
            Button(
                onClick = { onResult(TestStatus.FAILED, "Виявлено дефект") },
                colors = ButtonDefaults.buttonColors(containerColor = StatusFail, contentColor = Color.White),
                shape = RoundedCornerShape(10.dp),
                contentPadding = PaddingValues(horizontal = 6.dp, vertical = 12.dp),
                modifier = Modifier.weight(1f)
            ) {
                Text("Дефект", fontWeight = FontWeight.SemiBold, maxLines = 1, softWrap = false)
            }
            Button(
                onClick = { onResult(TestStatus.PASSED, "Тест пройдено") },
                colors = ButtonDefaults.buttonColors(containerColor = StatusPass, contentColor = Color.White),
                shape = RoundedCornerShape(10.dp),
                contentPadding = PaddingValues(horizontal = 6.dp, vertical = 12.dp),
                modifier = Modifier.weight(1f)
            ) {
                Text("Справний", fontWeight = FontWeight.SemiBold, maxLines = 1, softWrap = false)
            }
        }
    }
}

@Composable
fun DisplayPixelTestScreen(onBack: () -> Unit, onResult: (TestStatus, String?) -> Unit) {
    val colors = listOf(Color.Red, Color.Green, Color.Blue, Color.White, Color.Black, Color(0xFF808080))
    var index by remember { mutableIntStateOf(0) }
    var showMenu by remember { mutableStateOf(false) }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(colors[index])
            .pointerInput(Unit) {
                detectTapGestures(
                    onTap = {
                        if (!showMenu) {
                            index = (index + 1) % colors.size
                        }
                    },
                    onDoubleTap = {
                        showMenu = !showMenu
                    }
                )
            }
    ) {
        if (showMenu) {
            Surface(
                color = BgSurface,
                shape = RoundedCornerShape(topStart = 16.dp, topEnd = 16.dp),
                shadowElevation = 8.dp,
                modifier = Modifier.align(Alignment.BottomCenter).fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Екран та биті пікселі", fontWeight = FontWeight.Bold, color = TextPrimary)
                        TextButton(onClick = { showMenu = false }) { Text("Сховати") }
                    }
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = { onResult(TestStatus.SKIPPED, "Пропущено майстром") },
                            shape = RoundedCornerShape(10.dp),
                            contentPadding = PaddingValues(horizontal = 6.dp, vertical = 12.dp),
                            modifier = Modifier.weight(1f)
                        ) { Text("Пропуск", color = StatusWarn, maxLines = 1, softWrap = false) }
                        Button(
                            onClick = { onResult(TestStatus.FAILED, "Виявлено дефект екрана") },
                            colors = ButtonDefaults.buttonColors(containerColor = StatusFail, contentColor = Color.White),
                            shape = RoundedCornerShape(10.dp),
                            contentPadding = PaddingValues(horizontal = 6.dp, vertical = 12.dp),
                            modifier = Modifier.weight(1f)
                        ) { Text("Дефект", maxLines = 1, softWrap = false) }
                        Button(
                            onClick = { onResult(TestStatus.PASSED, "Битих пікселів не виявлено") },
                            colors = ButtonDefaults.buttonColors(containerColor = StatusPass, contentColor = Color.White),
                            shape = RoundedCornerShape(10.dp),
                            contentPadding = PaddingValues(horizontal = 6.dp, vertical = 12.dp),
                            modifier = Modifier.weight(1f)
                        ) { Text("Справний", maxLines = 1, softWrap = false) }
                    }
                }
            }
        }
    }
}

@Composable
fun TouchGridTestScreen(onBack: () -> Unit, onResult: (TestStatus, String?) -> Unit) {
    val cols = 10
    val rows = 18
    val total = cols * rows
    val touched = remember { BooleanArray(total) }
    var touchedCount by remember { mutableIntStateOf(0) }
    var drawVersion by remember { mutableIntStateOf(0) }
    var showMenu by remember { mutableStateOf(false) }

    fun markAt(x: Float, y: Float, width: Int, height: Int) {
        if (width <= 0 || height <= 0) return
        val c = ((x / width) * cols).toInt().coerceIn(0, cols - 1)
        val r = ((y / height) * rows).toInt().coerceIn(0, rows - 1)
        val idx = r * cols + c
        if (!touched[idx]) {
            touched[idx] = true
            touchedCount++
            drawVersion++
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.White)
    ) {
        Canvas(
            modifier = Modifier
                .fillMaxSize()
                .pointerInput(Unit) {
                    detectTapGestures(
                        onTap = { offset ->
                            markAt(offset.x, offset.y, size.width, size.height)
                        },
                        onDoubleTap = {
                            showMenu = !showMenu
                        }
                    )
                }
                .pointerInput(Unit) {
                    detectDragGestures { change, _ ->
                        change.consume()
                        markAt(change.position.x, change.position.y, size.width, size.height)
                    }
                }
        ) {
            val v = drawVersion
            if (v >= 0) {
                val cellW = size.width / cols
                val cellH = size.height / rows
                val cellSize = Size(cellW + 1f, cellH + 1f)
                for (r in 0 until rows) {
                    for (c in 0 until cols) {
                        if (touched[r * cols + c]) {
                            drawRect(
                                color = StatusPass.copy(alpha = 0.72f),
                                topLeft = Offset(c * cellW, r * cellH),
                                size = cellSize
                            )
                        }
                    }
                }
            }
        }

        if (showMenu) {
            val pct = ((touchedCount * 100f) / total).toInt()
            Surface(
                color = BgSurface,
                shape = RoundedCornerShape(topStart = 16.dp, topEnd = 16.dp),
                shadowElevation = 8.dp,
                modifier = Modifier.align(Alignment.BottomCenter).fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Тачскрін • Покриття: $pct% ($touchedCount/$total)", fontWeight = FontWeight.Bold, color = TextPrimary)
                        TextButton(onClick = { showMenu = false }) { Text("Сховати") }
                    }
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = { onResult(TestStatus.SKIPPED, "Пропущено ($pct%)") },
                            shape = RoundedCornerShape(10.dp),
                            contentPadding = PaddingValues(horizontal = 6.dp, vertical = 12.dp),
                            modifier = Modifier.weight(1f)
                        ) { Text("Пропуск", color = StatusWarn, maxLines = 1, softWrap = false) }
                        Button(
                            onClick = { onResult(TestStatus.FAILED, "Мертві зони ($pct%)") },
                            colors = ButtonDefaults.buttonColors(containerColor = StatusFail, contentColor = Color.White),
                            shape = RoundedCornerShape(10.dp),
                            contentPadding = PaddingValues(horizontal = 6.dp, vertical = 12.dp),
                            modifier = Modifier.weight(1f)
                        ) { Text("Дефект", maxLines = 1, softWrap = false) }
                        Button(
                            onClick = { onResult(TestStatus.PASSED, "Покриття: $pct%") },
                            colors = ButtonDefaults.buttonColors(containerColor = StatusPass, contentColor = Color.White),
                            shape = RoundedCornerShape(10.dp),
                            contentPadding = PaddingValues(horizontal = 6.dp, vertical = 12.dp),
                            modifier = Modifier.weight(1f)
                        ) { Text("Справний", maxLines = 1, softWrap = false) }
                    }
                }
            }
        }
    }
}

@Composable
fun AudioSpeakerTestScreen(onBack: () -> Unit, onResult: (TestStatus, String?) -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var isPlaying by remember { mutableStateOf(false) }
    var useEarpiece by remember { mutableStateOf(false) }

    fun playTone(earpiece: Boolean) {
        if (isPlaying) return
        isPlaying = true
        scope.launch {
            withContext(Dispatchers.IO) {
                val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
                runCatching {
                    audioManager.mode = if (earpiece) AudioManager.MODE_IN_COMMUNICATION else AudioManager.MODE_NORMAL
                    @Suppress("DEPRECATION")
                    audioManager.isSpeakerphoneOn = !earpiece

                    val sampleRate = 44100
                    val numSamples = sampleRate * 2
                    val buffer = ShortArray(numSamples)
                    val freq = if (earpiece) 520.0 else 440.0
                    for (i in 0 until numSamples) {
                        buffer[i] = (sin(2.0 * Math.PI * i / (sampleRate / freq)) * Short.MAX_VALUE * 0.6).toInt().toShort()
                    }
                    val usage = if (earpiece) AudioAttributes.USAGE_VOICE_COMMUNICATION else AudioAttributes.USAGE_MEDIA
                    val track = AudioTrack.Builder()
                        .setAudioAttributes(
                            AudioAttributes.Builder()
                                .setUsage(usage)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                                .build()
                        )
                        .setAudioFormat(
                            AudioFormat.Builder()
                                .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                                .setSampleRate(sampleRate)
                                .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                                .build()
                        )
                        .setBufferSizeInBytes(buffer.size * 2)
                        .setTransferMode(AudioTrack.MODE_STATIC)
                        .build()
                    track.write(buffer, 0, buffer.size)
                    track.play()
                    delay(2100)
                    track.stop()
                    track.release()
                }
                runCatching { audioManager.mode = AudioManager.MODE_NORMAL }
            }
            isPlaying = false
        }
    }

    TestScaffold(
        title = "Динаміки",
        subtitle = "Перевірте основний (гучномовець) та розмовний динамік",
        onBack = onBack,
        onResult = onResult
    ) {
        Column(
            modifier = Modifier.fillMaxSize(),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Button(
                onClick = { useEarpiece = false; playTone(false) },
                enabled = !isPlaying,
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.fillMaxWidth(0.85f).height(48.dp)
            ) {
                Icon(Icons.AutoMirrored.Rounded.VolumeUp, contentDescription = null)
                Spacer(Modifier.width(8.dp))
                Text(if (isPlaying && !useEarpiece) "Відтворення..." else "Тест основного динаміка (440 Гц)")
            }
            Spacer(Modifier.height(14.dp))
            OutlinedButton(
                onClick = { useEarpiece = true; playTone(true) },
                enabled = !isPlaying,
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.fillMaxWidth(0.85f).height(48.dp)
            ) {
                Icon(Icons.Rounded.PhoneInTalk, contentDescription = null)
                Spacer(Modifier.width(8.dp))
                Text(if (isPlaying && useEarpiece) "Відтворення..." else "Тест розмовного динаміка (520 Гц)")
            }
        }
    }
}

@SuppressLint("MissingPermission")
@Composable
fun MicrophoneTestScreen(onBack: () -> Unit, onResult: (TestStatus, String?) -> Unit) {
    val context = LocalContext.current
    var hasPermission by remember {
        mutableStateOf(ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED)
    }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {
        hasPermission = it
    }
    var amplitude by remember { mutableFloatStateOf(0f) }
    var peak by remember { mutableFloatStateOf(0f) }
    var micStatus by remember { mutableStateOf("Ініціалізація мікрофона...") }

    LaunchedEffect(hasPermission) {
        if (!hasPermission) return@LaunchedEffect
        withContext(Dispatchers.IO) {
            var recorder: AudioRecord? = null
            var chosenRate = 44100
            var chosenBufSize = 4096

            for (rate in listOf(44100, 16000, 8000)) {
                val minBuf = AudioRecord.getMinBufferSize(rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
                if (minBuf > 0) {
                    val bufSize = minBuf.coerceAtLeast(4096)
                    val candidate = runCatching {
                        AudioRecord(MediaRecorder.AudioSource.MIC, rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, bufSize)
                    }.getOrNull()
                    if (candidate != null && candidate.state == AudioRecord.STATE_INITIALIZED) {
                        recorder = candidate
                        chosenRate = rate
                        chosenBufSize = bufSize
                        break
                    } else {
                        runCatching { candidate?.release() }
                    }
                }
            }

            if (recorder == null) {
                micStatus = "Не вдалося відкрити мікрофон (зайнятий або недоступний)"
                return@withContext
            }

            micStatus = "Мікрофон активний ($chosenRate Гц) — говоріть"
            val buf = ShortArray(chosenBufSize / 2)
            runCatching { recorder.startRecording() }.onFailure {
                micStatus = "Помилка старту запису: ${it.message}"
                runCatching { recorder.release() }
                return@withContext
            }

            try {
                while (isActive) {
                    val read = recorder.read(buf, 0, buf.size)
                    if (read > 0) {
                        var maxSample = 0
                        for (i in 0 until read) {
                            val v = abs(buf[i].toInt())
                            if (v > maxSample) maxSample = v
                        }
                        val norm = (maxSample / 20000f).coerceIn(0f, 1f)
                        amplitude = norm
                        if (norm > peak) peak = norm
                    }
                    delay(40)
                }
            } finally {
                runCatching { recorder.stop(); recorder.release() }
            }
        }
    }

    TestScaffold(
        title = "Мікрофон",
        subtitle = "Скажіть щось у мікрофон — шкала має реагувати",
        onBack = onBack,
        onResult = { status, details ->
            onResult(status, details ?: "Піковий рівень: ${(peak * 100).toInt()}%")
        }
    ) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            if (!hasPermission) {
                Button(onClick = { launcher.launch(Manifest.permission.RECORD_AUDIO) }, shape = RoundedCornerShape(10.dp)) {
                    Text("Надати дозвіл на мікрофон")
                }
            } else {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(BgSurface)
                        .border(1.dp, BorderSubtle, RoundedCornerShape(12.dp))
                        .padding(24.dp)
                ) {
                    Text(micStatus, style = MaterialTheme.typography.bodySmall, color = TextSecondary)
                    Spacer(Modifier.height(14.dp))
                    Text("Рівень сигналу: ${(amplitude * 100).toInt()}%", color = TextPrimary, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(12.dp))
                    LinearProgressIndicator(
                        progress = { amplitude },
                        modifier = Modifier.fillMaxWidth().height(18.dp).clip(RoundedCornerShape(9.dp)),
                        color = if (amplitude > 0.12f) StatusPass else AccentTeal,
                        trackColor = BgSecondary
                    )
                    Spacer(Modifier.height(10.dp))
                    Text("Пік: ${(peak * 100).toInt()}%", color = AccentTealInk, fontWeight = FontWeight.SemiBold)
                }
            }
        }
    }
}

@androidx.annotation.OptIn(androidx.camera.camera2.interop.ExperimentalCamera2Interop::class)
@Composable
fun CameraTestScreen(isFront: Boolean, onBack: () -> Unit, onResult: (TestStatus, String?) -> Unit) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    var hasPermission by remember {
        mutableStateOf(ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED)
    }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {
        hasPermission = it
    }
    var torchOn by remember { mutableStateOf(false) }
    var boundCamera by remember { mutableStateOf<androidx.camera.core.Camera?>(null) }
    var cameraProvider by remember { mutableStateOf<ProcessCameraProvider?>(null) }
    var previewViewRef by remember { mutableStateOf<PreviewView?>(null) }

    // Enumerate rear camera modules (wide, main, tele) when !isFront
    val rearModules = remember(isFront) {
        if (isFront) emptyList()
        else runCatching {
            val cm = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
            cm.cameraIdList.mapNotNull { id ->
                val chars = cm.getCameraCharacteristics(id)
                val facing = chars.get(CameraCharacteristics.LENS_FACING)
                if (facing == CameraCharacteristics.LENS_FACING_BACK) {
                    val focal = chars.get(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS)?.firstOrNull()
                    val label = when {
                        focal == null -> "Модуль #$id"
                        focal < 3.0f -> "Ширик #$id (${"%.1f".format(focal)}мм)"
                        focal > 6.5f -> "Телевік #$id (${"%.1f".format(focal)}мм)"
                        else -> "Осн. #$id (${"%.1f".format(focal)}мм)"
                    }
                    id to label
                } else null
            }
        }.getOrDefault(emptyList())
    }
    var selectedCameraId by remember { mutableStateOf(rearModules.firstOrNull()?.first) }

    var cameraError by remember { mutableStateOf<String?>(null) }

    DisposableEffect(Unit) {
        onDispose {
            runCatching { cameraProvider?.unbindAll() }
        }
    }

    LaunchedEffect(selectedCameraId, cameraProvider, previewViewRef, hasPermission) {
        val provider = cameraProvider ?: return@LaunchedEffect
        val pv = previewViewRef ?: return@LaunchedEffect
        if (!hasPermission) return@LaunchedEffect
        cameraError = null

        val preview = Preview.Builder().build().also {
            it.surfaceProvider = pv.surfaceProvider
        }

        val selector = if (!isFront && selectedCameraId != null) {
            CameraSelector.Builder()
                .addCameraFilter { cameraInfos ->
                    val matched = cameraInfos.filter {
                        runCatching { Camera2CameraInfo.from(it).cameraId == selectedCameraId }.getOrDefault(false)
                    }
                    matched.ifEmpty { cameraInfos }
                }
                .build()
        } else if (isFront) {
            CameraSelector.DEFAULT_FRONT_CAMERA
        } else {
            CameraSelector.DEFAULT_BACK_CAMERA
        }

        runCatching {
            provider.unbindAll()
            boundCamera = provider.bindToLifecycle(lifecycleOwner, selector, preview)
            torchOn = false
        }.onFailure { err ->
            // Fallback to default camera selector if specific ID isn't supported by CameraX
            val fallbackSelector = if (isFront) CameraSelector.DEFAULT_FRONT_CAMERA else CameraSelector.DEFAULT_BACK_CAMERA
            runCatching {
                provider.unbindAll()
                boundCamera = provider.bindToLifecycle(lifecycleOwner, fallbackSelector, preview)
                torchOn = false
            }.onFailure {
                cameraError = "Помилка камери: ${err.localizedMessage}"
            }
        }
    }

    TestScaffold(
        title = if (isFront) "Фронтальна камера" else "Усі модулі основної камери (${rearModules.size})",
        subtitle = if (isFront) "Перевірте фокус та картинку" else "Перемикайте об'єктиви та перевірте спалах",
        onBack = onBack,
        onResult = { status, details ->
            val extra = if (!isFront && rearModules.isNotEmpty()) "Модулів: ${rearModules.size}" else null
            onResult(status, details ?: extra)
        }
    ) {
        if (!hasPermission) {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Button(onClick = { launcher.launch(Manifest.permission.CAMERA) }, shape = RoundedCornerShape(10.dp)) {
                    Text("Надати дозвіл на камеру")
                }
            }
        } else {
            Column(modifier = Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (!isFront && rearModules.size > 1) {
                    Row(
                        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        rearModules.forEach { (id, label) ->
                            FilterChip(
                                selected = selectedCameraId == id,
                                onClick = { selectedCameraId = id },
                                label = { Text(label, maxLines = 1, softWrap = false) }
                            )
                        }
                    }
                }
                Box(modifier = Modifier.weight(1f).fillMaxWidth().clip(RoundedCornerShape(16.dp))) {
                    AndroidView(
                        factory = { ctx ->
                            val previewView = PreviewView(ctx).apply {
                                implementationMode = PreviewView.ImplementationMode.COMPATIBLE
                                scaleType = PreviewView.ScaleType.FILL_CENTER
                            }
                            previewViewRef = previewView
                            val cameraProviderFuture = ProcessCameraProvider.getInstance(ctx)
                            cameraProviderFuture.addListener({
                                cameraProvider = cameraProviderFuture.get()
                            }, ContextCompat.getMainExecutor(ctx))
                            previewView
                        },
                        modifier = Modifier.fillMaxSize()
                    )
                    cameraError?.let { msg ->
                        Text(
                            text = msg,
                            color = Color.White,
                            modifier = Modifier
                                .align(Alignment.Center)
                                .background(Color.Black.copy(alpha = 0.7f), RoundedCornerShape(8.dp))
                                .padding(12.dp)
                        )
                    }
                    if (!isFront) {
                        Button(
                            onClick = {
                                torchOn = !torchOn
                                boundCamera?.cameraControl?.enableTorch(torchOn)
                            },
                            modifier = Modifier.align(Alignment.BottomCenter).padding(16.dp),
                            shape = RoundedCornerShape(10.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = if (torchOn) StatusWarn else InverseSurface,
                                contentColor = Color.White
                            )
                        ) {
                            Icon(Icons.Rounded.FlashlightOn, contentDescription = null)
                            Spacer(Modifier.width(6.dp))
                            Text(if (torchOn) "Вимкнути спалах" else "Увімкнути спалах")
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun ChargingTestScreen(onBack: () -> Unit, onResult: (TestStatus, String?) -> Unit) {
    val context = LocalContext.current
    var isPlugged by remember { mutableStateOf(false) }
    var plugged by remember { mutableStateOf("Очікування...") }
    var status by remember { mutableStateOf("—") }
    var socPct by remember { mutableIntStateOf(0) }
    var currentMa by remember { mutableStateOf<Int?>(null) }
    var currentSource by remember { mutableStateOf("") }
    var voltageMv by remember { mutableIntStateOf(0) }
    var busVoltageV by remember { mutableStateOf<Double?>(null) }
    var negotiatedWatts by remember { mutableStateOf<Double?>(null) }
    var protocolLabel by remember { mutableStateOf<String?>(null) }
    var watts by remember { mutableStateOf<Double?>(null) }
    var maxChargingWatts by remember { mutableDoubleStateOf(0.0) }
    var maxChargingAmpsBatt by remember { mutableDoubleStateOf(0.0) }
    var maxChargingAmpsBus by remember { mutableDoubleStateOf(0.0) }
    var lastPluggedSource by remember { mutableStateOf("") }
    var wasCharging by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        while (isActive) {
            withContext(Dispatchers.IO) {
                val intent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
                val p = intent?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0
                val st = intent?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
                val lvl = intent?.getIntExtra(BatteryManager.EXTRA_LEVEL, 0) ?: 0
                val scale = intent?.getIntExtra(BatteryManager.EXTRA_SCALE, 100)?.coerceAtLeast(1) ?: 100
                val pct = ((lvl * 100f) / scale).roundToInt()
                val v = com.vvcrm.diagnostics.diagnostics.SystemInfoCollector.readRealtimeVoltageMv(context)

                val connected = p != 0
                val isCharging = st == BatteryManager.BATTERY_STATUS_CHARGING || st == BatteryManager.BATTERY_STATUS_FULL
                val isDischarging = st == BatteryManager.BATTERY_STATUS_DISCHARGING
                val currReading = com.vvcrm.diagnostics.diagnostics.SystemInfoCollector.readRealtimeCurrent(
                    context = context,
                    isChargingHint = connected && isCharging,
                    isDischargingHint = !connected || isDischarging
                )
                val portTel = com.vvcrm.diagnostics.diagnostics.SystemInfoCollector.readChargingPortTelemetry(context, intent)

                isPlugged = connected
                socPct = pct
                plugged = when (p) {
                    BatteryManager.BATTERY_PLUGGED_AC -> "AC (Мережевий блок)"
                    BatteryManager.BATTERY_PLUGGED_USB -> "USB (ПК / Павербанк)"
                    BatteryManager.BATTERY_PLUGGED_WIRELESS -> "Бездротова зарядка"
                    else -> "Кабель не підключено (від АКБ)"
                }
                status = when {
                    connected && st == BatteryManager.BATTERY_STATUS_FULL -> "Заряджено (100% • живлення від порту)"
                    connected && v >= 4280 && pct >= 90 -> "Заряджається • CV-фаза ($pct% — струм обмежено контролером)"
                    connected && st == BatteryManager.BATTERY_STATUS_NOT_CHARGING -> "Підключено (без заряду банки • $pct%)"
                    connected -> "Заряджається (від кабелю • $pct%)"
                    else -> "Розряджається (споживання системи • $pct%)"
                }

                val c = currReading.signedMa
                val w = c?.let { (v / 1000.0) * (it / 1000.0) }
                val effectiveBusV = portTel.busVoltageV ?: 5.0
                // PMIC Power-Path feeds ~1.8W to active screen+SoC directly from USB while charging
                val aBus = if (connected && w != null) {
                    val pBattPos = w.coerceAtLeast(0.0)
                    ((pBattPos + 1.8) / 0.91) / effectiveBusV
                } else null

                if (connected) {
                    wasCharging = true
                    lastPluggedSource = plugged
                    if (w != null && w > maxChargingWatts) {
                        maxChargingWatts = w
                        maxChargingAmpsBatt = (c ?: 0) / 1000.0
                        maxChargingAmpsBus = aBus ?: 0.0
                    }
                }
                voltageMv = v
                currentMa = c
                currentSource = currReading.source
                busVoltageV = portTel.busVoltageV
                negotiatedWatts = portTel.negotiatedWatts
                protocolLabel = portTel.protocolLabel
                watts = w
            }
            delay(500)
        }
    }

    TestScaffold(
        title = "Зарядний порт (USB-C / PD)",
        subtitle = "Підключіть кабель живлення та перевірте струм зарядки",
        onBack = onBack,
        onResult = { testStatus, details ->
            val summary = when {
                wasCharging && maxChargingWatts > 0.1 ->
                    "$lastPluggedSource • Пік: ${"%.1f".format(maxChargingWatts)} W (АКБ: +${"%.2f".format(maxChargingAmpsBatt)} A / Лінія: ~${"%.2f".format(maxChargingAmpsBus)} A)"
                wasCharging && negotiatedWatts != null ->
                    "$lastPluggedSource • Порт узгоджено: ${"%.1f".format(negotiatedWatts)} W (HAL не віддає струм)"
                wasCharging ->
                    "$lastPluggedSource • $status (датчик струму: $currentSource)"
                else -> {
                    val amps = currentMa?.let { abs(it) / 1000.0 }
                    val volts = voltageMv / 1000.0
                    if (amps != null && watts != null) {
                        "$plugged • Розряд: -${"%.2f".format(amps)} A (${"%.2f".format(abs(watts!!))} W @ ${"%.2f".format(volts)} V)"
                    } else {
                        "$plugged • Напруга: ${"%.2f".format(volts)} V (струм: $currentSource)"
                    }
                }
            }
            onResult(testStatus, details ?: summary)
        }
    ) {
        val volts = voltageMv / 1000.0
        val effectiveBusV = busVoltageV ?: 5.0
        val currVal = currentMa
        val wattsVal = watts
        val usbBusAmps = if (isPlugged && wattsVal != null) {
            ((wattsVal.coerceAtLeast(0.0) + 1.8) / 0.91) / effectiveBusV
        } else null

        val signedAmpsText = when {
            currVal == null -> "Недоступно ($currentSource)"
            currVal > 0 -> "+${"%.2f".format(currVal / 1000.0)} A ($currentSource)"
            currVal < 0 -> "-${"%.2f".format(abs(currVal) / 1000.0)} A${if (isPlugged) " (розряд попри кабель!)" else ""} ($currentSource)"
            else -> "0.00 A ($currentSource)"
        }

        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            SensorCard("Джерело живлення", plugged)
            SensorCard("Режим роботи", status)
            if (isPlugged && (negotiatedWatts != null || protocolLabel != null)) {
                val portInfo = buildString {
                    negotiatedWatts?.let { append("${"%.1f".format(it)} W макс.") }
                    if (!protocolLabel.isNullOrBlank()) {
                        if (isNotEmpty()) append(" • ")
                        append(protocolLabel)
                    }
                }
                SensorCard("Протокол / Порт (USB-C / PD)", portInfo)
            }
            SensorCard(
                if (isPlugged) "Струм на банці АКБ (~${"%.1f".format(volts)}V)" else "Струм розряду АКБ",
                signedAmpsText
            )
            if (isPlugged && usbBusAmps != null) {
                SensorCard(
                    "Оцінка на USB-тестері (${"%.1f".format(effectiveBusV)}V лінія)",
                    "~${"%.2f".format(usbBusAmps)} A (АКБ + ~1.8W екран через DC-DC)"
                )
            }
            SensorCard("Напруга на банці АКБ", "${"%.2f".format(volts)} V ($voltageMv mV)")
            SensorCard(
                if (isPlugged) "Потужність на банці АКБ" else "Потужність споживання (розряд)",
                when {
                    wattsVal == null -> if (isPlugged && negotiatedWatts != null) "Недоступно в HAL (Порт: ${"%.1f".format(negotiatedWatts)} W)" else "Недоступно ($currentSource)"
                    isPlugged && wattsVal < 0 -> "-${"%.2f".format(abs(wattsVal))} W (зарядник слабший за навантаження!)"
                    isPlugged -> "+${"%.2f".format(wattsVal)} W ${if (wattsVal >= 12.0) "• Швидка зарядка" else ""}"
                    else -> "-${"%.2f".format(abs(wattsVal))} W (робота екрана та системи)"
                }
            )
            if (wasCharging && maxChargingWatts > 0.1) {
                SensorCard(
                    "Зафіксований пік зарядки",
                    "${"%.2f".format(maxChargingWatts)} W (АКБ: +${"%.2f".format(maxChargingAmpsBatt)} A • Лінія: ~${"%.2f".format(maxChargingAmpsBus)} A)"
                )
            }
        }
    }
}

@Composable
fun BiometricTestScreen(onBack: () -> Unit, onResult: (TestStatus, String?) -> Unit) {
    val context = LocalContext.current
    val activity = context as? FragmentActivity
    val bioManager = remember { BiometricManager.from(context) }
    val authCode = remember {
        runCatching {
            bioManager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG or BiometricManager.Authenticators.BIOMETRIC_WEAK)
        }.getOrDefault(BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE)
    }
    var promptStatus by remember {
        mutableStateOf(
            when (authCode) {
                BiometricManager.BIOMETRIC_SUCCESS -> "Сенсор готовий — натисніть «Запустити перевірку»"
                BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED -> "Сенсор присутній, але відбиток не додано (норма для скинутого телефона)"
                BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE -> "Апаратний сканер відсутній"
                else -> "Сканер недоступний (код $authCode)"
            }
        )
    }

    fun launchBiometricPrompt() {
        val act = activity ?: return
        val executor = ContextCompat.getMainExecutor(act)
        val prompt = BiometricPrompt(
            act,
            executor,
            object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                    promptStatus = "УСПІХ: Біометрія спрацювала коректно!"
                }
                override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                    promptStatus = "Помилка/Скасовано: $errString"
                }
                override fun onAuthenticationFailed() {
                    promptStatus = "Не розпізнано — спробуйте ще раз"
                }
            }
        )
        val info = BiometricPrompt.PromptInfo.Builder()
            .setTitle("Перевірка біометрії")
            .setSubtitle("Прикладіть палець або подивіться в камеру")
            .setNegativeButtonText("Скасувати")
            .build()
        prompt.authenticate(info)
    }

    TestScaffold(
        title = "Біометрія (відбиток / обличчя)",
        subtitle = "Перевірка апаратного сканера безпеки",
        onBack = onBack,
        onResult = { status, details ->
            onResult(status, details ?: promptStatus)
        }
    ) {
        Column(
            modifier = Modifier.fillMaxSize(),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            SensorCard("Статус сканера", promptStatus)
            Spacer(Modifier.height(16.dp))
            if (authCode == BiometricManager.BIOMETRIC_SUCCESS) {
                Button(
                    onClick = ::launchBiometricPrompt,
                    colors = ButtonDefaults.buttonColors(containerColor = AccentCobalt, contentColor = Color.White),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth().height(48.dp)
                ) {
                    Icon(Icons.Rounded.Fingerprint, contentDescription = null)
                    Spacer(Modifier.width(8.dp))
                    Text("Запустити перевірку відбитка")
                }
            } else if (authCode == BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED) {
                OutlinedButton(
                    onClick = {
                        runCatching { context.startActivity(Intent(Settings.ACTION_SECURITY_SETTINGS)) }
                    },
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth().height(48.dp)
                ) {
                    Text("Відкрити налаштування безпеки")
                }
            }
        }
    }
}

@Composable
fun VibrationTestScreen(onBack: () -> Unit, onResult: (TestStatus, String?) -> Unit) {
    val context = LocalContext.current
    fun triggerVibrate() {
        val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            (context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
        }
        val timings = longArrayOf(0, 250, 120, 250, 120, 400)
        vibrator.vibrate(VibrationEffect.createWaveform(timings, -1))
    }

    TestScaffold(
        title = "Вібромотор",
        subtitle = "Натисніть кнопку та відчуйте серію вібрацій",
        onBack = onBack,
        onResult = onResult
    ) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            Button(onClick = ::triggerVibrate, shape = RoundedCornerShape(10.dp), modifier = Modifier.height(48.dp)) {
                Icon(Icons.Rounded.Vibration, contentDescription = null)
                Spacer(Modifier.width(8.dp))
                Text("Запустити вібрацію")
            }
        }
    }
}

@Composable
fun ButtonsTestScreen(
    volUpPressed: Boolean,
    volDownPressed: Boolean,
    onBack: () -> Unit,
    onResult: (TestStatus, String?) -> Unit
) {
    TestScaffold(
        title = "Фізичні кнопки",
        subtitle = "Натисніть кнопки гучності + та - на корпусі",
        onBack = onBack,
        onResult = { status, details ->
            onResult(status, details ?: "Vol+: $volUpPressed, Vol-: $volDownPressed")
        }
    ) {
        Column(
            modifier = Modifier.fillMaxSize(),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            ButtonIndicatorRow("Гучність + (Volume Up)", volUpPressed)
            Spacer(Modifier.height(14.dp))
            ButtonIndicatorRow("Гучність - (Volume Down)", volDownPressed)
        }
    }
}

@Composable
private fun ButtonIndicatorRow(label: String, pressed: Boolean) {
    val borderColor = if (pressed) StatusPass else BorderSubtle
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(BgSurface)
            .border(1.dp, borderColor, RoundedCornerShape(12.dp))
            .padding(16.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = label,
            color = TextPrimary,
            fontWeight = FontWeight.Medium,
            modifier = Modifier.weight(1f)
        )
        Spacer(Modifier.width(12.dp))
        Text(
            text = if (pressed) "НАТИСНУТО" else "Очікування...",
            color = if (pressed) StatusPass else TextSecondary,
            fontWeight = FontWeight.Bold,
            maxLines = 1,
            softWrap = false
        )
    }
}

@Composable
fun SensorsTestScreen(onBack: () -> Unit, onResult: (TestStatus, String?) -> Unit) {
    val context = LocalContext.current
    val sensorManager = remember { context.getSystemService(Context.SENSOR_SERVICE) as SensorManager }
    var accel by remember { mutableStateOf("Немає даних") }
    var gyro by remember { mutableStateOf("Немає даних") }
    var light by remember { mutableStateOf("Немає даних") }
    var prox by remember { mutableStateOf("Немає даних") }

    DisposableEffect(Unit) {
        fun collectSensorsFor(type: Int): List<Sensor> {
            val direct = buildList {
                addAll(sensorManager.getSensorList(type))
                sensorManager.getDefaultSensor(type, true)?.let { add(it) }
                sensorManager.getDefaultSensor(type, false)?.let { add(it) }
            }
            val result = direct.distinctBy { "${it.type}_${it.name}_${it.isWakeUpSensor}" }.toMutableList()
            if (result.isEmpty() && (type == Sensor.TYPE_LIGHT || type == Sensor.TYPE_PROXIMITY)) {
                val all = runCatching { sensorManager.getSensorList(Sensor.TYPE_ALL) }.getOrDefault(emptyList())
                all.filter { s ->
                    val name = s.name.lowercase()
                    if (type == Sensor.TYPE_LIGHT) {
                        name.contains("light") || name.contains("als")
                    } else {
                        name.contains("prox")
                    }
                }.forEach { result.add(it) }
            }
            return result.distinctBy { "${it.type}_${it.name}_${it.isWakeUpSensor}" }
        }

        val accelSensors = collectSensorsFor(Sensor.TYPE_ACCELEROMETER)
        val gyroSensors = collectSensorsFor(Sensor.TYPE_GYROSCOPE)
        val lightSensors = collectSensorsFor(Sensor.TYPE_LIGHT)
        val proxSensors = collectSensorsFor(Sensor.TYPE_PROXIMITY)

        val lightKeys = lightSensors.map { "${it.type}_${it.name}" }.toSet()
        val proxKeys = proxSensors.map { "${it.type}_${it.name}" }.toSet()

        if (accelSensors.isEmpty()) accel = "Датчик не знайдено в системі"
        if (gyroSensors.isEmpty()) gyro = "Датчик не знайдено в системі"
        light = if (lightSensors.isEmpty()) {
            "Датчик не знайдено в системі"
        } else {
            "Очікування події (${lightSensors.first().name}) — піднесіть до світла/прикрийте"
        }
        prox = if (proxSensors.isEmpty()) {
            "Датчик не знайдено в системі"
        } else {
            "Очікування події (${proxSensors.first().name}) — прикрийте верхню частину екрану"
        }

        val listener = object : SensorEventListener {
            override fun onSensorChanged(event: SensorEvent) {
                val key = "${event.sensor.type}_${event.sensor.name}"
                when {
                    event.sensor.type == Sensor.TYPE_ACCELEROMETER ->
                        accel = "X=%.2f Y=%.2f Z=%.2f".format(event.values[0], event.values[1], event.values[2])
                    event.sensor.type == Sensor.TYPE_GYROSCOPE ->
                        gyro = "X=%.2f Y=%.2f Z=%.2f".format(event.values[0], event.values[1], event.values[2])
                    event.sensor.type == Sensor.TYPE_LIGHT || key in lightKeys ->
                        light = "${event.values[0]} lx (${event.sensor.name})"
                    event.sensor.type == Sensor.TYPE_PROXIMITY || key in proxKeys ->
                        prox = "${event.values[0]} cm (${event.sensor.name})"
                }
            }
            override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}
        }

        (accelSensors + gyroSensors + lightSensors + proxSensors).forEach { sensor ->
            runCatching {
                sensorManager.registerListener(listener, sensor, SensorManager.SENSOR_DELAY_FASTEST, 0)
            }.onFailure {
                sensorManager.registerListener(listener, sensor, SensorManager.SENSOR_DELAY_UI)
            }
        }
        onDispose { sensorManager.unregisterListener(listener) }
    }

    TestScaffold(
        title = "Сенсори",
        subtitle = "Покрутіть телефон та прикрийте верхній датчик рукою",
        onBack = onBack,
        onResult = onResult
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.verticalScroll(rememberScrollState())) {
            SensorCard("Акселерометр", accel)
            SensorCard("Гіроскоп", gyro)
            SensorCard("Освітленість", light)
            SensorCard("Датчик наближення", prox)
        }
    }
}

@Composable
private fun SensorCard(name: String, value: String) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(BgSurface)
            .border(1.dp, BorderSubtle, RoundedCornerShape(12.dp))
            .padding(14.dp)
    ) {
        Text(name, style = MaterialTheme.typography.labelMedium, color = AccentTealInk, fontWeight = FontWeight.SemiBold)
        Spacer(Modifier.height(4.dp))
        Text(value, style = MaterialTheme.typography.bodyLarge, color = TextPrimary, fontWeight = FontWeight.SemiBold)
    }
}

@SuppressLint("MissingPermission")
@Composable
fun ConnectivityTestScreen(onBack: () -> Unit, onResult: (TestStatus, String?) -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var refreshTick by remember { mutableIntStateOf(0) }
    var pingResult by remember { mutableStateOf("Перевірка...") }

    val btLauncher = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) {
        refreshTick++
    }
    val panelLauncher = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) {
        refreshTick++
    }

    LaunchedEffect(refreshTick) {
        pingResult = "Перевірка..."
        pingResult = withContext(Dispatchers.IO) {
            runCatching {
                val start = System.currentTimeMillis()
                val url = java.net.URL("https://mobimarket-ua.vercel.app/api/shop/search?q=ping")
                val conn = (url.openConnection() as java.net.HttpURLConnection).apply {
                    connectTimeout = 5000
                    readTimeout = 5000
                    requestMethod = "GET"
                }
                val code = conn.responseCode
                conn.disconnect()
                val ms = System.currentTimeMillis() - start
                "Доступний ($ms мс, HTTP $code)"
            }.getOrElse { "Немає інтернету (${it.javaClass.simpleName})" }
        }
    }

    val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    val wifiManager = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
    val btManager = context.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager
    val locManager = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
    val tm = context.getSystemService(Context.TELEPHONY_SERVICE) as TelephonyManager

    val activeNet = remember(refreshTick) { cm.getNetworkCapabilities(cm.activeNetwork) }
    val hasWifi = activeNet?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true
    val hasCellular = activeNet?.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) == true
    val wifiEnabled = wifiManager.isWifiEnabled
    @Suppress("DEPRECATION")
    val wifiInfo = remember(refreshTick) { runCatching { wifiManager.connectionInfo }.getOrNull() }
    val ssid = wifiInfo?.ssid?.replace("\"", "")?.takeIf { it != "<unknown ssid>" } ?: "Потрібен GPS/дозвіл"
    val linkSpeed = wifiInfo?.linkSpeed ?: -1
    val freqMhz = wifiInfo?.frequency ?: -1
    val rssi = wifiInfo?.rssi ?: -127
    @Suppress("DEPRECATION")
    val ipInt = wifiInfo?.ipAddress ?: 0
    val ipStr = if (ipInt != 0) {
        "${ipInt and 0xff}.${ipInt shr 8 and 0xff}.${ipInt shr 16 and 0xff}.${ipInt shr 24 and 0xff}"
    } else "Немає IP"

    val btEnabled = runCatching { btManager.adapter?.isEnabled == true }.getOrDefault(false)
    val btName = runCatching { btManager.adapter?.name }.getOrNull() ?: "Bluetooth"
    val btPaired = runCatching { btManager.adapter?.bondedDevices?.size ?: 0 }.getOrDefault(0)

    val simStateLabel = when (tm.simState) {
        TelephonyManager.SIM_STATE_READY -> "Готова"
        TelephonyManager.SIM_STATE_ABSENT -> "Відсутня"
        TelephonyManager.SIM_STATE_PIN_REQUIRED -> "Потрібен PIN"
        else -> "Невідомо (${tm.simState})"
    }
    val operatorName = tm.networkOperatorName?.takeIf { it.isNotBlank() } ?: "Немає мережі"
    val netGen = runCatching {
        when (tm.dataNetworkType) {
            TelephonyManager.NETWORK_TYPE_NR -> "5G NR"
            TelephonyManager.NETWORK_TYPE_LTE -> "4G LTE"
            TelephonyManager.NETWORK_TYPE_HSDPA, TelephonyManager.NETWORK_TYPE_HSPA, TelephonyManager.NETWORK_TYPE_HSPAP, TelephonyManager.NETWORK_TYPE_UMTS -> "3G"
            TelephonyManager.NETWORK_TYPE_EDGE, TelephonyManager.NETWORK_TYPE_GPRS -> "2G"
            else -> if (hasCellular) "Мобільна активна" else "Не підключено"
        }
    }.getOrDefault("Невідомо")

    val signalSummary = remember(refreshTick) {
        runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                val ss = tm.signalStrength
                val cellList = ss?.cellSignalStrengths
                val primary = cellList?.firstOrNull()
                if (primary != null) {
                    val dbm = primary.dbm
                    val level = primary.level // 0..4
                    val qualityLabel = when {
                        dbm >= -85 -> "Відмінний ($level/4)"
                        dbm >= -100 -> "Добрий ($level/4)"
                        dbm >= -110 -> "Середній ($level/4)"
                        else -> "Слабкий ($level/4)"
                    }
                    val extraDetails = when (primary) {
                        is android.telephony.CellSignalStrengthLte -> {
                            val rsrp = primary.rsrp
                            val rsrq = primary.rsrq
                            val snr = primary.rssnr
                            val stability = when {
                                snr == Int.MAX_VALUE -> if (rsrq != Int.MAX_VALUE && rsrq >= -12) "Стабільний" else "Помірний"
                                snr >= 13 -> "Висока стабільність (SNR $snr dB)"
                                snr >= 3 -> "Нормальна стабільність (SNR $snr dB)"
                                else -> "Шум / можливі втрати (SNR $snr dB)"
                            }
                            val rsrpStr = if (rsrp != Int.MAX_VALUE) "RSRP: $rsrp dBm" else ""
                            val rsrqStr = if (rsrq != Int.MAX_VALUE) "RSRQ: $rsrq dB" else ""
                            listOfNotNull(rsrpStr.ifBlank { null }, rsrqStr.ifBlank { null }, stability).joinToString(" • ")
                        }
                        else -> "Рівень: $level/4"
                    }
                    "$dbm dBm • $qualityLabel\n$extraDetails"
                } else {
                    "Немає активного сигналу мережі"
                }
            } else {
                "Потрібен Android 9+ для детального RSRP/SNR"
            }
        }.getOrDefault("Не вдалося зчитати параметри сигналу")
    }

    val gpsEnabled = runCatching { locManager.isProviderEnabled(LocationManager.GPS_PROVIDER) }.getOrDefault(false)
    val lastLocation = remember(refreshTick) {
        runCatching {
            locManager.getLastKnownLocation(LocationManager.GPS_PROVIDER)
                ?: locManager.getLastKnownLocation(LocationManager.NETWORK_PROVIDER)
        }.getOrNull()
    }

    TestScaffold(
        title = "Детальна діагностика зв'язку",
        subtitle = "Перемикачі Wi-Fi / Bluetooth, SIM, GPS та Ping",
        onBack = onBack,
        onResult = { status, details ->
            onResult(status, details ?: "Wi-Fi=$wifiEnabled, BT=$btEnabled, SIM=$simStateLabel, GPS=$gpsEnabled, Ping=$pingResult")
        }
    ) {
        Column(
            verticalArrangement = Arrangement.spacedBy(10.dp),
            modifier = Modifier.verticalScroll(rememberScrollState())
        ) {
            // Quick Toggles Row (crash-safe with fallback)
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(
                    onClick = {
                        runCatching {
                            val panelIntent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                                Intent(Settings.Panel.ACTION_WIFI)
                            } else {
                                Intent(Settings.ACTION_WIFI_SETTINGS)
                            }
                            panelLauncher.launch(panelIntent)
                        }.onFailure {
                            runCatching {
                                panelLauncher.launch(Intent(Settings.ACTION_WIFI_SETTINGS))
                            }.onFailure {
                                android.widget.Toast.makeText(context, "Відкрийте Налаштування → Wi-Fi", android.widget.Toast.LENGTH_SHORT).show()
                            }
                        }
                    },
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Rounded.Wifi, contentDescription = null)
                    Spacer(Modifier.width(6.dp))
                    Text(if (wifiEnabled) "Wi-Fi: ВКЛ" else "Wi-Fi: ВИКЛ", maxLines = 1, softWrap = false)
                }
                OutlinedButton(
                    onClick = {
                        runCatching {
                            if (!btEnabled) {
                                btLauncher.launch(Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE))
                            } else {
                                btLauncher.launch(Intent(Settings.ACTION_BLUETOOTH_SETTINGS))
                            }
                        }.onFailure {
                            runCatching {
                                btLauncher.launch(Intent(Settings.ACTION_BLUETOOTH_SETTINGS))
                            }.onFailure {
                                android.widget.Toast.makeText(context, "Відкрийте Налаштування → Bluetooth", android.widget.Toast.LENGTH_SHORT).show()
                            }
                        }
                    },
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Rounded.Bluetooth, contentDescription = null)
                    Spacer(Modifier.width(6.dp))
                    Text(if (btEnabled) "BT: ВКЛ" else "BT: ВИКЛ", maxLines = 1, softWrap = false)
                }
            }

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilledTonalButton(
                    onClick = { refreshTick++ },
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Rounded.Refresh, contentDescription = null)
                    Spacer(Modifier.width(6.dp))
                    Text("Оновити статус", maxLines = 1, softWrap = false)
                }
                FilledTonalButton(
                    onClick = { scope.launch { refreshTick++ } },
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Rounded.NetworkCheck, contentDescription = null)
                    Spacer(Modifier.width(6.dp))
                    Text("Тест Ping", maxLines = 1, softWrap = false)
                }
            }

            SensorCard(
                "Wi-Fi детально",
                if (wifiEnabled) {
                    if (hasWifi) {
                        val band = if (freqMhz > 4900) "5 ГГц" else if (freqMhz > 2400) "2.4 ГГц" else "$freqMhz МГц"
                        "Підключено: $ssid • $band • $linkSpeed Mbps • $rssi dBm • IP: $ipStr"
                    } else "Увімкнено (немає підключення до роутера)"
                } else "Вимкнено"
            )
            SensorCard("Мобільний зв'язок та SIM", "Оператор: $operatorName • SIM: $simStateLabel • Тип: $netGen")
            SensorCard("Сила та стабільність моб. мережі", signalSummary)
            SensorCard("Bluetooth", if (btEnabled) "Увімкнено ($btName) • Збережених пристроїв: $btPaired" else "Вимкнено")
            SensorCard(
                "GPS / Навігація",
                if (gpsEnabled) {
                    if (lastLocation != null) {
                        "Увімкнено • %.4f, %.4f (±${lastLocation.accuracy.toInt()} м)".format(lastLocation.latitude, lastLocation.longitude)
                    } else "Увімкнено (очікування фіксації супутників)"
                } else "Вимкнено в налаштуваннях"
            )
            SensorCard("Інтернет / Сервер VV CRM", pingResult)
        }
    }
}

@Composable
fun CpuStressTestScreen(onBack: () -> Unit, onResult: (TestStatus, String?) -> Unit) {
    val context = LocalContext.current
    val cores = remember { Runtime.getRuntime().availableProcessors().coerceAtLeast(1) }
    var durationSec by remember { mutableIntStateOf(60) }
    var threadCount by remember { mutableIntStateOf(cores) }
    var stressRamEnabled by remember { mutableStateOf(true) }
    var isRunning by remember { mutableStateOf(false) }
    var progress by remember { mutableFloatStateOf(0f) }
    var elapsedSec by remember { mutableIntStateOf(0) }
    var mops by remember { mutableDoubleStateOf(0.0) }
    var peakMops by remember { mutableDoubleStateOf(0.0) }
    var throttlingPct by remember { mutableIntStateOf(0) }

    var startTempC by remember { mutableDoubleStateOf(0.0) }
    var peakTempC by remember { mutableDoubleStateOf(0.0) }
    var currentTempC by remember { mutableDoubleStateOf(0.0) }
    var startVoltageMv by remember { mutableIntStateOf(0) }
    var minVoltageMv by remember { mutableIntStateOf(0) }
    var currentVoltageMv by remember { mutableIntStateOf(0) }
    var startBatteryPct by remember { mutableIntStateOf(0) }
    var currentBatteryPct by remember { mutableIntStateOf(0) }
    var currentMa by remember { mutableIntStateOf(0) }
    var thermalStatusLabel by remember { mutableStateOf("NONE") }
    var coreFreqsList by remember { mutableStateOf(List(cores) { 0 to 2000 }) }
    var ramUsedMb by remember { mutableIntStateOf(0) }
    var ramTotalMb by remember { mutableIntStateOf(0) }
    var ramAllocatedMb by remember { mutableIntStateOf(0) }
    var mopsHistory by remember { mutableStateOf(listOf<Float>()) }
    var tempHistory by remember { mutableStateOf(listOf<Float>()) }
    var statusText by remember { mutableStateOf("Оберіть тривалість і запустіть тест ($cores ядер)") }

    val ramBlocks = remember { mutableListOf<ByteArray>() }

    DisposableEffect(Unit) {
        onDispose {
            ramBlocks.clear()
            System.gc()
        }
    }

    data class TelemetrySample(
        val tempC: Double,
        val voltageMv: Int,
        val batteryPct: Int,
        val currentMa: Int,
        val thermalLabel: String,
        val coreFreqs: List<Pair<Int, Int>>,
        val usedMb: Int,
        val totalMb: Int,
        val availMb: Int
    )

    fun sampleTelemetry(): TelemetrySample {
        val intent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val tempC = (intent?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) ?: 0) / 10.0
        val voltMv = intent?.getIntExtra(BatteryManager.EXTRA_VOLTAGE, 0) ?: 0
        val lvl = intent?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = intent?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
        val pct = if (lvl >= 0 && scale > 0) (lvl * 100) / scale else -1

        val bm = context.getSystemService(Context.BATTERY_SERVICE) as BatteryManager
        val rawCurr = runCatching { bm.getLongProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_NOW) }.getOrDefault(Long.MIN_VALUE)
        val curMa = com.vvcrm.diagnostics.diagnostics.SystemInfoCollector.normalizeCurrentMa(rawCurr) ?: 0

        val thermal = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val pm = context.getSystemService(Context.POWER_SERVICE) as android.os.PowerManager
            when (pm.currentThermalStatus) {
                android.os.PowerManager.THERMAL_STATUS_NONE -> "NONE"
                android.os.PowerManager.THERMAL_STATUS_LIGHT -> "LIGHT"
                android.os.PowerManager.THERMAL_STATUS_MODERATE -> "MODERATE"
                android.os.PowerManager.THERMAL_STATUS_SEVERE -> "SEVERE"
                android.os.PowerManager.THERMAL_STATUS_CRITICAL -> "CRITICAL"
                android.os.PowerManager.THERMAL_STATUS_EMERGENCY -> "EMERGENCY"
                else -> "OTHER"
            }
        } else "N/A"

        val freqs = (0 until cores).map { idx ->
            val cur = runCatching {
                val khz = java.io.File("/sys/devices/system/cpu/cpu$idx/cpufreq/scaling_cur_freq")
                    .takeIf { it.exists() && it.canRead() }
                    ?.readText()?.trim()?.toIntOrNull() ?: 0
                khz / 1000
            }.getOrDefault(0)
            val max = runCatching {
                val khz = java.io.File("/sys/devices/system/cpu/cpu$idx/cpufreq/cpuinfo_max_freq")
                    .takeIf { it.exists() && it.canRead() }
                    ?.readText()?.trim()?.toIntOrNull() ?: 2200_000
                (khz / 1000).coerceAtLeast(1000)
            }.getOrDefault(2200)
            cur to max
        }

        val am = context.getSystemService(Context.ACTIVITY_SERVICE) as android.app.ActivityManager
        val mem = android.app.ActivityManager.MemoryInfo()
        am.getMemoryInfo(mem)
        val totMb = (mem.totalMem / 1_048_576L).toInt()
        val avMb = (mem.availMem / 1_048_576L).toInt()
        val usMb = (totMb - avMb).coerceAtLeast(0)

        return TelemetrySample(tempC, voltMv, pct, curMa, thermal, freqs, usMb, totMb, avMb)
    }

    LaunchedEffect(isRunning) {
        if (!isRunning) return@LaunchedEffect
        ramBlocks.clear()
        ramAllocatedMb = 0
        mopsHistory = emptyList()
        tempHistory = emptyList()

        val initSample = withContext(Dispatchers.IO) { sampleTelemetry() }
        startTempC = initSample.tempC
        peakTempC = initSample.tempC
        currentTempC = initSample.tempC
        startVoltageMv = initSample.voltageMv
        minVoltageMv = initSample.voltageMv
        currentVoltageMv = initSample.voltageMv
        startBatteryPct = initSample.batteryPct
        currentBatteryPct = initSample.batteryPct
        currentMa = initSample.currentMa
        thermalStatusLabel = initSample.thermalLabel
        coreFreqsList = initSample.coreFreqs
        ramUsedMb = initSample.usedMb
        ramTotalMb = initSample.totalMb

        progress = 0f
        elapsedSec = 0
        peakMops = 0.0
        throttlingPct = 0
        statusText = "Навантаження $threadCount ядер${if (stressRamEnabled) " + RAM" else ""}..."

        // Allocate physical RAM blocks safely up to ~70% of available RAM (keep 380 MB reserve)
        if (stressRamEnabled) {
            withContext(Dispatchers.IO) {
                val targetReserveMb = 380
                val maxAllocMb = ((initSample.availMb - targetReserveMb) * 0.78).toInt().coerceIn(0, 2048)
                val chunkMb = 32
                var allocated = 0
                while (allocated + chunkMb <= maxAllocMb) {
                    val ok = runCatching {
                        val block = ByteArray(chunkMb * 1_048_576)
                        // Touch every 4KB OS page so Linux commits real physical RAM
                        var i = 0
                        while (i < block.size) {
                            block[i] = (i and 0x5A).toByte()
                            i += 4096
                        }
                        ramBlocks.add(block)
                        allocated += chunkMb
                        ramAllocatedMb = allocated
                    }.isSuccess
                    if (!ok) break
                }
            }
        }

        val totalOps = java.util.concurrent.atomic.AtomicLong(0)
        val stopFlag = java.util.concurrent.atomic.AtomicBoolean(false)

        // Dedicated OS Threads for full CPU saturation (FPU + SHA-256 + memory stride)
        val workers = (0 until threadCount).map { tid ->
            Thread {
                val digest = runCatching { java.security.MessageDigest.getInstance("SHA-256") }.getOrNull()
                val buf = ByteArray(64) { (it + tid).toByte() }
                var x = 1.0001 + tid
                var localOps = 0L
                while (!stopFlag.get() && !Thread.currentThread().isInterrupted) {
                    for (i in 0 until 2_000) {
                        x = kotlin.math.sqrt(x * 1.000001 + kotlin.math.sin(x) + i)
                        if (x > 1_000_000.0) x = 1.0001
                    }
                    if (digest != null) {
                        buf[0] = (x.toInt() and 0xFF).toByte()
                        digest.digest(buf)
                    }
                    localOps += 10_000
                    if (localOps >= 50_000) {
                        totalOps.addAndGet(localOps)
                        localOps = 0
                    }
                }
                totalOps.addAndGet(localOps)
            }.apply {
                priority = Thread.MAX_PRIORITY
                start()
            }
        }

        var prevOps = 0L
        var abortedThermal = false
        try {
            for (sec in 1..durationSec) {
                delay(1000)
                elapsedSec = sec
                progress = sec.toFloat() / durationSec

                val nowOps = totalOps.get()
                val secMops = (nowOps - prevOps) / 1_000_000.0
                prevOps = nowOps
                mops = secMops
                if (secMops > peakMops) peakMops = secMops
                if (peakMops > 0) {
                    throttlingPct = (((peakMops - secMops) / peakMops) * 100.0).toInt().coerceIn(0, 99)
                }

                val s = withContext(Dispatchers.IO) { sampleTelemetry() }
                currentTempC = s.tempC
                if (s.tempC > peakTempC) peakTempC = s.tempC
                currentVoltageMv = s.voltageMv
                if (s.voltageMv in 1 until minVoltageMv) minVoltageMv = s.voltageMv
                currentBatteryPct = s.batteryPct
                currentMa = s.currentMa
                thermalStatusLabel = s.thermalLabel
                coreFreqsList = s.coreFreqs
                ramUsedMb = s.usedMb
                ramTotalMb = s.totalMb

                mopsHistory = (mopsHistory + secMops.toFloat()).takeLast(60)
                tempHistory = (tempHistory + s.tempC.toFloat()).takeLast(60)

                if (s.tempC >= 48.0 || s.thermalLabel == "CRITICAL" || s.thermalLabel == "EMERGENCY") {
                    abortedThermal = true
                    break
                }
            }
        } finally {
            stopFlag.set(true)
            workers.forEach { it.interrupt() }
            ramBlocks.clear()
            System.gc()
        }

        isRunning = false
        val deltaTemp = peakTempC - startTempC
        val voltDrop = (startVoltageMv - minVoltageMv).coerceAtLeast(0)
        statusText = if (abortedThermal) {
            "Автостоп (захист від перегріву: ${currentTempC}°C)!"
        } else {
            "Готово! Пік ${"%.1f".format(peakMops)} MOPS • Тротлінг $throttlingPct% • ΔT +${"%.1f".format(deltaTemp)}°C • ΔV -${voltDrop}mV"
        }
    }

    val remaining = (durationSec - elapsedSec).coerceAtLeast(0)
    val timerText = "%02d:%02d".format(remaining / 60, remaining % 60)

    TestScaffold(
        title = "Стрес-тест CPU та RAM",
        subtitle = "Професійна перевірка стабільності під навантаженням",
        onBack = onBack,
        onResult = { status, details ->
            val voltDrop = (startVoltageMv - minVoltageMv).coerceAtLeast(0)
            val summary = "${threadCount}п/${durationSec}с • Пік ${"%.1f".format(peakMops)} MOPS • Тротлінг $throttlingPct% • RAM:+${ramAllocatedMb}MB • T:${startTempC}→${peakTempC}°C • ΔV:-${voltDrop}mV"
            onResult(status, details ?: summary)
        }
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // Premium Deep Navy Telemetry Cockpit
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(16.dp))
                    .background(InverseSurface)
                    .border(1.dp, InverseBorder, RoundedCornerShape(16.dp))
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .background(Color.White)
                                .border(1.dp, AccentLime, RoundedCornerShape(8.dp))
                                .padding(horizontal = 6.dp, vertical = 3.dp)
                        ) {
                            Row {
                                Text("M", color = AccentLime, fontWeight = FontWeight.ExtraBold, style = MaterialTheme.typography.labelLarge)
                                Text("M", color = AccentCobalt, fontWeight = FontWeight.ExtraBold, style = MaterialTheme.typography.labelLarge)
                            }
                        }
                        Column {
                            Text("ТЕЛЕМЕТРІЯ ПРОЦЕСОРА", style = MaterialTheme.typography.labelSmall, color = AccentOnInverse, fontWeight = FontWeight.Bold)
                            Text(statusText, style = MaterialTheme.typography.bodySmall, color = InverseInk, maxLines = 1)
                        }
                    }
                    Surface(color = InverseElevated, shape = RoundedCornerShape(8.dp)) {
                        Text(
                            text = if (isRunning) timerText else "%02d:%02d".format(durationSec / 60, durationSec % 60),
                            color = AccentOnInverse,
                            fontWeight = FontWeight.Bold,
                            style = MaterialTheme.typography.titleMedium,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                        )
                    }
                }

                // 3 KPI Tiles
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    DarkTelemetryTile("MOPS", "${"%.1f".format(mops)}", "Пік ${"%.1f".format(peakMops)}", AccentOnInverse, Modifier.weight(1f))
                    DarkTelemetryTile("Тротлінг", "$throttlingPct%", thermalStatusLabel, if (throttlingPct > 15) StatusWarn else AccentOnInverse, Modifier.weight(1f))
                    DarkTelemetryTile("Температура", "${currentTempC}°C", "Старт ${startTempC}°C", if (currentTempC >= 43) StatusFail else InverseInk, Modifier.weight(1f))
                }

                // Live Dual Sparkline Canvas (MOPS in Lime, Temp in Amber)
                Canvas(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(92.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(InverseElevated)
                ) {
                    val w = size.width
                    val h = size.height
                    // Grid lines
                    for (i in 1..3) {
                        val y = h * i / 4f
                        drawLine(Color.White.copy(alpha = 0.08f), Offset(0f, y), Offset(w, y), 1f)
                    }
                    if (mopsHistory.size >= 2) {
                        val maxM = (mopsHistory.maxOrNull() ?: 1f).coerceAtLeast(1f) * 1.15f
                        val stepX = w / (mopsHistory.size - 1).coerceAtLeast(1)
                        val path = androidx.compose.ui.graphics.Path()
                        mopsHistory.forEachIndexed { idx, v ->
                            val x = idx * stepX
                            val y = h - (v / maxM) * (h * 0.85f) - (h * 0.05f)
                            if (idx == 0) path.moveTo(x, y) else path.lineTo(x, y)
                        }
                        drawPath(path, color = Color(0xFF93C901), style = androidx.compose.ui.graphics.drawscope.Stroke(width = 4f))
                    }
                    if (tempHistory.size >= 2) {
                        val minT = (tempHistory.minOrNull() ?: 25f) - 2f
                        val maxT = ((tempHistory.maxOrNull() ?: 45f) + 2f).coerceAtLeast(minT + 5f)
                        val stepX = w / (tempHistory.size - 1).coerceAtLeast(1)
                        val tPath = androidx.compose.ui.graphics.Path()
                        tempHistory.forEachIndexed { idx, t ->
                            val x = idx * stepX
                            val norm = ((t - minT) / (maxT - minT)).coerceIn(0f, 1f)
                            val y = h - norm * (h * 0.7f) - (h * 0.1f)
                            if (idx == 0) tPath.moveTo(x, y) else tPath.lineTo(x, y)
                        }
                        drawPath(tPath, color = Color(0xFFF59E0B), style = androidx.compose.ui.graphics.drawscope.Stroke(width = 3f))
                    }
                }

                // Live Per-Core Frequency Bars (4x2)
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    coreFreqsList.chunked(4).forEachIndexed { rowIdx, rowCores ->
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            rowCores.forEachIndexed { colIdx, (curMhz, maxMhz) ->
                                val coreIdx = rowIdx * 4 + colIdx
                                val ratio = if (maxMhz > 0) (curMhz.toFloat() / maxMhz.toFloat()).coerceIn(0f, 1f) else 0f
                                Column(
                                    modifier = Modifier
                                        .weight(1f)
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(InverseElevated)
                                        .padding(horizontal = 6.dp, vertical = 5.dp)
                                ) {
                                    Text("C$coreIdx: $curMhz", style = MaterialTheme.typography.labelSmall, color = InverseInk, maxLines = 1)
                                    Spacer(Modifier.height(3.dp))
                                    LinearProgressIndicator(
                                        progress = { ratio },
                                        modifier = Modifier.fillMaxWidth().height(4.dp).clip(RoundedCornerShape(2.dp)),
                                        color = AccentOnInverse,
                                        trackColor = InverseSurface
                                    )
                                }
                            }
                        }
                    }
                }

                // Live RAM Pressure Bar
                if (ramTotalMb > 0) {
                    val ramFrac = (ramUsedMb.toFloat() / ramTotalMb.toFloat()).coerceIn(0f, 1f)
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("RAM Тиск (+${ramAllocatedMb} MB тестом)", style = MaterialTheme.typography.labelSmall, color = InverseMuted)
                            Text("$ramUsedMb / $ramTotalMb MB", style = MaterialTheme.typography.labelSmall, color = InverseInk, fontWeight = FontWeight.Bold)
                        }
                        LinearProgressIndicator(
                            progress = { ramFrac },
                            modifier = Modifier.fillMaxWidth().height(7.dp).clip(RoundedCornerShape(4.dp)),
                            color = if (ramFrac > 0.85f) StatusWarn else AccentOnInverse,
                            trackColor = InverseElevated
                        )
                    }
                }

                LinearProgressIndicator(
                    progress = { progress },
                    modifier = Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(3.dp)),
                    color = AccentOnInverse,
                    trackColor = InverseElevated
                )
            }

            // Controls Card
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(BgSurface)
                    .border(1.dp, BorderSubtle, RoundedCornerShape(12.dp))
                    .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                if (!isRunning) {
                    Text("Тривалість: $durationSec с", style = MaterialTheme.typography.labelLarge, color = TextPrimary, fontWeight = FontWeight.SemiBold)
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf(15 to "15с", 30 to "30с", 60 to "1хв", 180 to "3хв", 300 to "5хв").forEach { (sec, label) ->
                            FilterChip(
                                selected = durationSec == sec,
                                onClick = { durationSec = sec },
                                label = { Text(label, maxLines = 1, softWrap = false) },
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                    Slider(
                        value = durationSec.toFloat(),
                        onValueChange = { durationSec = (it.toInt() / 5) * 5 },
                        valueRange = 5f..300f,
                        steps = 58
                    )

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("Забивати RAM під верх (~75%)", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, color = TextPrimary)
                            Text("Фізичний коміт пам'яті + перевірка стабільності", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
                        }
                        Switch(checked = stressRamEnabled, onCheckedChange = { stressRamEnabled = it })
                    }

                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf(1 to "1 потік", (cores / 2).coerceAtLeast(1) to "${(cores / 2).coerceAtLeast(1)} ядра", cores to "Усі ($cores)").distinctBy { it.first }.forEach { (cnt, label) ->
                            FilterChip(
                                selected = threadCount == cnt,
                                onClick = { threadCount = cnt },
                                label = { Text(label, maxLines = 1, softWrap = false) },
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                }

                SensorCard("Живлення під навантаженням", "Заряд: $startBatteryPct% → $currentBatteryPct% • Напруга: ${currentVoltageMv} mV (мін ${minVoltageMv} mV) • Струм: $currentMa mA")

                Button(
                    onClick = { isRunning = true },
                    enabled = !isRunning,
                    colors = ButtonDefaults.buttonColors(containerColor = AccentCobalt, contentColor = Color.White),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth().height(48.dp)
                ) {
                    Icon(Icons.Rounded.Speed, contentDescription = null)
                    Spacer(Modifier.width(8.dp))
                    Text(if (isRunning) "Стрес-тест триває..." else "Запустити тест ($durationSec с)", fontWeight = FontWeight.SemiBold)
                }
            }
        }
    }
}

@Composable
private fun DarkTelemetryTile(
    label: String,
    value: String,
    sub: String,
    accent: Color,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(10.dp))
            .background(InverseElevated)
            .padding(10.dp)
    ) {
        Text(label, style = MaterialTheme.typography.labelSmall, color = InverseMuted, maxLines = 1)
        Text(value, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = accent, maxLines = 1)
        Text(sub, style = MaterialTheme.typography.labelSmall, color = InverseMuted, maxLines = 1)
    }
}
