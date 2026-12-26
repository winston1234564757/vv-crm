package com.vvcrm.lifeos.util

object Money {
    private val groupSeparators = Regex("[\\s\\u00A0\\u202F]")
    private val moneyInput = Regex("^\\d+(?:[.,]\\d{1,2})?$")

    fun parseToMinor(raw: String): Long? {
        val cleaned = raw.trim().replace(groupSeparators, "")
        if (!moneyInput.matches(cleaned)) return null
        val parts = cleaned.split('.', ',')
        val whole = parts[0].toLongOrNull() ?: return null
        if (whole > Long.MAX_VALUE / 100) return null
        val frac = parts.getOrElse(1) { "" }.padEnd(2, '0')
        val fracValue = frac.toLongOrNull() ?: return null
        return whole * 100 + fracValue
    }

    fun formatMinor(minor: Long): String {
        val negative = minor < 0
        val abs = if (negative) -minor else minor
        val whole = abs / 100
        val frac = (abs % 100).toString().padStart(2, '0')
        val grouped = whole.toString().reversed().chunked(3).joinToString(" ").reversed()
        return "${if (negative) "-" else ""}$grouped,$frac ₴"
    }
}
