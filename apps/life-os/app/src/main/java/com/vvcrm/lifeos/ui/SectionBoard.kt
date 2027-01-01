package com.vvcrm.lifeos.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.ui.theme.LocalRhythmDarkTheme
import com.vvcrm.lifeos.ui.theme.RhythmSection

internal data class SectionStat(val label: String, val value: String, val open: (() -> Unit)? = null)

private fun Modifier.destination(open: (() -> Unit)?) =
    if (open == null) this else clickable(role = Role.Button, onClick = open)

@Composable
internal fun SectionLead(section: RhythmSection, label: String, title: String, open: (() -> Unit)? = null) {
    val dark = LocalRhythmDarkTheme.current
    val accent = if (dark) section.darkAccent else section.accent
    val tint = if (dark) accent.copy(alpha = .14f).compositeOver(MaterialTheme.colorScheme.surface) else section.tint
    Surface(shape = RoundedCornerShape(18.dp), color = tint, modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.destination(open).padding(16.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
            Text(label, color = accent, style = MaterialTheme.typography.labelLarge)
            Text(title, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface)
        }
    }
}

@Composable
private fun StatTile(stat: SectionStat, modifier: Modifier) {
    val colors = MaterialTheme.colorScheme
    Surface(modifier, shape = RoundedCornerShape(18.dp), color = colors.surface,
        border = BorderStroke(1.dp, colors.outlineVariant)) {
        Column(Modifier.destination(stat.open).padding(13.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
            Text(stat.label, style = MaterialTheme.typography.labelLarge,
                color = colors.onSurfaceVariant)
            Text(stat.value, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        }
    }
}

@Composable
internal fun SectionStats(first: SectionStat, second: SectionStat) {
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        if (maxWidth < (270 * LocalDensity.current.fontScale).dp) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                StatTile(first, Modifier.fillMaxWidth())
                StatTile(second, Modifier.fillMaxWidth())
            }
        } else {
            Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                StatTile(first, Modifier.weight(1f).fillMaxHeight())
                StatTile(second, Modifier.weight(1f).fillMaxHeight())
            }
        }
    }
}

@Composable
internal fun SectionBoard(
    section: RhythmSection, label: String, title: String, first: SectionStat, second: SectionStat,
    open: (() -> Unit)? = null,
) {
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        if (maxWidth >= 640.dp && LocalDensity.current.fontScale <= 1.2f) {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Box(Modifier.weight(1f)) { SectionLead(section, label, title, open) }
                Box(Modifier.weight(1f)) { SectionStats(first, second) }
            }
        } else {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                SectionLead(section, label, title, open)
                SectionStats(first, second)
            }
        }
    }
}
