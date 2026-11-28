package com.vvcrm.diagnostics.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

// VV CRM v3 Design System ("Warm workshop, cool tool" - DESIGN.md)
val BgPrimary = Color(0xFFF8FAFC)
val BgSurface = Color(0xFFFFFFFF)
val BgSecondary = Color(0xFFF3F5F8)
val BgHover = Color(0xFFF1F4F8)
val BorderSubtle = Color(0xFFE5E9F0)
val BorderStrong = Color(0xFFD5DCE6)

val TextPrimary = Color(0xFF1F2733)
val TextSecondary = Color(0xFF647084)
val TextFaint = Color(0xFF8390A3)

// Single Teal Accent
val AccentTeal = Color(0xFF0E7C86)
val AccentTealHover = Color(0xFF0B666E)
val AccentTealSubtle = Color(0x1F0E7C86)
val AccentTealInk = Color(0xFF0B5E65)

// Inverse Surface (single dark KPI plate per screen)
val InverseSurface = Color(0xFF1F2733)
val InverseElevated = Color(0xFF2A3444)
val InverseBorder = Color(0xFF394558)
val InverseInk = Color(0xFFF8FAFC)
val InverseMuted = Color(0xFF94A3B8)
val AccentOnInverse = Color(0xFF2DD4BF)

// Semantic Colors
val StatusPass = Color(0xFF16A34A)
val StatusPassBg = Color(0x1716A34A)
val StatusFail = Color(0xFFDC2626)
val StatusFailBg = Color(0x17DC2626)
val StatusWarn = Color(0xFFD97706)
val StatusWarnBg = Color(0x17D97706)
val StatusInfo = Color(0xFF2563EB)
val StatusNeutral = Color(0xFF64748B)
val StatusNeutralBg = Color(0x1464748B)

private val LightColorScheme = lightColorScheme(
    primary = AccentTeal,
    onPrimary = Color.White,
    secondary = AccentTealInk,
    onSecondary = Color.White,
    background = BgPrimary,
    onBackground = TextPrimary,
    surface = BgSurface,
    onSurface = TextPrimary,
    surfaceVariant = BgSecondary,
    onSurfaceVariant = TextSecondary,
    error = StatusFail,
    onError = Color.White,
    outline = BorderSubtle
)

@Composable
fun VVDiagnosticsTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = LightColorScheme,
        content = content
    )
}
