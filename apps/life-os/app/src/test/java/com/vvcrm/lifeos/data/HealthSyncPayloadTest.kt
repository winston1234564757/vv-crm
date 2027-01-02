package com.vvcrm.lifeos.data

import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.ZoneId
import java.time.ZonedDateTime

class HealthSyncPayloadTest {
    private val json = Json { encodeDefaults = false; explicitNulls = false }

    @Test
    fun filtersEmptyAndInvalidDatesAndKeepsNewest31Days() {
        val raw = mutableListOf(
            HealthSyncRecord(day = "2027-01-01", steps = 0, sleepMinutes = 0, weightGrams = null, trainingMinutes = 0),
            HealthSyncRecord(day = "2027-01-02", steps = 8420, sleepMinutes = 450, weightGrams = 78500, trainingMinutes = 45),
            HealthSyncRecord(day = "2027-01-02", steps = 9100, sleepMinutes = 460, weightGrams = 78500, trainingMinutes = 50),
            HealthSyncRecord(day = "2027-01-03", steps = -5, sleepMinutes = 390, weightGrams = 500, trainingMinutes = 0),
            HealthSyncRecord(day = "2027-99-99", steps = 5000), // malformed 10-char date
            HealthSyncRecord(day = "bad", steps = 5000),
        )
        for (i in 1..30) {
            raw.add(HealthSyncRecord(day = "2026-12-%02d".format(i), steps = 3000 + i))
        }
        raw.add(HealthSyncRecord(day = "2026-11-15", steps = 2000)) // oldest -> dropped by 31-day cap

        val batch = buildHealthSyncBatch(raw, "2027-01-03T08:00:00Z")
        assertEquals(31, batch.records.size)
        assertFalse(batch.records.any { it.day == "2026-11-15" })
        assertFalse(batch.records.any { it.day == "2027-01-01" })
        assertFalse(batch.records.any { it.day == "2027-99-99" })
        assertFalse(batch.records.any { it.day == "bad" })

        val jan2 = batch.records.first { it.day == "2027-01-02" }
        assertEquals(9100, jan2.steps)
        assertEquals(460, jan2.sleepMinutes)
        assertEquals("2027-01-03T08:00:00Z", jan2.syncedAt)

        val jan3 = batch.records.first { it.day == "2027-01-03" }
        assertNull(jan3.steps)
        assertNull(jan3.weightGrams)
        assertEquals(390, jan3.sleepMinutes)

        val encoded = json.encodeToString(batch)
        assertTrue(encoded.contains("\"sleep_minutes\":460"))
        assertTrue(encoded.contains("\"weight_grams\":78500"))
        assertTrue(encoded.contains("\"training_minutes\":50"))
    }

    @Test
    fun attributesOvernightSleepSpanningMidnightToWakeDateAndSubtractsAwakeStages() {
        val zone = ZoneId.of("Europe/Kyiv")
        val sleepStart = ZonedDateTime.of(2027, 1, 1, 23, 0, 0, 0, zone).toInstant().toEpochMilli()
        val sleepEnd = ZonedDateTime.of(2027, 1, 2, 7, 0, 0, 0, zone).toInstant().toEpochMilli()
        val awakeStart = ZonedDateTime.of(2027, 1, 2, 3, 0, 0, 0, zone).toInstant().toEpochMilli()
        val awakeEnd = ZonedDateTime.of(2027, 1, 2, 3, 20, 0, 0, zone).toInstant().toEpochMilli()

        // Duplicate overlapping record from second source (23:10..06:50) must NOT double-count
        val dupStart = ZonedDateTime.of(2027, 1, 1, 23, 10, 0, 0, zone).toInstant().toEpochMilli()
        val dupEnd = ZonedDateTime.of(2027, 1, 2, 6, 50, 0, 0, zone).toInstant().toEpochMilli()

        val result = aggregateOvernightSleepByWakeDate(
            spans = listOf(
                SleepSpan(sleepStart, sleepEnd, awakeIntervals = listOf(awakeStart to awakeEnd)),
                SleepSpan(dupStart, dupEnd),
            ),
            zoneId = zone,
        )

        assertNull(result["2027-01-01"])
        assertEquals(460, result["2027-01-02"]) // 8h (480m) - 20m awake = 460m on wake-up day
    }
}
