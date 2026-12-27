package com.vvcrm.lifeos.util

import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter

object DateTimeUtils {
    private val dateTimeUiFormatter: DateTimeFormatter = DateTimeFormatter.ofPattern("dd.MM.yyyy HH:mm")
    private val dueDateUiFormatter: DateTimeFormatter = DateTimeFormatter.ofPattern("dd.MM.yyyy")
    private val timeUiFormatter: DateTimeFormatter = DateTimeFormatter.ofPattern("HH:mm")

    fun parseIsoInstantOrNull(value: String?): Instant? {
        val raw = value?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        return runCatching { Instant.parse(raw) }.getOrNull()
            ?: runCatching { OffsetDateTime.parse(raw).toInstant() }.getOrNull()
    }

    fun toUtcIso(date: LocalDate, hour: Int, minute: Int, zone: ZoneId): String =
        ZonedDateTime.of(date, LocalTime.of(hour, minute), zone).toInstant().toString()

    fun toLocalDateTime(iso: String?, zone: ZoneId): String {
        val instant = parseIsoInstantOrNull(iso) ?: return ""
        return instant.atZone(zone).format(dateTimeUiFormatter)
    }

    fun formatDueDate(date: String?): String {
        val raw = date?.trim()?.takeIf { it.isNotEmpty() } ?: return "—"
        return runCatching { LocalDate.parse(raw).format(dueDateUiFormatter) }.getOrDefault(raw)
    }

    fun formatTime(iso: String?, zone: ZoneId): String {
        val instant = parseIsoInstantOrNull(iso) ?: return ""
        return instant.atZone(zone).format(timeUiFormatter)
    }

    fun parseIsoDateOrNull(date: String?): LocalDate? {
        val raw = date?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        return runCatching { LocalDate.parse(raw) }.getOrNull()
    }
}
