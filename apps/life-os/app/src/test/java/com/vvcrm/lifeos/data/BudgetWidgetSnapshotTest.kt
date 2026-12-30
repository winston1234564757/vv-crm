package com.vvcrm.lifeos.data

import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class BudgetWidgetSnapshotTest {
    private val json = Json { ignoreUnknownKeys = true }
    private val budget = """{"revision":1,"days":2,"items":[],"liquid":0,"planned":0,"free":0,"through":"2026-12-30"}"""

    @Test fun olderServerLeavesTheWidgetSnapshotUnavailable() {
        assertNull(json.decodeFromString<BudgetPlan>(budget).widgetSnapshot)
    }

    @Test fun confirmedZeroAndUnavailableForecastStayDistinct() {
        val snapshot = json.decodeFromString<BudgetPlan>(
            budget.dropLast(1) + ""","widgetSnapshot":{
                "balanceMinor":0,"forecastMinor":null,"forecastThrough":null,"updatedAt":"2026-12-29T12:00:00.000Z"
            }}"""
        ).widgetSnapshot!!
        assertEquals(0L, snapshot.balanceMinor)
        assertNull(snapshot.forecastMinor)
        assertNull(snapshot.forecastThrough)
        assertEquals("2026-12-29T12:00:00.000Z", snapshot.updatedAt)
    }
}
