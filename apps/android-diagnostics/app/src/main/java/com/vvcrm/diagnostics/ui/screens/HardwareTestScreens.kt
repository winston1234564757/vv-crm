package com.vvcrm.diagnostics.ui.screens

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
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
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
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
    val names = listOf("Червоний", "Зелений", "Синій", "Білий", "Чорний", "Сірий")
    var index by remember { mutableIntStateOf(0) }
    var finished by remember { mutableStateOf(false) }

    if (!finished) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(colors[index])
                .clickable {
                    if (index < colors.lastIndex) index++ else finished = true
                },
            contentAlignment = Alignment.BottomCenter
        ) {
            Surface(
                color = Color.Black.copy(alpha = 0.7f),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.padding(24.dp)
            ) {
                Text(
                    text = "Колір: ${names[index]} (${index + 1}/${colors.size}) — торкніться екрана",
                    color = Color.White,
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp)
                )
            }
        }
    } else {
        TestScaffold(
            title = "Екран та биті пікселі",
            subtitle = "Усі базові кольори переглянуто",
            onBack = onBack,
            onResult = onResult
        ) {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("Чи були биті пікселі, засвіти або вигорання?", color = TextPrimary, fontWeight = FontWeight.Medium)
                    Spacer(Modifier.height(12.dp))
                    OutlinedButton(onClick = { index = 0; finished = false }, shape = RoundedCornerShape(10.dp)) {
                        Text("Повторити перегляд")
                    }
                }
            }
        }
    }
}

@Composable
fun TouchGridTestScreen(onBack: () -> Unit, onResult: (TestStatus, String?) -> Unit) {
    val cols = 6
    val rows = 10
    val total = cols * rows
    val touched = remember { BooleanArray(total) }
    var touchedCount by remember { mutableIntStateOf(0) }
    var drawVersion by remember { mutableIntStateOf(0) }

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

    TestScaffold(
        title = "Тачскрін ($touchedCount/$total)",
        subtitle = "Проведіть пальцем по всіх квадратах сітки",
        onBack = onBack,
        onResult = { status, details ->
            onResult(status, details ?: "Покриття: $touchedCount/$total")
        }
    ) {
        Canvas(
            modifier = Modifier
                .fillMaxSize()
                .clip(RoundedCornerShape(12.dp))
                .border(1.dp, BorderStrong, RoundedCornerShape(12.dp))
                .pointerInput(Unit) {
                    detectTapGestures { offset ->
                        markAt(offset.x, offset.y, size.width, size.height)
                    }
                }
                .pointerInput(Unit) {
                    detectDragGestures { change, _ ->
                        change.consume()
                        markAt(change.position.x, change.position.y, size.width, size.height)
                    }
                }
        ) {
            // Read drawVersion inside Draw phase to trigger redraw without recomposition
            val v = drawVersion
            if (v >= 0) {
                val cellW = size.width / cols
                val cellH = size.height / rows
                val cellSize = Size(cellW, cellH)
                for (r in 0 until rows) {
                    for (c in 0 until cols) {
                        val active = touched[r * cols + c]
                        val topLeft = Offset(c * cellW, r * cellH)
                        drawRect(
                            color = if (active) StatusPass.copy(alpha = 0.78f) else BgSurface,
                            topLeft = topLeft,
                            size = cellSize
                        )
                    }
                }
                for (c in 1 until cols) {
                    val x = c * cellW
                    drawLine(BorderSubtle, Offset(x, 0f), Offset(x, size.height), strokeWidth = 1.5f)
                }
                for (r in 1 until rows) {
                    val y = r * cellH
                    drawLine(BorderSubtle, Offset(0f, y), Offset(size.width, y), strokeWidth = 1.5f)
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

    DisposableEffect(Unit) {
        onDispose {
            runCatching { cameraProvider?.unbindAll() }
        }
    }

    TestScaffold(
        title = if (isFront) "Фронтальна камера" else "Основна камера та спалах",
        subtitle = "Перевірте фокус, картинку та спалах",
        onBack = onBack,
        onResult = onResult
    ) {
        if (!hasPermission) {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Button(onClick = { launcher.launch(Manifest.permission.CAMERA) }, shape = RoundedCornerShape(10.dp)) {
                    Text("Надати дозвіл на камеру")
                }
            }
        } else {
            Box(modifier = Modifier.fillMaxSize().clip(RoundedCornerShape(16.dp))) {
                AndroidView(
                    factory = { ctx ->
                        val previewView = PreviewView(ctx)
                        val cameraProviderFuture = ProcessCameraProvider.getInstance(ctx)
                        cameraProviderFuture.addListener({
                            val provider = cameraProviderFuture.get()
                            cameraProvider = provider
                            val preview = Preview.Builder().build().also {
                                it.surfaceProvider = previewView.surfaceProvider
                            }
                            val selector = if (isFront) CameraSelector.DEFAULT_FRONT_CAMERA else CameraSelector.DEFAULT_BACK_CAMERA
                            runCatching {
                                provider.unbindAll()
                                boundCamera = provider.bindToLifecycle(lifecycleOwner, selector, preview)
                            }
                        }, ContextCompat.getMainExecutor(ctx))
                        previewView
                    },
                    modifier = Modifier.fillMaxSize()
                )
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
        val listener = object : SensorEventListener {
            override fun onSensorChanged(event: SensorEvent) {
                when (event.sensor.type) {
                    Sensor.TYPE_ACCELEROMETER -> accel = "X=%.2f Y=%.2f Z=%.2f".format(event.values[0], event.values[1], event.values[2])
                    Sensor.TYPE_GYROSCOPE -> gyro = "X=%.2f Y=%.2f Z=%.2f".format(event.values[0], event.values[1], event.values[2])
                    Sensor.TYPE_LIGHT -> light = "${event.values[0]} lx"
                    Sensor.TYPE_PROXIMITY -> prox = "${event.values[0]} cm"
                }
            }
            override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}
        }
        listOf(Sensor.TYPE_ACCELEROMETER, Sensor.TYPE_GYROSCOPE, Sensor.TYPE_LIGHT, Sensor.TYPE_PROXIMITY).forEach { type ->
            sensorManager.getDefaultSensor(type)?.let {
                sensorManager.registerListener(listener, it, SensorManager.SENSOR_DELAY_UI)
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
            // Quick Toggles Row
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(
                    onClick = {
                        val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                            Intent(Settings.Panel.ACTION_WIFI)
                        } else {
                            Intent(Settings.ACTION_WIFI_SETTINGS)
                        }
                        panelLauncher.launch(intent)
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
                        if (!btEnabled) {
                            runCatching {
                                btLauncher.launch(Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE))
                            }.onFailure {
                                btLauncher.launch(Intent(Settings.ACTION_BLUETOOTH_SETTINGS))
                            }
                        } else {
                            btLauncher.launch(Intent(Settings.ACTION_BLUETOOTH_SETTINGS))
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
    var durationSec by remember { mutableIntStateOf(30) }
    var threadCount by remember { mutableIntStateOf(cores) }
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
    var coreFreqsText by remember { mutableStateOf("—") }
    var ramUsageText by remember { mutableStateOf("—") }
    var statusText by remember { mutableStateOf("Оберіть тривалість і запустіть тест ($cores ядер)") }

    data class TelemetrySample(
        val tempC: Double,
        val voltageMv: Int,
        val batteryPct: Int,
        val currentMa: Int,
        val thermalLabel: String,
        val coreFreqs: String,
        val ramText: String
    )

    fun sampleTelemetry(): TelemetrySample {
        val intent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val tempC = (intent?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) ?: 0) / 10.0
        val voltMv = intent?.getIntExtra(BatteryManager.EXTRA_VOLTAGE, 0) ?: 0
        val lvl = intent?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = intent?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
        val pct = if (lvl >= 0 && scale > 0) (lvl * 100) / scale else -1

        val bm = context.getSystemService(Context.BATTERY_SERVICE) as BatteryManager
        val curMa = runCatching {
            (bm.getLongProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_NOW) / 1000L).toInt()
        }.getOrDefault(0)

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

        val freqs = (0 until cores).mapNotNull { idx ->
            runCatching {
                val khz = java.io.File("/sys/devices/system/cpu/cpu$idx/cpufreq/scaling_cur_freq")
                    .takeIf { it.exists() && it.canRead() }
                    ?.readText()?.trim()?.toIntOrNull()
                khz?.let { "C$idx:${it / 1000}" }
            }.getOrNull()
        }.joinToString(" ").ifBlank { "Обмежено SELinux" }

        val am = context.getSystemService(Context.ACTIVITY_SERVICE) as android.app.ActivityManager
        val mem = android.app.ActivityManager.MemoryInfo()
        am.getMemoryInfo(mem)
        val totalMb = (mem.totalMem / 1_048_576L).toInt()
        val availMb = (mem.availMem / 1_048_576L).toInt()
        val ramStr = "${totalMb - availMb}/$totalMb MB"

        return TelemetrySample(tempC, voltMv, pct, curMa, thermal, freqs, ramStr)
    }

    LaunchedEffect(isRunning) {
        if (!isRunning) return@LaunchedEffect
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
        coreFreqsText = initSample.coreFreqs
        ramUsageText = initSample.ramText

        progress = 0f
        elapsedSec = 0
        peakMops = 0.0
        throttlingPct = 0
        statusText = "Навантаження $threadCount потоків ($durationSec с)..."

        val totalOps = java.util.concurrent.atomic.AtomicLong(0)
        val stopFlag = java.util.concurrent.atomic.AtomicBoolean(false)

        val workers = (0 until threadCount).map {
            launch(Dispatchers.Default) {
                var x = 1.0001
                var localOps = 0L
                while (!stopFlag.get() && isActive) {
                    for (i in 0 until 10_000) {
                        x = kotlin.math.sqrt(x * 1.000001 + i)
                        if (x > 1_000_000.0) x = 1.0001
                    }
                    localOps += 10_000
                    if (localOps >= 100_000) {
                        totalOps.addAndGet(localOps)
                        localOps = 0
                    }
                }
                totalOps.addAndGet(localOps)
            }
        }

        var prevOps = 0L
        var abortedThermal = false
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
            coreFreqsText = s.coreFreqs
            ramUsageText = s.ramText

            if (s.tempC >= 48.0 || s.thermalLabel == "CRITICAL" || s.thermalLabel == "EMERGENCY") {
                abortedThermal = true
                break
            }
        }

        stopFlag.set(true)
        workers.forEach { it.cancel() }
        isRunning = false
        val deltaTemp = peakTempC - startTempC
        val voltDrop = startVoltageMv - minVoltageMv
        statusText = if (abortedThermal) {
            "Автостоп (захист від перегріву: ${currentTempC}°C)!"
        } else {
            "Готово! Пік ${"%.1f".format(peakMops)} MOPS • Тротлінг $throttlingPct% • ΔT +${"%.1f".format(deltaTemp)}°C • ΔV -${voltDrop}mV"
        }
    }

    TestScaffold(
        title = "Процесор та стабільність",
        subtitle = "Налаштування часу, потоків та повне зняття телеметрії",
        onBack = onBack,
        onResult = { status, details ->
            val voltDrop = (startVoltageMv - minVoltageMv).coerceAtLeast(0)
            val summary = "${threadCount}п/${durationSec}с • Пік ${"%.1f".format(peakMops)} MOPS • Тротлінг $throttlingPct% • T:${startTempC}→${peakTempC}°C • ΔV:-${voltDrop}mV • Thermal:$thermalStatusLabel"
            onResult(status, details ?: summary)
        }
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .clip(RoundedCornerShape(12.dp))
                .background(BgSurface)
                .border(1.dp, BorderSubtle, RoundedCornerShape(12.dp))
                .padding(16.dp)
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            if (!isRunning) {
                Text("Тривалість тесту: $durationSec с", style = MaterialTheme.typography.labelLarge, color = TextPrimary, fontWeight = FontWeight.SemiBold)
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

                Text("Кількість потоків: $threadCount", style = MaterialTheme.typography.labelLarge, color = TextPrimary, fontWeight = FontWeight.SemiBold)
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

            Text(statusText, color = TextPrimary, fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.bodyMedium)
            LinearProgressIndicator(
                progress = { progress },
                modifier = Modifier.fillMaxWidth().height(10.dp).clip(RoundedCornerShape(5.dp)),
                color = if (isRunning) AccentTeal else StatusPass,
                trackColor = BgSecondary
            )

            SensorCard("Час / Продуктивність", "$elapsedSec / $durationSec с • ${"%.2f".format(mops)} MOPS (Пік ${"%.2f".format(peakMops)}) • Тротлінг $throttlingPct%")
            SensorCard("Температура та Thermal API", "Старт: $startTempC°C → Пік: $peakTempC°C → Зараз: $currentTempC°C • Статус: $thermalStatusLabel")
            SensorCard("Живлення під навантаженням", "Заряд: $startBatteryPct% → $currentBatteryPct% • Напруга: ${currentVoltageMv} mV (мін ${minVoltageMv} mV) • Струм: $currentMa mA")
            SensorCard("Частоти ядер CPU (МГц)", coreFreqsText)
            SensorCard("Оперативна пам'ять (RAM)", ramUsageText)

            Button(
                onClick = { isRunning = true },
                enabled = !isRunning,
                colors = ButtonDefaults.buttonColors(containerColor = AccentTeal, contentColor = Color.White),
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.fillMaxWidth().height(48.dp)
            ) {
                Icon(Icons.Rounded.Speed, contentDescription = null)
                Spacer(Modifier.width(8.dp))
                Text(if (isRunning) "Тест виконується..." else "Запустити тест ($durationSec с)", fontWeight = FontWeight.SemiBold)
            }
        }
    }
}
