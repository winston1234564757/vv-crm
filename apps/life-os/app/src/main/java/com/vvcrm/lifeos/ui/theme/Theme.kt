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
    primary = Rhythm.obsidian,
    onPrimary = Rhythm.onAccent,
    primaryContainer = Rhythm.plaqueFinance,
    onPrimaryContainer = Rhythm.obsidian,
    secondary = Rhythm.focus,
    onSecondary = Rhythm.onAccent,
    secondaryContainer = Rhythm.surfaceMuted,
    onSecondaryContainer = Rhythm.obsidian,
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
    errorContainer = Color(0xFFFEE2E2),
    onErrorContainer = Rhythm.error,
    tertiaryContainer = Rhythm.plaqueShop,
    onTertiaryContainer = Rhythm.obsidian,
)

internal val LocalRhythmDarkTheme = staticCompositionLocalOf { false }

private val DarkColors = darkColorScheme(
    primary = Color(0xFFFCFCFA),
    onPrimary = Color(0xFF141518),
    primaryContainer = Color(0xFF282B33),
    onPrimaryContainer = Color(0xFFFCFCFA),
    secondary = Color(0xFF9DB5FF),
    onSecondary = Color(0xFF141518),
    secondaryContainer = Color(0xFF252830),
    onSecondaryContainer = Color(0xFFFCFCFA),
    background = Color(0xFF111215),
    surface = Color(0xFF1B1D22),
    surfaceContainer = Color(0xFF1B1D22),
    surfaceContainerLow = Color(0xFF16181D),
    surfaceContainerHigh = Color(0xFF23262E),
    surfaceContainerHighest = Color(0xFF2B2F39),
    surfaceVariant = Color(0xFF252830),
    surfaceTint = Color.Transparent,
    onBackground = Color(0xFFFCFCFA),
    onSurface = Color(0xFFFCFCFA),
    onSurfaceVariant = Color(0xFFA7ACB6),
    outline = Color(0xFF3A3E47),
    outlineVariant = Color(0xFF2A2D35),
    error = Color(0xFFFF8A80),
    onError = Color(0xFF2B0B0E),
    errorContainer = Color(0xFF4A181F),
    onErrorContainer = Color(0xFFFFD6D2),
    tertiaryContainer = Color(0xFF3A2F15),
    onTertiaryContainer = Color(0xFFFFDF91),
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
