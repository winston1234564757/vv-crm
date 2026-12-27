package com.vvcrm.lifeos.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val LightColors = lightColorScheme(
    primary = Color(0xFF125BE4),
    primaryContainer = Color(0xFFE5EFFF),
    onPrimaryContainer = Color(0xFF094CC6),
    secondaryContainer = Color(0xFFE3EEFF),
    onSecondaryContainer = Color(0xFF154DBB),
    surfaceContainer = Color.White,
    surfaceContainerLow = Color.White,
    surfaceContainerHigh = Color.White,
    surfaceContainerHighest = Color.White,
    surfaceVariant = Color(0xFFEBF1FC),
    surfaceTint = Color.Transparent,
    outline = Color(0xFFA9BBD4),
    outlineVariant = Color(0xFFE0E9F7),
    onPrimary = Color.White,
    secondary = Color(0xFF0B5FFF),
    background = Color(0xFFF6F8FC),
    surface = Color.White,
    onBackground = Color(0xFF0B1220),
    onSurface = Color(0xFF0B1220),
    onSurfaceVariant = Color(0xFF475569),
    error = Color(0xFFB42318),
    tertiaryContainer = Color(0xFFFFF3CD),
    onTertiaryContainer = Color(0xFF5C4400),
)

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
    MaterialTheme(
        colorScheme = if (darkTheme) DarkColors else LightColors,
        content = content,
    )
}
