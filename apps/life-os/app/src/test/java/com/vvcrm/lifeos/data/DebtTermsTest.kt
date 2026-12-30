package com.vvcrm.lifeos.data

import java.io.File
import kotlinx.serialization.json.Json
import org.junit.Assert.*
import org.junit.Test

class DebtTermsTest {
    private val json = Json { ignoreUnknownKeys = true }

    @Test fun readsServerDatesWithoutRecalculatingOrMixingInIncomingDebts() {
        val file = generateSequence(File("").absoluteFile) { it.parentFile }
            .map { it.resolve("tests/fixtures/life-os/debt-deadlines.json") }.first { it.exists() }
        val dates = json.decodeFromString<List<DebtDeadline>>(file.readText())
        val old = json.decodeFromString<Obligation>(
            """{"id":"old","name":"Test","direction":"owe","principal":90000,"remaining":50000}"""
        )
        assertNull(old.deadline)
        val debts = listOf(old.copy(direction="owed_to_me"),old.copy(remaining=0)) +
            dates.map { old.copy(id=it.id, deadline=it) }
        assertEquals("partial", debts.nextObligation()?.id)
        assertEquals("29.02.2028", dates.first().formattedDate())
        assertEquals(9900L, dates.first().paidToday)
        assertTrue(dates[1].isFinal)
        assertEquals("07.03.2028", dates[1].formattedDate())
        assertEquals("2028-02-29", dates.last().coveredDate)
        assertEquals("31.03.2028", dates.last().formattedDate())
    }

    @Test fun sendsVersionOnlyWhenTheServerProvidedOne() {
        val draft = WalletDraft("terms","loan","",minimum="150")
        assertFalse(draft.payload("2028-02-29")!!.containsKey("expected_updated_at"))
        val stamp = "2028-02-29T09:15:00Z"
        assertEquals("\"$stamp\"", draft.copy(expectedUpdatedAt=stamp).payload("2028-02-29")!!["expected_updated_at"].toString())
    }

    @Test fun oldServerStillReturnsPayments() {
        val history = json.decodeFromString<DebtPaymentHistory>(
            """{"payments":[{"id":"one","amount_minor":7500,"paid_on":"2026-12-26"}]}"""
        )
        assertNull(history.terms)
        assertEquals(7500L, history.payments.single().amountMinor)
        assertTrue(history.payments.single().incomplete)
    }

    @Test fun termsRemainSeparateFromPayments() {
        val history = json.decodeFromString<DebtPaymentHistory>(
            """{"payments":[],"terms":[
              {"revision":2,"recorded_at":"2026-12-29T23:01:00+00:00","interest_rate_bps":750,"minimum_payment_minor":30000},
              {"revision":1,"recorded_at":"2026-12-15T12:00:00Z","partial_start":true,"interest_rate_bps":null}
            ]}"""
        )
        val rows = requireNotNull(history.terms)
        assertEquals(30000L, rows.first().minimumMinor)
        assertEquals(750, rows.first().rateBps)
        assertEquals("30.12.2026 01:01", rows.first().localTime("Europe/Kyiv"))
        assertTrue(rows.last().partialStart)
        assertTrue(history.payments.isEmpty())
    }
}
