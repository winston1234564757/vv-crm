package com.vvcrm.lifeos.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

private val LightColors = lightColorScheme(
    primary = Rhythm.focus,
    onPrimary = Rhythm.onAccent,
    primaryContainer = RhythmSection.Finance.tint,
    onPrimaryContainer = RhythmSection.Finance.accent,
    secondary = RhythmSection.Settings.accent,
    onSecondary = Rhythm.onAccent,
    secondaryContainer = RhythmSection.Settings.tint,
    onSecondaryContainer = RhythmSection.Settings.accent,
    surfaceContainer = Rhythm.surface,
    surfaceContainerLow = Rhythm.surface,
    surfaceContainerHigh = Rhythm.surfaceMuted,
    surfaceContainerHighest = Rhythm.surfaceMuted,
    surfaceVariant = Rhythm.surfaceMuted,
    surfaceTint = Color.Transparent,
    outline = Rhythm.controlBorder,
    outlineVariant = Rhythm.separator,
    background = Rhythm.canvas,
    surface = Rhythm.surface,
    onBackground = Rhythm.text,
    onSurface = Rhythm.text,
    onSurfaceVariant = Rhythm.textMuted,
    error = Rhythm.error,
    onError = Rhythm.onAccent,
    tertiaryContainer = Color(0xFFFFF3CD),
    onTertiaryContainer = Color(0xFF5C4400),
)

internal val LocalRhythmDarkTheme = staticCompositionLocalOf { false }

private val DarkColors = darkColorScheme(
    primary = Color(0xFF8AA4FF),
    onPrimary = Color(0xFF071238),
    secondary = Color(0xFF7DB0FF),
    background = Color(0xFF0B1220),
    surface = Color(0xFF121B2E),
    onBackground = Color(0xFFE6ECF7),
    onSurface = Color(0xFFE6ECF7),
    onSurfaceVariant = Color(0xFFAFC0DA),
    error = Color(0xFFFF8A80),
    tertiaryContainer = Color(0xFF3A2F00),
    onTertiaryContainer = Color(0xFFFFE08A),
)

@Composable
fun LifeOsTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    CompositionLocalProvider(LocalRhythmDarkTheme provides darkTheme) {
        MaterialTheme(
            colorScheme = if (darkTheme) DarkColors else LightColors,
            typography = rhythmTypography,
            shapes = rhythmShapes,
            content = content,
        )
    }
}
