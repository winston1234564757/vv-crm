package com.vvcrm.lifeos.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.LocalDate
import java.time.ZoneId

class DateTimeUtilsTest {
    private val kyiv = ZoneId.of("Europe/Kyiv")

    @Test
    fun `parses Z and offset ISO instants safely`() {
        val z = DateTimeUtils.parseIsoInstantOrNull("2026-12-26T08:30:00.000Z")
        val offset = DateTimeUtils.parseIsoInstantOrNull("2026-12-26T10:30:00+02:00")
        assertNotNull(z)
        assertEquals(z, offset)
        assertNull(DateTimeUtils.parseIsoInstantOrNull(null))
        assertNull(DateTimeUtils.parseIsoInstantOrNull("not-a-date"))
    }

    @Test
    fun `converts Europe Kyiv winter and summer local time to UTC ISO`() {
        assertEquals(
            "2026-12-26T08:30:00Z",
            DateTimeUtils.toUtcIso(LocalDate.of(2026, 12, 26), 10, 30, kyiv),
        )
        assertEquals(
            "2026-07-01T07:30:00Z",
            DateTimeUtils.toUtcIso(LocalDate.of(2026, 7, 1), 10, 30, kyiv),
        )
    }

    @Test
    fun `formats due dates and times for UI`() {
        assertEquals("26.12.2026", DateTimeUtils.formatDueDate("2026-12-26"))
        assertEquals("—", DateTimeUtils.formatDueDate(null))
        assertEquals("10:30", DateTimeUtils.formatTime("2026-12-26T08:30:00Z", kyiv))
        assertEquals("26.12.2026 10:30", DateTimeUtils.toLocalDateTime("2026-12-26T08:30:00Z", kyiv))
    }
}
