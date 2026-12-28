package com.vvcrm.lifeos.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vvcrm.lifeos.R

internal enum class RhythmSection(val accent: Color, val tint: Color, val darkAccent: Color) {
    Finance(Color(0xFF1646CB), Color(0xFFEAF0FF), Color(0xFF9DB5FF)),
    Tasks(Color(0xFFA63812), Color(0xFFFFF0E7), Color(0xFFFFB398)),
    Health(Color(0xFF00684E), Color(0xFFE4F4ED), Color(0xFF83D8B8)),
    Debts(Color(0xFF6C3CCE), Color(0xFFF2ECFF), Color(0xFFD0BCFF)),
    Plans(Color(0xFF9B2763), Color(0xFFFFEBF3), Color(0xFFFFABD3)),
    Settings(Color(0xFF314865), Color(0xFFECF1F7), Color(0xFFAEC7E8)),
}

internal object Rhythm {
    val canvas = Color(0xFFEFEEE9)
    val surface = Color(0xFFFFFEFA)
    val surfaceMuted = Color(0xFFF1F0EC)
    val text = Color(0xFF1B2128)
    val textMuted = Color(0xFF535B65)
    val separator = Color(0xFFDEDFDC)
    val controlBorder = Color(0xFF7E8389)
    val onAccent = Color.White
    val positive = Color(0xFF007650)
    val positiveDark = Color(0xFF85DBB7)
    val error = Color(0xFFB62539)
    val focus = RhythmSection.Finance.accent

    val spaceXs = 4.dp
    val spaceSm = 8.dp
    val spaceMd = 12.dp
    val spaceLg = 16.dp
    val spaceXl = 24.dp
    val controlRadius = 9.dp
    val summaryRadius = 12.dp
    val minimumTarget = 48.dp
}

@OptIn(ExperimentalTextApi::class)
private val onest = FontFamily(
    listOf(FontWeight.Normal, FontWeight.Medium, FontWeight.SemiBold, FontWeight.Bold, FontWeight.ExtraBold)
        .map { weight ->
            Font(
                resId = R.font.onest_variable,
                weight = weight,
                variationSettings = FontVariation.Settings(FontVariation.weight(weight.weight)),
            )
        },
)

private fun rhythmType(size: Int, line: Int, weight: FontWeight, numeric: Boolean = false) = TextStyle(
    fontFamily = onest,
    fontWeight = weight,
    fontSize = size.sp,
    lineHeight = line.sp,
    fontFeatureSettings = if (numeric) "'tnum' 1" else null,
)

internal val rhythmTypography = Typography(
    displayLarge = rhythmType(52, 60, FontWeight.Bold, numeric = true),
    displayMedium = rhythmType(44, 52, FontWeight.Bold, numeric = true),
    displaySmall = rhythmType(40, 46, FontWeight.Bold, numeric = true),
    headlineLarge = rhythmType(32, 38, FontWeight.Bold),
    headlineMedium = rhythmType(28, 34, FontWeight.Bold),
    headlineSmall = rhythmType(24, 30, FontWeight.Bold),
    titleLarge = rhythmType(20, 26, FontWeight.SemiBold),
    titleMedium = rhythmType(18, 24, FontWeight.SemiBold),
    titleSmall = rhythmType(15, 22, FontWeight.SemiBold),
    bodyLarge = rhythmType(16, 24, FontWeight.Normal),
    bodyMedium = rhythmType(15, 22, FontWeight.Normal),
    bodySmall = rhythmType(12, 17, FontWeight.Normal),
    labelLarge = rhythmType(14, 20, FontWeight.SemiBold),
    labelMedium = rhythmType(12, 17, FontWeight.Medium),
    labelSmall = rhythmType(11, 16, FontWeight.Medium),
)

internal val rhythmShapes = Shapes(
    extraSmall = RoundedCornerShape(Rhythm.spaceXs),
    small = RoundedCornerShape(Rhythm.controlRadius),
    medium = RoundedCornerShape(Rhythm.summaryRadius),
    large = RoundedCornerShape(Rhythm.spaceLg),
    extraLarge = RoundedCornerShape(Rhythm.spaceXl),
)
