package com.vvcrm.lifeos.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import com.vvcrm.lifeos.ui.theme.LocalRhythmDarkTheme
import com.vvcrm.lifeos.ui.theme.Rhythm
import com.vvcrm.lifeos.ui.theme.RhythmSection

@Composable
internal fun RhythmAction(
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    section: RhythmSection = RhythmSection.Finance,
    enabled: Boolean = true,
    secondary: Boolean = false,
) {
    val target = modifier.heightIn(min = Rhythm.minimumTarget)
    val shape = MaterialTheme.shapes.small
    if (secondary) {
        val dark = LocalRhythmDarkTheme.current
        val container = if (dark) section.darkAccent.copy(alpha = 0.14f)
            .compositeOver(MaterialTheme.colorScheme.surface) else section.tint
        FilledTonalButton(
            onClick = onClick,
            modifier = target,
            enabled = enabled,
            shape = shape,
            colors = ButtonDefaults.filledTonalButtonColors(
                containerColor = container,
                contentColor = if (dark) section.darkAccent else section.accent,
            ),
        ) { Text(label) }
    } else {
        Button(
            onClick = onClick,
            modifier = target,
            enabled = enabled,
            shape = shape,
            colors = ButtonDefaults.buttonColors(
                containerColor = section.accent,
                contentColor = Rhythm.onAccent,
            ),
        ) { Text(label) }
    }
}

@Composable
internal fun RhythmSummary(
    section: RhythmSection,
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit,
) {
    Surface(
        modifier = modifier.fillMaxWidth(),
        color = section.accent,
        contentColor = Rhythm.onAccent,
        shape = androidx.compose.foundation.shape.RoundedCornerShape(androidx.compose.ui.unit.Dp(18f)),
    ) {
        Column(
            modifier = Modifier.padding(Rhythm.spaceLg),
            verticalArrangement = Arrangement.spacedBy(Rhythm.spaceSm),
            content = content,
        )
    }
}

@Composable
internal fun RhythmNotice(message: String, error: Boolean, modifier: Modifier = Modifier) {
    val colors = MaterialTheme.colorScheme
    Surface(
        modifier = modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite },
        color = if (error) colors.errorContainer else colors.surfaceVariant,
        contentColor = if (error) colors.onErrorContainer else colors.onSurfaceVariant,
        shape = MaterialTheme.shapes.small,
    ) {
        Text(message, Modifier.padding(Rhythm.spaceMd), style = MaterialTheme.typography.bodyMedium)
    }
}
