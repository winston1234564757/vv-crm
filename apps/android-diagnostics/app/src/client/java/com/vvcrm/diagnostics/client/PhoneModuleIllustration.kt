package com.vvcrm.diagnostics.client

import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vvcrm.diagnostics.ui.theme.*

@Composable
fun PhoneModuleIllustrationCard(
    repairSummary: RepairSummaryDto,
    deviceTitle: String,
) {
    val modules = repairSummary.replacedModules
    var selectedIdx by remember(modules) { mutableIntStateOf(0) }
    val activeModule = modules.getOrNull(selectedIdx)
    val highlightedNode = activeModule?.node ?: "other"

    val infiniteTransition = rememberInfiniteTransition(label = "module_pulse")
    val pulseAlpha by infiniteTransition.animateFloat(
        initialValue = 0.35f,
        targetValue = 0.95f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 1200),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "pulse_alpha",
    )

    Box(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(24.dp))
            .background(
                Brush.linearGradient(
                    colors = listOf(Color(0xFF071347), InverseSurface, Color(0xFF102E99)),
                    start = Offset(0f, 0f),
                    end = Offset(800f, 600f),
                )
            )
            .border(1.dp, InverseBorder, RoundedCornerShape(24.dp))
            .padding(18.dp),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
            // Header Row
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Surface(shape = RoundedCornerShape(20.dp), color = AccentLime) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Build,
                            contentDescription = null,
                            tint = TextPrimary,
                            modifier = Modifier.size(13.dp),
                        )
                        Text(
                            text = "КАРТА ВІДНОВЛЕННЯ",
                            color = TextPrimary,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.ExtraBold,
                            maxLines = 1,
                            softWrap = false,
                        )
                    }
                }

                if (!repairSummary.trackingToken.isNullOrBlank()) {
                    Text(
                        text = "Квитанція #${repairSummary.trackingToken}",
                        color = InverseMuted,
                        fontFamily = FontFamily.Monospace,
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.SemiBold,
                    )
                }
            }

            // Blueprint Phone Illustration + Module Details
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(14.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                PhoneSchematicBlueprint(
                    highlightedNode = highlightedNode,
                    pulseAlpha = pulseAlpha,
                    modifier = Modifier
                        .width(106.dp)
                        .height(196.dp),
                )

                Column(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    if (activeModule != null) {
                        Surface(
                            shape = RoundedCornerShape(16.dp),
                            color = Color.White.copy(alpha = 0.09f),
                            modifier = Modifier.border(
                                width = 1.dp,
                                color = AccentLime.copy(alpha = 0.55f),
                                shape = RoundedCornerShape(16.dp),
                            ),
                        ) {
                            Column(
                                modifier = Modifier.padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(8.dp)
                                            .clip(CircleShape)
                                            .background(AccentLime)
                                    )
                                    Text(
                                        text = activeModule.nodeLabel.uppercase(),
                                        color = AccentLime,
                                        fontSize = 10.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }

                                Text(
                                    text = activeModule.name,
                                    color = InverseInk,
                                    style = MaterialTheme.typography.titleSmall,
                                    fontWeight = FontWeight.Bold,
                                    lineHeight = 19.sp,
                                )

                                Row(
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    if (!activeModule.originType.isNullOrBlank()) {
                                        Surface(
                                            shape = RoundedCornerShape(6.dp),
                                            color = AccentLime.copy(alpha = 0.18f),
                                        ) {
                                            Text(
                                                text = activeModule.originType,
                                                color = AccentLime,
                                                fontSize = 10.sp,
                                                fontWeight = FontWeight.Bold,
                                                modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp),
                                                maxLines = 1,
                                                softWrap = false,
                                            )
                                        }
                                    }
                                    if (activeModule.quantity > 1) {
                                        Text(
                                            text = "×${activeModule.quantity}",
                                            color = InverseMuted,
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.Bold,
                                        )
                                    }
                                }
                            }
                        }
                    } else {
                        Surface(
                            shape = RoundedCornerShape(16.dp),
                            color = Color.White.copy(alpha = 0.08f),
                        ) {
                            Column(
                                modifier = Modifier.padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                Text(
                                    text = "Сервісне обслуговування",
                                    color = AccentLime,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                )
                                Text(
                                    text = repairSummary.issue.ifBlank { "Профілактика та налаштування $deviceTitle" },
                                    color = InverseInk,
                                    style = MaterialTheme.typography.bodySmall,
                                )
                            }
                        }
                    }

                    if (!repairSummary.diagnosisResult.isNullOrBlank()) {
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                text = "Коментар майстра",
                                color = InverseMuted,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.SemiBold,
                            )
                            Text(
                                text = repairSummary.diagnosisResult,
                                color = InverseInk.copy(alpha = 0.9f),
                                style = MaterialTheme.typography.bodySmall,
                                maxLines = 3,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    } else if (repairSummary.issue.isNotBlank() && activeModule != null) {
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                text = "Звернення",
                                color = InverseMuted,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.SemiBold,
                            )
                            Text(
                                text = repairSummary.issue,
                                color = InverseInk.copy(alpha = 0.85f),
                                style = MaterialTheme.typography.bodySmall,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                }
            }

            // Switcher chips when more than 1 module was replaced
            if (modules.size > 1) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    modules.forEachIndexed { idx, mod ->
                        val selected = idx == selectedIdx
                        Surface(
                            modifier = Modifier
                                .clip(RoundedCornerShape(12.dp))
                                .clickable { selectedIdx = idx },
                            shape = RoundedCornerShape(12.dp),
                            color = if (selected) AccentLime else Color.White.copy(alpha = 0.1f),
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(5.dp),
                            ) {
                                Icon(
                                    imageVector = iconForNode(mod.node),
                                    contentDescription = null,
                                    tint = if (selected) TextPrimary else InverseInk,
                                    modifier = Modifier.size(14.dp),
                                )
                                Text(
                                    text = mod.nodeLabel,
                                    color = if (selected) TextPrimary else InverseInk,
                                    fontSize = 11.sp,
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
}

@Composable
private fun PhoneSchematicBlueprint(
    highlightedNode: String,
    pulseAlpha: Float,
    modifier: Modifier = Modifier,
) {
    Canvas(modifier = modifier) {
        val w = size.width
        val h = size.height
        val pad = 4.dp.toPx()
        val bodyLeft = pad
        val bodyTop = pad
        val bodyW = w - pad * 2
        val bodyH = h - pad * 2
        val bodyRadius = CornerRadius(18.dp.toPx(), 18.dp.toPx())

        // Ambient glow behind phone
        drawRoundRect(
            color = AccentCobalt.copy(alpha = 0.28f),
            topLeft = Offset(0f, 0f),
            size = Size(w, h),
            cornerRadius = CornerRadius(22.dp.toPx(), 22.dp.toPx()),
        )

        // Chassis body
        drawRoundRect(
            color = Color(0xFF06113E),
            topLeft = Offset(bodyLeft, bodyTop),
            size = Size(bodyW, bodyH),
            cornerRadius = bodyRadius,
        )

        val isBackGlass = highlightedNode == "back_glass"
        val isSoftware = highlightedNode == "software"
        val isOther = highlightedNode == "other"
        drawRoundRect(
            color = if (isBackGlass) AccentLime.copy(alpha = pulseAlpha) else Color.White.copy(alpha = 0.32f),
            topLeft = Offset(bodyLeft, bodyTop),
            size = Size(bodyW, bodyH),
            cornerRadius = bodyRadius,
            style = Stroke(width = if (isBackGlass) 2.5.dp.toPx() else 1.5.dp.toPx()),
        )

        // Side buttons
        drawLine(
            color = Color.White.copy(alpha = 0.35f),
            start = Offset(bodyLeft - 2.dp.toPx(), bodyTop + bodyH * 0.24f),
            end = Offset(bodyLeft - 2.dp.toPx(), bodyTop + bodyH * 0.34f),
            strokeWidth = 2.dp.toPx(),
        )
        drawLine(
            color = Color.White.copy(alpha = 0.35f),
            start = Offset(bodyLeft + bodyW + 2.dp.toPx(), bodyTop + bodyH * 0.28f),
            end = Offset(bodyLeft + bodyW + 2.dp.toPx(), bodyTop + bodyH * 0.40f),
            strokeWidth = 2.dp.toPx(),
        )

        // Inner display zone
        val scrPad = 6.dp.toPx()
        val scrLeft = bodyLeft + scrPad
        val scrTop = bodyTop + scrPad
        val scrW = bodyW - scrPad * 2
        val scrH = bodyH - scrPad * 2
        val scrRadius = CornerRadius(13.dp.toPx(), 13.dp.toPx())
        val isDisplay = highlightedNode == "display"

        drawRoundRect(
            color = if (isDisplay) AccentLime.copy(alpha = 0.22f * pulseAlpha) else Color.White.copy(alpha = 0.04f),
            topLeft = Offset(scrLeft, scrTop),
            size = Size(scrW, scrH),
            cornerRadius = scrRadius,
        )
        drawRoundRect(
            color = if (isDisplay) AccentLime.copy(alpha = pulseAlpha) else Color.White.copy(alpha = 0.16f),
            topLeft = Offset(scrLeft, scrTop),
            size = Size(scrW, scrH),
            cornerRadius = scrRadius,
            style = Stroke(width = if (isDisplay) 2.dp.toPx() else 1.dp.toPx()),
        )

        // Blueprint grid lines on screen
        for (i in 1..4) {
            val y = scrTop + scrH * (i / 5f)
            drawLine(
                color = Color.White.copy(alpha = if (isDisplay) 0.15f else 0.06f),
                start = Offset(scrLeft + 6.dp.toPx(), y),
                end = Offset(scrLeft + scrW - 6.dp.toPx(), y),
                strokeWidth = 0.8.dp.toPx(),
                pathEffect = PathEffect.dashPathEffect(floatArrayOf(6f, 6f)),
            )
        }

        // Camera island (top-left)
        val camCenter = Offset(scrLeft + scrW * 0.27f, scrTop + scrH * 0.14f)
        val camBoxSize = Size(scrW * 0.36f, scrH * 0.17f)
        val isCamera = highlightedNode == "camera"
        drawRoundRect(
            color = if (isCamera) AccentLime.copy(alpha = 0.32f * pulseAlpha) else Color.White.copy(alpha = 0.08f),
            topLeft = Offset(scrLeft + 6.dp.toPx(), scrTop + 14.dp.toPx()),
            size = camBoxSize,
            cornerRadius = CornerRadius(8.dp.toPx(), 8.dp.toPx()),
        )
        drawRoundRect(
            color = if (isCamera) AccentLime.copy(alpha = pulseAlpha) else Color.White.copy(alpha = 0.25f),
            topLeft = Offset(scrLeft + 6.dp.toPx(), scrTop + 14.dp.toPx()),
            size = camBoxSize,
            cornerRadius = CornerRadius(8.dp.toPx(), 8.dp.toPx()),
            style = Stroke(width = if (isCamera) 1.8.dp.toPx() else 1.dp.toPx()),
        )
        drawCircle(
            color = if (isCamera) AccentLime else Color.White.copy(alpha = 0.4f),
            radius = 4.dp.toPx(),
            center = Offset(camCenter.x - 2.dp.toPx(), scrTop + 23.dp.toPx()),
            style = Stroke(width = 1.5.dp.toPx()),
        )

        // Top speaker / Dynamic notch
        val isSpeaker = highlightedNode == "speaker"
        drawRoundRect(
            color = if (isSpeaker) AccentLime.copy(alpha = pulseAlpha) else Color.White.copy(alpha = 0.32f),
            topLeft = Offset(scrLeft + scrW * 0.34f, scrTop + 5.dp.toPx()),
            size = Size(scrW * 0.32f, 4.dp.toPx()),
            cornerRadius = CornerRadius(2.dp.toPx(), 2.dp.toPx()),
        )

        // Logic board (top right)
        val isBoard = highlightedNode == "board"
        val boardTopLeft = Offset(scrLeft + scrW * 0.50f, scrTop + scrH * 0.10f)
        val boardSize = Size(scrW * 0.42f, scrH * 0.25f)
        drawRoundRect(
            color = if (isBoard) AccentLime.copy(alpha = 0.32f * pulseAlpha) else Color.White.copy(alpha = 0.07f),
            topLeft = boardTopLeft,
            size = boardSize,
            cornerRadius = CornerRadius(6.dp.toPx(), 6.dp.toPx()),
        )
        drawRoundRect(
            color = if (isBoard) AccentLime.copy(alpha = pulseAlpha) else Color.White.copy(alpha = 0.22f),
            topLeft = boardTopLeft,
            size = boardSize,
            cornerRadius = CornerRadius(6.dp.toPx(), 6.dp.toPx()),
            style = Stroke(width = if (isBoard) 1.8.dp.toPx() else 1.dp.toPx()),
        )

        // Battery cell (center-left/full middle)
        val isBattery = highlightedNode == "battery"
        val batTopLeft = Offset(scrLeft + scrW * 0.14f, scrTop + scrH * 0.39f)
        val batSize = Size(scrW * 0.72f, scrH * 0.41f)
        drawRoundRect(
            color = if (isBattery) AccentLime.copy(alpha = 0.30f * pulseAlpha) else Color.White.copy(alpha = 0.07f),
            topLeft = batTopLeft,
            size = batSize,
            cornerRadius = CornerRadius(9.dp.toPx(), 9.dp.toPx()),
        )
        drawRoundRect(
            color = if (isBattery) AccentLime.copy(alpha = pulseAlpha) else Color.White.copy(alpha = 0.24f),
            topLeft = batTopLeft,
            size = batSize,
            cornerRadius = CornerRadius(9.dp.toPx(), 9.dp.toPx()),
            style = Stroke(width = if (isBattery) 2.dp.toPx() else 1.dp.toPx()),
        )
        // Battery inner bars
        drawLine(
            color = if (isBattery) AccentLime.copy(alpha = pulseAlpha) else Color.White.copy(alpha = 0.18f),
            start = Offset(batTopLeft.x + batSize.width * 0.25f, batTopLeft.y + batSize.height * 0.5f),
            end = Offset(batTopLeft.x + batSize.width * 0.75f, batTopLeft.y + batSize.height * 0.5f),
            strokeWidth = 2.dp.toPx(),
        )

        // Charging port & bottom flex
        val isPort = highlightedNode == "charging_port"
        val portTopLeft = Offset(scrLeft + scrW * 0.30f, scrTop + scrH * 0.86f)
        val portSize = Size(scrW * 0.40f, scrH * 0.10f)
        drawRoundRect(
            color = if (isPort) AccentLime.copy(alpha = 0.38f * pulseAlpha) else Color.White.copy(alpha = 0.09f),
            topLeft = portTopLeft,
            size = portSize,
            cornerRadius = CornerRadius(5.dp.toPx(), 5.dp.toPx()),
        )
        drawRoundRect(
            color = if (isPort) AccentLime.copy(alpha = pulseAlpha) else Color.White.copy(alpha = 0.28f),
            topLeft = portTopLeft,
            size = portSize,
            cornerRadius = CornerRadius(5.dp.toPx(), 5.dp.toPx()),
            style = Stroke(width = if (isPort) 2.dp.toPx() else 1.dp.toPx()),
        )

        // Software / Firmware overlay card in center of schematic
        if (isSoftware) {
            val swLeft = scrLeft + scrW * 0.12f
            val swTop = scrTop + scrH * 0.34f
            val swW = scrW * 0.76f
            val swH = scrH * 0.30f
            drawRoundRect(
                color = Color(0xFF071347).copy(alpha = 0.94f),
                topLeft = Offset(swLeft, swTop),
                size = Size(swW, swH),
                cornerRadius = CornerRadius(10.dp.toPx(), 10.dp.toPx()),
            )
            drawRoundRect(
                color = AccentLime.copy(alpha = pulseAlpha),
                topLeft = Offset(swLeft, swTop),
                size = Size(swW, swH),
                cornerRadius = CornerRadius(10.dp.toPx(), 10.dp.toPx()),
                style = Stroke(width = 2.dp.toPx()),
            )
            // Firmware progress bar inside software box
            drawRoundRect(
                color = AccentLime.copy(alpha = 0.25f),
                topLeft = Offset(swLeft + swW * 0.16f, swTop + swH * 0.65f),
                size = Size(swW * 0.68f, 4.dp.toPx()),
                cornerRadius = CornerRadius(2.dp.toPx(), 2.dp.toPx()),
            )
            drawRoundRect(
                color = AccentLime,
                topLeft = Offset(swLeft + swW * 0.16f, swTop + swH * 0.65f),
                size = Size(swW * 0.50f, 4.dp.toPx()),
                cornerRadius = CornerRadius(2.dp.toPx(), 2.dp.toPx()),
            )
        }

        // Highlighted center beacon
        val beaconCenter = when (highlightedNode) {
            "display" -> Offset(scrLeft + scrW * 0.5f, scrTop + scrH * 0.52f)
            "battery" -> Offset(batTopLeft.x + batSize.width * 0.5f, batTopLeft.y + batSize.height * 0.35f)
            "charging_port" -> Offset(portTopLeft.x + portSize.width * 0.5f, portTopLeft.y + portSize.height * 0.5f)
            "camera" -> Offset(scrLeft + 6.dp.toPx() + camBoxSize.width * 0.5f, scrTop + 14.dp.toPx() + camBoxSize.height * 0.5f)
            "board" -> Offset(boardTopLeft.x + boardSize.width * 0.5f, boardTopLeft.y + boardSize.height * 0.5f)
            "speaker" -> Offset(scrLeft + scrW * 0.5f, scrTop + 7.dp.toPx())
            "software" -> Offset(scrLeft + scrW * 0.5f, scrTop + scrH * 0.46f)
            "other" -> Offset(scrLeft + scrW * 0.5f, scrTop + scrH * 0.50f)
            else -> Offset(bodyLeft + bodyW * 0.85f, bodyTop + bodyH * 0.25f)
        }
        drawCircle(
            color = AccentLime.copy(alpha = (if (isOther || isSoftware) 0.28f else 0.32f) * pulseAlpha),
            radius = 12.dp.toPx(),
            center = beaconCenter,
        )
        drawCircle(
            color = AccentLime,
            radius = 4.5.dp.toPx(),
            center = beaconCenter,
        )
    }
}

private fun iconForNode(node: String): ImageVector {
    return when (node) {
        "display" -> Icons.Rounded.Smartphone
        "battery" -> Icons.Rounded.BatteryChargingFull
        "charging_port" -> Icons.Rounded.Usb
        "camera" -> Icons.Rounded.PhotoCamera
        "speaker" -> Icons.Rounded.VolumeUp
        "board" -> Icons.Rounded.Memory
        "back_glass" -> Icons.Rounded.Shield
        "software" -> Icons.Rounded.Security
        else -> Icons.Rounded.Build
    }
}
