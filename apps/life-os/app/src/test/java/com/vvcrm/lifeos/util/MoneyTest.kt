package com.vvcrm.lifeos.util

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File

class MoneyTest {
    @Serializable
    data class ParseCase(val input: String, val minor: Long? = null)

    @Serializable
    data class FormatCase(val minor: Long, val formatted: String)

    @Serializable
    data class MoneyCases(val parse: List<ParseCase>, val format: List<FormatCase>)

    private val cases: MoneyCases by lazy {
        val candidates = listOf(
            File("../../../tests/fixtures/life-os/money-cases.json"),
            File("../../tests/fixtures/life-os/money-cases.json"),
            File("tests/fixtures/life-os/money-cases.json"),
        )
        val file = candidates.first { it.exists() }
        Json { ignoreUnknownKeys = true }.decodeFromString<MoneyCases>(file.readText())
    }

    @Test
    fun `parses money strings from shared fixture`() {
        for (case in cases.parse) {
            assertEquals("input=${case.input}", case.minor, Money.parseToMinor(case.input))
        }
    }

    @Test
    fun `formats minor amounts from shared fixture`() {
        for (case in cases.format) {
            assertEquals(case.minor.toString(), case.formatted, Money.formatMinor(case.minor))
        }
    }
}
