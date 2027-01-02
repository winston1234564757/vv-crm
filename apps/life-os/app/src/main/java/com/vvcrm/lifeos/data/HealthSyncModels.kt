package com.vvcrm.lifeos.data

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

private val ISO_DATE_REGEX = Regex("""^\d{4}-\d{2}-\d{2}$""")

@Serializable
data class HealthSyncRecord(
    val day: String,
    val steps: Int? = null,
    @SerialName("sleep_minutes") val sleepMinutes: Int? = null,
    @SerialName("weight_grams") val weightGrams: Int? = null,
    @SerialName("training_minutes") val trainingMinutes: Int? = null,
    @SerialName("synced_at") val syncedAt: String? = null,
) {
    fun hasTelemetry(): Boolean =
        (steps != null && steps > 0) ||
            (sleepMinutes != null && sleepMinutes > 0) ||
            (weightGrams != null && weightGrams in 10_000..500_000) ||
            (trainingMinutes != null && trainingMinutes > 0)
}

@Serializable
data class HealthSyncRequest(
    val records: List<HealthSyncRecord>,
)

@Serializable
data class HealthSyncResponse(
    val synced: Int = 0,
    val lastSyncedAt: String? = null,
)

@Serializable
data class WebSessionResponse(
    val ok: Boolean = false,
    @SerialName("access_token") val accessToken: String = "",
    @SerialName("refresh_token") val refreshToken: String = "",
    @SerialName("expires_at") val expiresAtSeconds: Long = 0L,
    val email: String = "",
)

data class SleepSpan(
    val startMs: Long,
    val endMs: Long,
    val awakeIntervals: List<Pair<Long, Long>> = emptyList(),
)

private fun mergeIntervals(intervals: List<Pair<Long, Long>>): List<Pair<Long, Long>> {
    val valid = intervals.filter { it.second > it.first }.sortedBy { it.first }
    if (valid.isEmpty()) return emptyList()
    val merged = mutableListOf(valid.first())
    for (i in 1 until valid.size) {
        val prev = merged.last()
        val curr = valid[i]
        if (curr.first <= prev.second) {
            merged[merged.lastIndex] = prev.first to maxOf(prev.second, curr.second)
        } else {
            merged.add(curr)
        }
    }
    return merged
}

private fun subtractIntervals(
    base: List<Pair<Long, Long>>,
    remove: List<Pair<Long, Long>>,
): List<Pair<Long, Long>> {
    if (base.isEmpty() || remove.isEmpty()) return base
    val cleanRemove = mergeIntervals(remove)
    val result = mutableListOf<Pair<Long, Long>>()
    for ((bStart, bEnd) in base) {
        var cursor = bStart
        for ((rStart, rEnd) in cleanRemove) {
            if (rEnd <= cursor) continue
            if (rStart >= bEnd) break
            if (rStart > cursor) result.add(cursor to rStart)
            cursor = maxOf(cursor, rEnd)
        }
        if (cursor < bEnd) result.add(cursor to bEnd)
    }
    return result
}

/**
 * Attributes each overnight sleep session cleanly to its wake-up local date (no midnight clipping!),
 * merges overlapping intervals from multiple sources (e.g. Mi Fitness + system), and subtracts awake stages.
 */
fun aggregateOvernightSleepByWakeDate(
    spans: List<SleepSpan>,
    zoneId: ZoneId,
): Map<String, Int> {
    if (spans.isEmpty()) return emptyMap()
    val byWakeDay = mutableMapOf<String, MutableList<SleepSpan>>()
    for (span in spans) {
        if (span.endMs <= span.startMs) continue
        val wakeDay = Instant.ofEpochMilli(span.endMs).atZone(zoneId).toLocalDate().toString()
        byWakeDay.getOrPut(wakeDay) { mutableListOf() }.add(span)
    }
    val out = mutableMapOf<String, Int>()
    for ((day, daySpans) in byWakeDay) {
        val mergedSleep = mergeIntervals(daySpans.map { it.startMs to it.endMs })
        val mergedAwake = mergeIntervals(daySpans.flatMap { it.awakeIntervals })
        val asleep = subtractIntervals(mergedSleep, mergedAwake)
        val totalMs = asleep.sumOf { (s, e) -> (e - s).coerceAtLeast(0L) }
        val mins = (totalMs / 60_000L).toInt().coerceIn(0, 1440)
        if (mins > 0) out[day] = mins
    }
    return out
}

/**
 * Sanitizes, validates real ISO calendar dates, deduplicates by day, drops empty days,
 * caps to the newest 31 days (matching server Zod), and stamps `syncedAt`.
 */
fun buildHealthSyncBatch(
    records: List<HealthSyncRecord>,
    syncedAtIso: String,
): HealthSyncRequest {
    val clean = records
        .asSequence()
        .map { rec ->
            HealthSyncRecord(
                day = rec.day.trim(),
                steps = rec.steps?.takeIf { it in 1..500_000 },
                sleepMinutes = rec.sleepMinutes?.takeIf { it in 1..1440 },
                weightGrams = rec.weightGrams?.takeIf { it in 10_000..500_000 },
                trainingMinutes = rec.trainingMinutes?.takeIf { it in 1..1440 },
                syncedAt = syncedAtIso,
            )
        }
        .filter { rec ->
            ISO_DATE_REGEX.matches(rec.day) &&
                runCatching { LocalDate.parse(rec.day) }.isSuccess &&
                rec.hasTelemetry()
        }
        .associateBy { it.day }
        .values
        .sortedBy { it.day }
        .takeLast(31)
    return HealthSyncRequest(records = clean)
}
