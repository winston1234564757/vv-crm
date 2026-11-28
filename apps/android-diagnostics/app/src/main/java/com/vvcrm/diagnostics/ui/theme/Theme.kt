package com.vvcrm.diagnostics.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

// MobiMarket / VV CRM Brand System (src/app/globals.css + MOBIMARKET_AI_DESIGN_PROMPT.md)
val BgPrimary = Color(0xFFF6F8FC)       // --mm-bg (Ice Blue)
val BgSurface = Color(0xFFFFFFFF)       // --mm-surface (Pure White)
val BgSecondary = Color(0xFFEDF1FA)     // --mm-shell (Soft Ice-Blue Shell)
val BgHover = Color(0xFFEEF3FF)         // --mm-blue-tint
val BorderSubtle = Color(0xFFDDE4F0)    // --mm-border
val BorderStrong = Color(0xFFC5D1E5)    // --color-border-strong

val TextPrimary = Color(0xFF0B1220)     // --mm-ink (Midnight Navy)
val TextSecondary = Color(0xFF475569)   // --mm-muted
val TextFaint = Color(0xFF64748B)       // --color-faint

// Primary Accent: Electric Cobalt Blue + Electric Lime
val AccentCobalt = Color(0xFF1338BE)    // --mm-blue
val AccentCobaltVivid = Color(0xFF0B5FFF)
val AccentCobaltSubtle = Color(0x171338BE)
val AccentLime = Color(0xFF93C901)      // --mm-lime
val AccentLimeTint = Color(0xFFF1F8DC)  // --mm-lime-tint

// Backward-compatible aliases pointing to Cobalt Blue
val AccentTeal = AccentCobalt
val AccentTealHover = AccentCobaltVivid
val AccentTealSubtle = AccentCobaltSubtle
val AccentTealInk = AccentCobalt

// Inverse Surface (Deep Cobalt Navy Slab + Electric Lime telemetry)
val InverseSurface = Color(0xFF0B1D6B)  // --color-inverse-surface
val InverseElevated = Color(0xFF122B8A) // --color-inverse-elevated
val InverseBorder = Color(0x24FFFFFF)   // --color-inverse-border
val InverseInk = Color(0xFFFFFFFF)      // --color-inverse-ink
val InverseMuted = Color(0xFFC7D6FA)    // --color-inverse-muted
val AccentOnInverse = Color(0xFF93C901) // --color-accent-on-inverse (Electric Lime)

// Semantic Colors
val StatusPass = Color(0xFF16A34A)
val StatusPassBg = Color(0x1F16A34A)
val StatusFail = Color(0xFFDC2626)
val StatusFailBg = Color(0x1FDC2626)
val StatusWarn = Color(0xFFD97706)
val StatusWarnBg = Color(0x24D97706)
val StatusInfo = Color(0xFF0B5FFF)
val StatusNeutral = Color(0xFF64748B)
val StatusNeutralBg = Color(0x1464748B)

private val LightColorScheme = lightColorScheme(
    primary = AccentCobalt,
    onPrimary = Color.White,
    secondary = AccentLime,
    onSecondary = TextPrimary,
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
