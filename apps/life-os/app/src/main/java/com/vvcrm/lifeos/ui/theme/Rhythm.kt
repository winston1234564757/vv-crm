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
    Finance(Color(0xFF1646CB), Color(0xFFC8DFFE), Color(0xFF9DB5FF)),
    Tasks(Color(0xFFB5451B), Color(0xFFFFD6C4), Color(0xFFFFB398)),
    Health(Color(0xFF0A7A53), Color(0xFFC9F0C4), Color(0xFF83D8B8)),
    Debts(Color(0xFF6C3CCE), Color(0xFFDFD4FF), Color(0xFFD0BCFF)),
    Plans(Color(0xFF9B2763), Color(0xFFF4D8EC), Color(0xFFFFABD3)),
    Settings(Color(0xFF141518), Color(0xFFEFEFEC), Color(0xFFD2D5DC)),
}

/** Rhythm 2.0 Craft Edition design tokens (synced 1:1 with docs/life-os/design/DESIGN.md). */
internal object Rhythm {
    val canvas = Color(0xFFF5F5F3)
    val surface = Color(0xFFFFFFFF)
    val surfaceMuted = Color(0xFFEFEFEC)
    val obsidian = Color(0xFF141518)
    val dockAction = Color(0xFFFF5A1F)
    val text = Color(0xFF141518)
    val textMuted = Color(0xFF5A5F68)
    val textFaint = Color(0xFF7F858F)
    val separator = Color(0xFFE4E4E0)
    val controlBorder = Color(0xFFD0D2D6)
    val onAccent = Color(0xFFFCFCFA)
    val positive = Color(0xFF007650)
    val positiveDark = Color(0xFF85DBB7)
    val warning = Color(0xFF9A5508)
    val error = Color(0xFFB62539)
    val focus = Color(0xFF1646CB)

    // Borderless vibrant 9-sphere plaques
    val plaqueFinance = Color(0xFFC8DFFE)
    val plaqueShop = Color(0xFFFFDF91)
    val plaqueHealth = Color(0xFFC9F0C4)
    val plaqueCar = Color(0xFFBEEBF5)
    val plaqueHome = Color(0xFFFFD6C4)
    val plaquePeople = Color(0xFFFAD1DF)
    val plaqueKitchen = Color(0xFFDCF0BE)
    val plaqueGrowth = Color(0xFFDFD4FF)
    val plaquePersonal = Color(0xFFF4D8EC)

    val spaceXs = 4.dp
    val spaceSm = 8.dp
    val spaceMd = 12.dp
    val spaceLg = 16.dp
    val spaceXl = 24.dp
    val controlRadius = 14.dp
    val summaryRadius = 22.dp
    val cardRadius = 24.dp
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
    displayLarge = rhythmType(48, 56, FontWeight.Bold, numeric = true),
    displayMedium = rhythmType(40, 48, FontWeight.Bold, numeric = true),
    displaySmall = rhythmType(34, 40, FontWeight.Bold, numeric = true),
    headlineLarge = rhythmType(30, 36, FontWeight.Bold),
    headlineMedium = rhythmType(26, 32, FontWeight.Bold),
    headlineSmall = rhythmType(22, 28, FontWeight.SemiBold),
    titleLarge = rhythmType(20, 26, FontWeight.SemiBold),
    titleMedium = rhythmType(17, 23, FontWeight.SemiBold),
    titleSmall = rhythmType(15, 21, FontWeight.SemiBold),
    bodyLarge = rhythmType(15, 22, FontWeight.Normal),
    bodyMedium = rhythmType(14, 21, FontWeight.Normal),
    bodySmall = rhythmType(12, 17, FontWeight.Normal),
    labelLarge = rhythmType(14, 20, FontWeight.SemiBold),
    labelMedium = rhythmType(12, 17, FontWeight.Medium),
    labelSmall = rhythmType(11, 16, FontWeight.Medium),
)

internal val rhythmShapes = Shapes(
    extraSmall = RoundedCornerShape(8.dp),
    small = RoundedCornerShape(Rhythm.controlRadius),
    medium = RoundedCornerShape(Rhythm.summaryRadius),
    large = RoundedCornerShape(Rhythm.cardRadius),
    extraLarge = RoundedCornerShape(28.dp),
)
