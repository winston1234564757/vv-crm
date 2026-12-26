package com.vvcrm.diagnostics.client

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.os.BatteryManager
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.VolumeUp
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.vvcrm.diagnostics.ui.theme.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlin.math.PI
import kotlin.math.sin

private enum class ActiveSelfCheck {
    NONE,
    SCREEN,
    TOUCH,
    SPEAKER,
    CAMERA,
    VIBRATION_BUTTONS,
    BATTERY,
}

private enum class CheckStatus {
    UNTESTED,
    OK,
    ISSUE,
}

data class SelfCheckReport(
    val primaryCategory: String,
    val summaryText: String,
)

@Composable
fun ClientSelfCheckTab(
    onReportIssue: (SelfCheckReport) -> Unit,
) {
    var activeCheck by remember { mutableStateOf(ActiveSelfCheck.NONE) }

    BackHandler(enabled = activeCheck != ActiveSelfCheck.NONE) {
        activeCheck = ActiveSelfCheck.NONE
    }

    var screenStatus by remember { mutableStateOf(CheckStatus.UNTESTED) }
    var touchStatus by remember { mutableStateOf(CheckStatus.UNTESTED) }
    var audioStatus by remember { mutableStateOf(CheckStatus.UNTESTED) }
    var cameraStatus by remember { mutableStateOf(CheckStatus.UNTESTED) }
    var vibrationStatus by remember { mutableStateOf(CheckStatus.UNTESTED) }
    var batteryStatus by remember { mutableStateOf(CheckStatus.UNTESTED) }

    // 1. Clean Fullscreen Display Test (Double-tap to finish)
    if (activeCheck == ActiveSelfCheck.SCREEN) {
        SimpleDisplayTestScreen(
            onResult = { ok ->
                screenStatus = if (ok) CheckStatus.OK else CheckStatus.ISSUE
                activeCheck = ActiveSelfCheck.NONE
            },
            onCancel = { activeCheck = ActiveSelfCheck.NONE },
        )
        return
    }

    // 2. Clean Fullscreen Touch Canvas Test (Double-tap to finish)
    if (activeCheck == ActiveSelfCheck.TOUCH) {
        SimpleTouchTestScreen(
            onResult = { ok ->
                touchStatus = if (ok) CheckStatus.OK else CheckStatus.ISSUE
                activeCheck = ActiveSelfCheck.NONE
            },
            onCancel = { activeCheck = ActiveSelfCheck.NONE },
        )
        return
    }

    // 3. Speaker Test Modal
    if (activeCheck == ActiveSelfCheck.SPEAKER) {
        SimpleSpeakerTestDialog(
            onResult = { ok ->
                audioStatus = if (ok) CheckStatus.OK else CheckStatus.ISSUE
                activeCheck = ActiveSelfCheck.NONE
            },
            onDismiss = { activeCheck = ActiveSelfCheck.NONE },
        )
    }

    // 4. Camera Test Fullscreen
    if (activeCheck == ActiveSelfCheck.CAMERA) {
        SimpleCameraTestScreen(
            onResult = { ok ->
                cameraStatus = if (ok) CheckStatus.OK else CheckStatus.ISSUE
                activeCheck = ActiveSelfCheck.NONE
            },
            onCancel = { activeCheck = ActiveSelfCheck.NONE },
        )
        return
    }

    // 5. Vibration & Volume Buttons Modal
    if (activeCheck == ActiveSelfCheck.VIBRATION_BUTTONS) {
        SimpleVibrationButtonsDialog(
            onResult = { ok ->
                vibrationStatus = if (ok) CheckStatus.OK else CheckStatus.ISSUE
                activeCheck = ActiveSelfCheck.NONE
            },
            onDismiss = { activeCheck = ActiveSelfCheck.NONE },
        )
    }

    // 6. Simple Battery & Charging Check Modal
    if (activeCheck == ActiveSelfCheck.BATTERY) {
        SimpleBatteryDialog(
            onResult = { ok ->
                batteryStatus = if (ok) CheckStatus.OK else CheckStatus.ISSUE
                activeCheck = ActiveSelfCheck.NONE
            },
            onDismiss = { activeCheck = ActiveSelfCheck.NONE },
        )
    }

    val allItems = listOf(
        Triple("Екран", "screen", screenStatus),
        Triple("Сенсор", "touch", touchStatus),
        Triple("Динамік", "audio", audioStatus),
        Triple("Камера", "camera", cameraStatus),
        Triple("Вібрація та кнопки", "other", vibrationStatus),
        Triple("Зарядка та батарея", "battery", batteryStatus),
    )
    val passedCount = allItems.count { it.third == CheckStatus.OK }
    val issueItems = allItems.filter { it.third == CheckStatus.ISSUE }
    val testedCount = passedCount + issueItems.size

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(BgPrimary)
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Column {
            Text(
                text = "Самоперевірка пристрою",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.ExtraBold,
                color = TextPrimary,
            )
            Text(
                text = "Інтерактивна діагностика основних модулів за 1 хвилину",
                style = MaterialTheme.typography.bodySmall,
                color = TextSecondary,
            )
        }

        // Live Progress Dashboard Card
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, BorderSubtle, RoundedCornerShape(18.dp)),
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
                    Column {
                        Text(
                            text = "Прогрес перевірки: $testedCount із ${allItems.size}",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                            color = TextPrimary,
                        )
                        Text(
                            text = when {
                                issueItems.isNotEmpty() -> "Виявлено несправностей: ${issueItems.size}"
                                testedCount == allItems.size -> "Усі модулі працюють бездоганно ✓"
                                else -> "Запустіть тести нижче або відмітьте стан"
                            },
                            style = MaterialTheme.typography.labelSmall,
                            color = when {
                                issueItems.isNotEmpty() -> StatusFail
                                testedCount == allItems.size -> StatusPass
                                else -> TextSecondary
                            },
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                    if (testedCount > 0) {
                        TextButton(
                            onClick = {
                                screenStatus = CheckStatus.UNTESTED
                                touchStatus = CheckStatus.UNTESTED
                                audioStatus = CheckStatus.UNTESTED
                                cameraStatus = CheckStatus.UNTESTED
                                vibrationStatus = CheckStatus.UNTESTED
                                batteryStatus = CheckStatus.UNTESTED
                            },
                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
                        ) {
                            Text("Скинути", color = AccentCobalt, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold)
                        }
                    }
                }
                LinearProgressIndicator(
                    progress = { (testedCount.toFloat() / allItems.size.toFloat()).coerceIn(0f, 1f) },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(6.dp)
                        .clip(RoundedCornerShape(3.dp)),
                    color = if (issueItems.isNotEmpty()) StatusFail else StatusPass,
                    trackColor = BgSecondary,
                )
            }
        }

        SelfCheckCard(
            icon = Icons.Rounded.Screenshot,
            title = "Екран (биті пікселі / засвіти)",
            subtitle = "Повноекранна заливка 5 кольорами",
            status = screenStatus,
            onStart = { activeCheck = ActiveSelfCheck.SCREEN },
            onMarkOk = { screenStatus = CheckStatus.OK },
            onMarkIssue = { screenStatus = CheckStatus.ISSUE },
        )

        SelfCheckCard(
            icon = Icons.Rounded.TouchApp,
            title = "Сенсорний екран",
            subtitle = "Малювання пальцем по всій площі екрану",
            status = touchStatus,
            onStart = { activeCheck = ActiveSelfCheck.TOUCH },
            onMarkOk = { touchStatus = CheckStatus.OK },
            onMarkIssue = { touchStatus = CheckStatus.ISSUE },
        )

        SelfCheckCard(
            icon = Icons.AutoMirrored.Rounded.VolumeUp,
            title = "Динаміки (верхній та нижній)",
            subtitle = "Перевірка чистоти звуку на обох динаміках",
            status = audioStatus,
            onStart = { activeCheck = ActiveSelfCheck.SPEAKER },
            onMarkOk = { audioStatus = CheckStatus.OK },
            onMarkIssue = { audioStatus = CheckStatus.ISSUE },
        )

        SelfCheckCard(
            icon = Icons.Rounded.PhotoCamera,
            title = "Основна та фронтальна камери",
            subtitle = "Перевірка зображення та фокусування",
            status = cameraStatus,
            onStart = { activeCheck = ActiveSelfCheck.CAMERA },
            onMarkOk = { cameraStatus = CheckStatus.OK },
            onMarkIssue = { cameraStatus = CheckStatus.ISSUE },
        )

        SelfCheckCard(
            icon = Icons.Rounded.Vibration,
            title = "Вібрація та кнопки гучності",
            subtitle = "Перевірка вібровідгуку та бічних клавіш",
            status = vibrationStatus,
            onStart = { activeCheck = ActiveSelfCheck.VIBRATION_BUTTONS },
            onMarkOk = { vibrationStatus = CheckStatus.OK },
            onMarkIssue = { vibrationStatus = CheckStatus.ISSUE },
        )

        SelfCheckCard(
            icon = Icons.Rounded.BatteryChargingFull,
            title = "Акумулятор та зарядний порт",
            subtitle = "Перевірка реакції на кабель і стану батареї",
            status = batteryStatus,
            onStart = { activeCheck = ActiveSelfCheck.BATTERY },
            onMarkOk = { batteryStatus = CheckStatus.OK },
            onMarkIssue = { batteryStatus = CheckStatus.ISSUE },
        )

        if (issueItems.isNotEmpty()) {
            val primaryCategory = issueItems.first().second
            val issueListText = issueItems.joinToString(", ") { it.first }
            val summary = "Результат самоперевірки: виявлено проблему — $issueListText"

            Button(
                onClick = { onReportIssue(SelfCheckReport(primaryCategory, summary)) },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp),
                shape = RoundedCornerShape(14.dp),
                colors = ButtonDefaults.buttonColors(containerColor = StatusFail),
            ) {
                Icon(Icons.Rounded.ReportProblem, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text(
                    text = "Оформити звернення з результатом",
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    softWrap = false,
                )
            }
        }
    }
}

@Composable
private fun SelfCheckCard(
    icon: ImageVector,
    title: String,
    subtitle: String,
    status: CheckStatus,
    onStart: () -> Unit,
    onMarkOk: () -> Unit,
    onMarkIssue: () -> Unit,
) {
    val borderColor = when (status) {
        CheckStatus.OK -> StatusPass.copy(alpha = 0.45f)
        CheckStatus.ISSUE -> StatusFail.copy(alpha = 0.45f)
        CheckStatus.UNTESTED -> BorderSubtle
    }

    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, borderColor, RoundedCornerShape(16.dp)),
        shape = RoundedCornerShape(16.dp),
        color = BgSurface,
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Box(
                    modifier = Modifier
                        .size(40.dp)
                        .clip(RoundedCornerShape(11.dp))
                        .background(AccentCobaltSubtle),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(icon, contentDescription = null, tint = AccentCobalt, modifier = Modifier.size(21.dp))
                }

                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = title,
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        color = TextPrimary,
                    )
                    Text(
                        text = subtitle,
                        style = MaterialTheme.typography.bodySmall,
                        color = TextSecondary,
                    )
                }

                if (status != CheckStatus.UNTESTED) {
                    val isOk = status == CheckStatus.OK
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = if (isOk) StatusPassBg else StatusFailBg,
                    ) {
                        Text(
                            text = if (isOk) "Справний" else "Проблема",
                            color = if (isOk) StatusPass else StatusFail,
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            softWrap = false,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                        )
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Button(
                    onClick = onStart,
                    modifier = Modifier.weight(1f),
                    colors = ButtonDefaults.buttonColors(containerColor = AccentCobalt),
                    shape = RoundedCornerShape(10.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 9.dp),
                ) {
                    Icon(Icons.Rounded.PlayArrow, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Перевірити", maxLines = 1, softWrap = false, fontWeight = FontWeight.SemiBold)
                }

                OutlinedButton(
                    onClick = onMarkOk,
                    shape = RoundedCornerShape(10.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 9.dp),
                ) {
                    Icon(
                        Icons.Rounded.Check,
                        contentDescription = null,
                        tint = StatusPass,
                        modifier = Modifier.size(16.dp),
                    )
                    Spacer(Modifier.width(4.dp))
                    Text("Все ок", color = StatusPass, maxLines = 1, softWrap = false)
                }

                OutlinedButton(
                    onClick = onMarkIssue,
                    shape = RoundedCornerShape(10.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 9.dp),
                ) {
                    Icon(
                        Icons.Rounded.Close,
                        contentDescription = null,
                        tint = StatusFail,
                        modifier = Modifier.size(16.dp),
                    )
                    Spacer(Modifier.width(4.dp))
                    Text("Дефект", color = StatusFail, maxLines = 1, softWrap = false)
                }
            }
        }
    }
}

@Composable
private fun SimpleDisplayTestScreen(
    onResult: (Boolean) -> Unit,
    onCancel: () -> Unit,
) {
    val colors = remember {
        listOf(Color.Black, Color.White, Color.Red, Color.Green, Color.Blue)
    }
    var colorIndex by remember { mutableIntStateOf(0) }
    var showHint by remember { mutableStateOf(true) }
    var showDialog by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        delay(2500)
        showHint = false
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(colors[colorIndex])
            .pointerInput(Unit) {
                detectTapGestures(
                    onTap = { colorIndex = (colorIndex + 1) % colors.size },
                    onDoubleTap = { showDialog = true },
                )
            },
    ) {
        AnimatedVisibility(
            visible = showHint,
            enter = fadeIn(),
            exit = fadeOut(),
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .navigationBarsPadding()
                .padding(bottom = 32.dp),
        ) {
            Surface(
                shape = RoundedCornerShape(20.dp),
                color = Color.Black.copy(alpha = 0.72f),
            ) {
                Text(
                    text = "Торкайтесь для зміни кольору • Подвійний тап — завершити",
                    color = Color.White,
                    style = MaterialTheme.typography.labelMedium,
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp),
                )
            }
        }
    }

    if (showDialog) {
        ConfirmTestDialog(
            title = "Як виглядає екран?",
            body = "Чи були помітні биті пікселі, плями або засвіти?",
            onOk = { showDialog = false; onResult(true) },
            onIssue = { showDialog = false; onResult(false) },
            onResume = { showDialog = false },
            onExit = { showDialog = false; onCancel() },
        )
    }
}

@Composable
private fun SimpleTouchTestScreen(
    onResult: (Boolean) -> Unit,
    onCancel: () -> Unit,
) {
    val cols = 6
    val rows = 10
    val totalCells = cols * rows
    val touchedCells = remember { BooleanArray(totalCells) }
    var redrawTrigger by remember { mutableIntStateOf(0) }
    val strokes = remember { mutableStateListOf<List<Offset>>() }
    var activeStroke by remember { mutableStateOf<List<Offset>>(emptyList()) }
    var showHint by remember { mutableStateOf(true) }
    var showDialog by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        delay(2500)
        showHint = false
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF0B1220))
            .pointerInput(Unit) {
                detectTapGestures(
                    onDoubleTap = { showDialog = true },
                )
            }
            .pointerInput(Unit) {
                awaitEachGesture {
                    val down = awaitFirstDown(requireUnconsumed = false)
                    var points = listOf(down.position)
                    activeStroke = points

                    fun markCell(pos: Offset) {
                        val c = ((pos.x / size.width.coerceAtLeast(1)) * cols).toInt().coerceIn(0, cols - 1)
                        val r = ((pos.y / size.height.coerceAtLeast(1)) * rows).toInt().coerceIn(0, rows - 1)
                        val idx = r * cols + c
                        if (!touchedCells[idx]) {
                            touchedCells[idx] = true
                            redrawTrigger++
                        }
                    }
                    markCell(down.position)

                    while (true) {
                        val event = awaitPointerEvent()
                        val change = event.changes.firstOrNull() ?: break
                        if (!change.pressed) {
                            strokes.add(points)
                            activeStroke = emptyList()
                            break
                        }
                        points = points + change.position
                        activeStroke = points
                        markCell(change.position)
                        change.consume()
                    }
                }
            },
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            @Suppress("UNUSED_EXPRESSION")
            redrawTrigger
            val cellW = size.width / cols
            val cellH = size.height / rows

            for (r in 0 until rows) {
                for (c in 0 until cols) {
                    val idx = r * cols + c
                    val topLeft = Offset(c * cellW, r * cellH)
                    val cellSize = Size(cellW, cellH)
                    if (touchedCells[idx]) {
                        drawRect(
                            color = AccentLime.copy(alpha = 0.28f),
                            topLeft = topLeft,
                            size = cellSize,
                        )
                    }
                    drawRect(
                        color = Color.White.copy(alpha = 0.14f),
                        topLeft = topLeft,
                        size = cellSize,
                        style = Stroke(width = 1.dp.toPx()),
                    )
                }
            }

            fun drawStroke(pts: List<Offset>) {
                if (pts.size < 2) return
                val path = Path().apply {
                    moveTo(pts[0].x, pts[0].y)
                    for (i in 1 until pts.size) lineTo(pts[i].x, pts[i].y)
                }
                drawPath(
                    path = path,
                    color = AccentLime,
                    style = Stroke(
                        width = 4.dp.toPx(),
                        cap = StrokeCap.Round,
                        join = StrokeJoin.Round,
                    ),
                )
            }
            strokes.forEach(::drawStroke)
            drawStroke(activeStroke)
        }

        AnimatedVisibility(
            visible = showHint,
            enter = fadeIn(),
            exit = fadeOut(),
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .navigationBarsPadding()
                .padding(bottom = 32.dp),
        ) {
            Surface(
                shape = RoundedCornerShape(20.dp),
                color = Color.Black.copy(alpha = 0.78f),
            ) {
                Text(
                    text = "Проведіть пальцем по екрану • Подвійний тап — завершити",
                    color = Color.White,
                    style = MaterialTheme.typography.labelMedium,
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp),
                )
            }
        }
    }

    if (showDialog) {
        val covered = touchedCells.count { it }
        ConfirmTestDialog(
            title = "Перевірка сенсора ($covered/$totalCells)",
            body = "Чи реагував сенсор без пропусків у всіх зонах екрану?",
            onOk = { showDialog = false; onResult(true) },
            onIssue = { showDialog = false; onResult(false) },
            onResume = { showDialog = false },
            onExit = { showDialog = false; onCancel() },
        )
    }
}

@Composable
private fun SimpleSpeakerTestDialog(
    onResult: (Boolean) -> Unit,
    onDismiss: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var playingTarget by remember { mutableStateOf<String?>(null) }

    fun playTone(useEarpiece: Boolean) {
        if (playingTarget != null) return
        playingTarget = if (useEarpiece) "earpiece" else "main"
        scope.launch(Dispatchers.IO) {
            var track: AudioTrack? = null
            try {
                val sampleRate = 44100
                val durationSec = 1.2
                val numSamples = (sampleRate * durationSec).toInt()
                val buffer = ShortArray(numSamples)
                val freq = if (useEarpiece) 680.0 else 520.0
                for (i in 0 until numSamples) {
                    val sample = sin(2.0 * PI * freq * i / sampleRate)
                    buffer[i] = (sample * Short.MAX_VALUE * 0.45).toInt().toShort()
                }
                val usage = if (useEarpiece) AudioAttributes.USAGE_VOICE_COMMUNICATION else AudioAttributes.USAGE_MEDIA
                val contentType = if (useEarpiece) AudioAttributes.CONTENT_TYPE_SPEECH else AudioAttributes.CONTENT_TYPE_MUSIC

                track = AudioTrack.Builder()
                    .setAudioAttributes(
                        AudioAttributes.Builder()
                            .setUsage(usage)
                            .setContentType(contentType)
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
                delay(1300)
            } catch (_: Throwable) {
            } finally {
                runCatching { track?.stop() }
                runCatching { track?.release() }
                withContext(Dispatchers.Main) {
                    playingTarget = null
                }
            }
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = BgSurface,
        title = { Text("Перевірка динаміків", fontWeight = FontWeight.Bold, color = TextPrimary) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = "Натисніть по черзі та переконайтесь, що звук чистий без хрипів.",
                    style = MaterialTheme.typography.bodySmall,
                    color = TextSecondary,
                )
                Button(
                    onClick = { playTone(useEarpiece = false) },
                    modifier = Modifier.fillMaxWidth(),
                    enabled = playingTarget == null,
                    colors = ButtonDefaults.buttonColors(containerColor = AccentCobalt),
                    shape = RoundedCornerShape(10.dp),
                ) {
                    Icon(Icons.Rounded.Speaker, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text(
                        text = if (playingTarget == "main") "Відтворення..." else "Нижній (основний) динамік",
                        maxLines = 1,
                        softWrap = false,
                    )
                }
                OutlinedButton(
                    onClick = { playTone(useEarpiece = true) },
                    modifier = Modifier.fillMaxWidth(),
                    enabled = playingTarget == null,
                    shape = RoundedCornerShape(10.dp),
                ) {
                    Icon(Icons.Rounded.PhoneInTalk, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text(
                        text = if (playingTarget == "earpiece") "Відтворення..." else "Верхній (розмовний) динамік",
                        maxLines = 1,
                        softWrap = false,
                    )
                }
            }
        },
        confirmButton = {
            Button(
                onClick = { onResult(true) },
                colors = ButtonDefaults.buttonColors(containerColor = StatusPass),
            ) {
                Text("Звук чистий", maxLines = 1, softWrap = false)
            }
        },
        dismissButton = {
            TextButton(onClick = { onResult(false) }) {
                Text("Є проблема", color = StatusFail, maxLines = 1, softWrap = false)
            }
        },
    )
}

@Composable
private fun SimpleCameraTestScreen(
    onResult: (Boolean) -> Unit,
    onCancel: () -> Unit,
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    var hasPermission by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        )
    }
    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        hasPermission = granted
    }
    var useFront by remember { mutableStateOf(false) }
    var previewViewRef by remember { mutableStateOf<PreviewView?>(null) }
    var boundCameraProvider by remember { mutableStateOf<ProcessCameraProvider?>(null) }

    DisposableEffect(Unit) {
        onDispose {
            runCatching { boundCameraProvider?.unbindAll() }
        }
    }

    LaunchedEffect(hasPermission, useFront, previewViewRef) {
        val previewView = previewViewRef ?: return@LaunchedEffect
        if (!hasPermission) return@LaunchedEffect
        val cameraProviderFuture = ProcessCameraProvider.getInstance(context)
        cameraProviderFuture.addListener({
            runCatching {
                val provider = cameraProviderFuture.get()
                boundCameraProvider = provider
                val preview = Preview.Builder().build().also {
                    it.surfaceProvider = previewView.surfaceProvider
                }
                val selector = if (useFront) {
                    CameraSelector.DEFAULT_FRONT_CAMERA
                } else {
                    CameraSelector.DEFAULT_BACK_CAMERA
                }
                provider.unbindAll()
                provider.bindToLifecycle(lifecycleOwner, selector, preview)
            }
        }, ContextCompat.getMainExecutor(context))
    }

    LaunchedEffect(Unit) {
        if (!hasPermission) {
            permissionLauncher.launch(Manifest.permission.CAMERA)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black)
            .safeDrawingPadding(),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = if (useFront) "Фронтальна камера" else "Основна камера",
                color = Color.White,
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
            )
            IconButton(onClick = onCancel) {
                Icon(Icons.Rounded.Close, contentDescription = "Закрити", tint = Color.White)
            }
        }

        Box(
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f),
            contentAlignment = Alignment.Center,
        ) {
            if (!hasPermission) {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                    modifier = Modifier.padding(24.dp),
                ) {
                    Text(
                        text = "Потрібен дозвіл на камеру для перевірки зображення",
                        color = Color.White,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                    Button(
                        onClick = { permissionLauncher.launch(Manifest.permission.CAMERA) },
                        colors = ButtonDefaults.buttonColors(containerColor = AccentCobalt),
                    ) {
                        Text("Надати дозвіл", maxLines = 1, softWrap = false)
                    }
                }
            } else {
                AndroidView(
                    factory = { ctx ->
                        PreviewView(ctx).apply {
                            implementationMode = PreviewView.ImplementationMode.COMPATIBLE
                            previewViewRef = this
                        }
                    },
                    modifier = Modifier.fillMaxSize(),
                )
            }
        }

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(Color(0xFF0B1220))
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            OutlinedButton(
                onClick = { useFront = !useFront },
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp),
            ) {
                Icon(Icons.Rounded.Cameraswitch, contentDescription = null, tint = Color.White, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text(
                    text = if (useFront) "Перемкнути на основну" else "Перемкнути на фронтальну",
                    color = Color.White,
                    maxLines = 1,
                    softWrap = false,
                )
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                OutlinedButton(
                    onClick = { onResult(false) },
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(12.dp),
                ) {
                    Text("Є проблема", color = StatusFail, maxLines = 1, softWrap = false)
                }
                Button(
                    onClick = { onResult(true) },
                    modifier = Modifier.weight(1f),
                    colors = ButtonDefaults.buttonColors(containerColor = StatusPass),
                    shape = RoundedCornerShape(12.dp),
                ) {
                    Text("Камера працює", maxLines = 1, softWrap = false)
                }
            }
        }
    }
}

@Composable
private fun SimpleVibrationButtonsDialog(
    onResult: (Boolean) -> Unit,
    onDismiss: () -> Unit,
) {
    val context = LocalContext.current
    var volUpPressed by remember { mutableStateOf(false) }
    var volDownPressed by remember { mutableStateOf(false) }
    var vibrated by remember { mutableStateOf(false) }
    val focusRequester = remember { FocusRequester() }

    LaunchedEffect(Unit) {
        runCatching { focusRequester.requestFocus() }
    }

    fun triggerVibrate() {
        runCatching {
            val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val vm = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
                vm.defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
            }
            vibrator.vibrate(VibrationEffect.createOneShot(250, VibrationEffect.DEFAULT_AMPLITUDE))
            vibrated = true
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = BgSurface,
        title = { Text("Вібрація та кнопки", fontWeight = FontWeight.Bold, color = TextPrimary) },
        text = {
            Column(
                modifier = Modifier
                    .focusRequester(focusRequester)
                    .focusable()
                    .onKeyEvent { event ->
                        if (event.type == KeyEventType.KeyDown) {
                            when (event.nativeKeyEvent.keyCode) {
                                android.view.KeyEvent.KEYCODE_VOLUME_UP -> {
                                    volUpPressed = true
                                    true
                                }
                                android.view.KeyEvent.KEYCODE_VOLUME_DOWN -> {
                                    volDownPressed = true
                                    true
                                }
                                else -> false
                            }
                        } else false
                    },
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Button(
                    onClick = { triggerVibrate() },
                    modifier = Modifier.fillMaxWidth(),
                    colors = ButtonDefaults.buttonColors(containerColor = AccentCobalt),
                    shape = RoundedCornerShape(10.dp),
                ) {
                    Icon(Icons.Rounded.Vibration, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text(
                        text = if (vibrated) "Вібрувати ще раз" else "Перевірити вібрацію",
                        maxLines = 1,
                        softWrap = false,
                    )
                }

                Text(
                    text = "Натисніть фізичні кнопки гучності збоку:",
                    style = MaterialTheme.typography.bodySmall,
                    color = TextSecondary,
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    KeyBadge("Гучність +", volUpPressed, Modifier.weight(1f))
                    KeyBadge("Гучність -", volDownPressed, Modifier.weight(1f))
                }
            }
        },
        confirmButton = {
            Button(
                onClick = { onResult(true) },
                colors = ButtonDefaults.buttonColors(containerColor = StatusPass),
            ) {
                Text("Все працює", maxLines = 1, softWrap = false)
            }
        },
        dismissButton = {
            TextButton(onClick = { onResult(false) }) {
                Text("Є проблема", color = StatusFail, maxLines = 1, softWrap = false)
            }
        },
    )
}

@Composable
private fun KeyBadge(label: String, pressed: Boolean, modifier: Modifier = Modifier) {
    Surface(
        modifier = modifier.border(
            1.dp,
            if (pressed) StatusPass else BorderSubtle,
            RoundedCornerShape(10.dp),
        ),
        shape = RoundedCornerShape(10.dp),
        color = if (pressed) StatusPassBg else BgSecondary,
    ) {
        Text(
            text = if (pressed) "$label ✓" else label,
            color = if (pressed) StatusPass else TextSecondary,
            style = MaterialTheme.typography.labelMedium,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1,
            softWrap = false,
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
        )
    }
}

@Composable
private fun SimpleBatteryDialog(
    onResult: (Boolean) -> Unit,
    onDismiss: () -> Unit,
) {
    val context = LocalContext.current
    var levelPct by remember { mutableIntStateOf(0) }
    var isCharging by remember { mutableStateOf(false) }
    var tempStatus by remember { mutableStateOf("Норма") }

    DisposableEffect(context) {
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(ctx: Context?, intent: Intent?) {
                if (intent == null) return
                val level = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
                val scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, 100).coerceAtLeast(1)
                if (level >= 0) levelPct = (level * 100) / scale
                val status = intent.getIntExtra(BatteryManager.EXTRA_STATUS, -1)
                val plugged = intent.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0)
                isCharging = status == BatteryManager.BATTERY_STATUS_CHARGING ||
                    status == BatteryManager.BATTERY_STATUS_FULL ||
                    plugged > 0
                val tempTenths = intent.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 300)
                val tempC = tempTenths / 10f
                tempStatus = if (tempC > 43f) "Підвищена (${tempC.toInt()}°C)" else "Норма (${tempC.toInt()}°C)"
            }
        }
        val sticky = context.registerReceiver(receiver, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        receiver.onReceive(context, sticky)
        onDispose { runCatching { context.unregisterReceiver(receiver) } }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = BgSurface,
        title = { Text("Акумулятор та зарядка", fontWeight = FontWeight.Bold, color = TextPrimary) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = "Підключіть кабель зарядки, щоб перевірити реакцію порту.",
                    style = MaterialTheme.typography.bodySmall,
                    color = TextSecondary,
                )
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, BorderSubtle, RoundedCornerShape(12.dp)),
                    shape = RoundedCornerShape(12.dp),
                    color = BgSecondary,
                ) {
                    Column(
                        modifier = Modifier.padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("Поточний заряд", style = MaterialTheme.typography.bodySmall, color = TextSecondary)
                            Text("$levelPct%", fontWeight = FontWeight.Bold, color = TextPrimary)
                        }
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("Статус зарядки", style = MaterialTheme.typography.bodySmall, color = TextSecondary)
                            Text(
                                text = if (isCharging) "Заряджається" else "Від батареї",
                                fontWeight = FontWeight.Bold,
                                color = if (isCharging) StatusPass else TextPrimary,
                            )
                        }
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("Температура", style = MaterialTheme.typography.bodySmall, color = TextSecondary)
                            Text(tempStatus, fontWeight = FontWeight.SemiBold, color = TextPrimary)
                        }
                    }
                }
            }
        },
        confirmButton = {
            Button(
                onClick = { onResult(true) },
                colors = ButtonDefaults.buttonColors(containerColor = StatusPass),
            ) {
                Text("Заряджається ок", maxLines = 1, softWrap = false)
            }
        },
        dismissButton = {
            TextButton(onClick = { onResult(false) }) {
                Text("Є проблема", color = StatusFail, maxLines = 1, softWrap = false)
            }
        },
    )
}

@Composable
private fun ConfirmTestDialog(
    title: String,
    body: String,
    onOk: () -> Unit,
    onIssue: () -> Unit,
    onResume: () -> Unit,
    onExit: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onResume,
        containerColor = BgSurface,
        title = { Text(title, fontWeight = FontWeight.Bold, color = TextPrimary) },
        text = { Text(body, color = TextSecondary) },
        confirmButton = {
            Button(
                onClick = onOk,
                colors = ButtonDefaults.buttonColors(containerColor = StatusPass),
            ) {
                Text("Все ок", maxLines = 1, softWrap = false)
            }
        },
        dismissButton = {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                TextButton(onClick = onExit) {
                    Text("Вийти", color = TextSecondary, maxLines = 1, softWrap = false)
                }
                TextButton(onClick = onIssue) {
                    Text("Є проблема", color = StatusFail, maxLines = 1, softWrap = false)
                }
            }
        },
    )
}
