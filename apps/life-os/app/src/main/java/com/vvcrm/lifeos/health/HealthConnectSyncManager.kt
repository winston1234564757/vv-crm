package com.vvcrm.lifeos.health

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.WeightRecord
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.vvcrm.lifeos.data.HealthSyncRecord
import com.vvcrm.lifeos.data.SleepSpan
import com.vvcrm.lifeos.data.aggregateOvernightSleepByWakeDate
import com.vvcrm.lifeos.data.buildHealthSyncBatch
import com.vvcrm.lifeos.network.ApiResult
import com.vvcrm.lifeos.network.LifeApiClient
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlin.math.roundToInt

data class HealthSyncOutcome(
    val ok: Boolean,
    val syncedDays: Int,
    val message: String,
    val missingPermissions: Boolean = false,
    val isRetryable: Boolean = false,
)

data class HealthSyncMeta(
    val lastSyncMillis: Long?,
    val lastSyncedDays: Int,
    val lastMessage: String?,
)

private data class ReadTelemetryResult(
    val records: List<HealthSyncRecord>,
    val hadError: Boolean,
)

object HealthConnectSyncManager {
    private const val PREFS_NAME = "life_health_connect_sync"
    private const val KEY_LAST_SYNC_MS = "last_sync_ms"
    private const val KEY_LAST_SYNC_DAYS = "last_sync_days"
    private const val KEY_LAST_MESSAGE = "last_message"

    val READ_PERMISSIONS: Set<String> = setOf(
        HealthPermission.getReadPermission(StepsRecord::class),
        HealthPermission.getReadPermission(SleepSessionRecord::class),
        HealthPermission.getReadPermission(WeightRecord::class),
        HealthPermission.getReadPermission(ExerciseSessionRecord::class),
    )

    val BACKGROUND_PERMISSION: String = HealthPermission.PERMISSION_READ_HEALTH_DATA_IN_BACKGROUND

    fun sdkStatus(context: Context): Int = runCatching {
        HealthConnectClient.getSdkStatus(context)
    }.getOrDefault(HealthConnectClient.SDK_UNAVAILABLE)

    fun isAvailable(context: Context): Boolean = sdkStatus(context) == HealthConnectClient.SDK_AVAILABLE

    suspend fun grantedPermissions(context: Context): Set<String> = withContext(Dispatchers.IO) {
        if (!isAvailable(context)) return@withContext emptySet()
        runCatching {
            HealthConnectClient.getOrCreate(context).permissionController.getGrantedPermissions()
        }.getOrDefault(emptySet())
    }

    suspend fun hasAnyReadPermission(context: Context): Boolean =
        grantedPermissions(context).intersect(READ_PERMISSIONS).isNotEmpty()

    suspend fun hasBackgroundPermission(context: Context): Boolean =
        BACKGROUND_PERMISSION in grantedPermissions(context)

    fun readMeta(context: Context): HealthSyncMeta {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val ms = prefs.getLong(KEY_LAST_SYNC_MS, 0L).takeIf { it > 0L }
        return HealthSyncMeta(
            lastSyncMillis = ms,
            lastSyncedDays = prefs.getInt(KEY_LAST_SYNC_DAYS, 0),
            lastMessage = prefs.getString(KEY_LAST_MESSAGE, null),
        )
    }

    fun clearMeta(context: Context) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit().clear().apply()
    }

    fun shouldAutoSync(context: Context, minIntervalMinutes: Long = 20L): Boolean {
        val last = readMeta(context).lastSyncMillis ?: return true
        return System.currentTimeMillis() - last >= minIntervalMinutes * 60_000L
    }

    private fun saveMeta(context: Context, syncedDays: Int, message: String, updateTime: Boolean) {
        val editor = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
            .putInt(KEY_LAST_SYNC_DAYS, syncedDays)
            .putString(KEY_LAST_MESSAGE, message)
        if (updateTime) editor.putLong(KEY_LAST_SYNC_MS, System.currentTimeMillis())
        editor.apply()
    }

    /**
     * Reads SleepSessionRecords across [windowStart - 18h, windowEnd] with pagination so overnight
     * sleep spanning midnight (e.g. 23:00–07:00) is attributed in full to the wake-up date.
     */
    private suspend fun readSleepByWakeDay(
        client: HealthConnectClient,
        startDay: LocalDate,
        endDay: LocalDate,
        zoneId: ZoneId,
    ): Map<String, Int> {
        val rangeStart = startDay.atStartOfDay(zoneId).minusHours(18).toInstant()
        val rangeEnd = endDay.plusDays(1).atStartOfDay(zoneId).toInstant()
        val spans = mutableListOf<SleepSpan>()
        var pageToken: String? = null
        var pages = 0
        do {
            val response = client.readRecords(
                ReadRecordsRequest(
                    recordType = SleepSessionRecord::class,
                    timeRangeFilter = TimeRangeFilter.between(rangeStart, rangeEnd),
                    pageToken = pageToken,
                    pageSize = 200,
                ),
            )
            for (session in response.records) {
                val awakeStages = session.stages
                    .filter {
                        it.stage == SleepSessionRecord.STAGE_TYPE_AWAKE ||
                            it.stage == SleepSessionRecord.STAGE_TYPE_OUT_OF_BED
                    }
                    .map { it.startTime.toEpochMilli() to it.endTime.toEpochMilli() }
                spans.add(
                    SleepSpan(
                        startMs = session.startTime.toEpochMilli(),
                        endMs = session.endTime.toEpochMilli(),
                        awakeIntervals = awakeStages,
                    ),
                )
            }
            pageToken = response.pageToken
            pages += 1
        } while (pageToken != null && pages < 10)
        return aggregateOvernightSleepByWakeDate(spans, zoneId)
    }

    /** Reads aggregated Steps, Overnight Sleep, Exercise, and latest Weight for the last `days`. */
    private suspend fun readRecentDays(
        context: Context,
        zoneId: ZoneId,
        days: Int = 7,
    ): ReadTelemetryResult = withContext(Dispatchers.IO) {
        if (!isAvailable(context)) return@withContext ReadTelemetryResult(emptyList(), hadError = true)
        val client = HealthConnectClient.getOrCreate(context)
        val granted = client.permissionController.getGrantedPermissions()
        val canSteps = HealthPermission.getReadPermission(StepsRecord::class) in granted
        val canSleep = HealthPermission.getReadPermission(SleepSessionRecord::class) in granted
        val canExercise = HealthPermission.getReadPermission(ExerciseSessionRecord::class) in granted
        val canWeight = HealthPermission.getReadPermission(WeightRecord::class) in granted
        if (!canSteps && !canSleep && !canExercise && !canWeight) {
            throw SecurityException("Missing Health Connect read permissions")
        }

        val today = LocalDate.now(zoneId)
        val clampedDays = days.coerceIn(1, 31)
        val startDay = today.minusDays((clampedDays - 1).toLong())
        var hadError = false

        val sleepByDay: Map<String, Int> = if (canSleep) {
            try {
                readSleepByWakeDay(client, startDay, today, zoneId)
            } catch (e: CancellationException) {
                throw e
            } catch (e: SecurityException) {
                throw e
            } catch (_: Exception) {
                hadError = true
                emptyMap()
            }
        } else emptyMap()

        val out = mutableListOf<HealthSyncRecord>()
        for (offset in (clampedDays - 1) downTo 0) {
            val date = today.minusDays(offset.toLong())
            val dayStr = date.toString()
            val start = date.atStartOfDay(zoneId).toInstant()
            val end = date.plusDays(1).atStartOfDay(zoneId).toInstant()
            val range = TimeRangeFilter.between(start, end)

            val steps = if (canSteps) {
                try {
                    client.aggregate(AggregateRequest(setOf(StepsRecord.COUNT_TOTAL), range))[StepsRecord.COUNT_TOTAL]
                        ?.coerceIn(0L, 500_000L)?.toInt()
                } catch (e: CancellationException) {
                    throw e
                } catch (e: SecurityException) {
                    throw e
                } catch (_: Exception) {
                    hadError = true
                    null
                }
            } else null

            val training = if (canExercise) {
                try {
                    client.aggregate(AggregateRequest(setOf(ExerciseSessionRecord.EXERCISE_DURATION_TOTAL), range))[ExerciseSessionRecord.EXERCISE_DURATION_TOTAL]
                        ?.toMinutes()?.coerceIn(0L, 1440L)?.toInt()
                } catch (e: CancellationException) {
                    throw e
                } catch (e: SecurityException) {
                    throw e
                } catch (_: Exception) {
                    hadError = true
                    null
                }
            } else null

            val weightGrams = if (canWeight) {
                try {
                    val grams = client.readRecords(
                        ReadRecordsRequest(
                            recordType = WeightRecord::class,
                            timeRangeFilter = range,
                            ascendingOrder = false,
                            pageSize = 1,
                        ),
                    ).records.firstOrNull()?.weight?.inGrams
                    if (grams != null && grams.isFinite()) {
                        grams.coerceIn(0.0, 500_000.0).roundToInt()
                    } else null
                } catch (e: CancellationException) {
                    throw e
                } catch (e: SecurityException) {
                    throw e
                } catch (_: Exception) {
                    hadError = true
                    null
                }
            } else null

            val rec = HealthSyncRecord(
                day = dayStr,
                steps = steps,
                sleepMinutes = sleepByDay[dayStr],
                weightGrams = weightGrams,
                trainingMinutes = training,
            )
            if (rec.hasTelemetry()) out.add(rec)
        }
        ReadTelemetryResult(records = out, hadError = hadError)
    }

    /**
     * Reads Health Connect and pushes non-empty days to POST /api/life/health/sync.
     * Returns ApiResult<HealthSyncOutcome> so callers preserve 401/403/5xx status for auth refresh.
     */
    suspend fun syncToServer(
        context: Context,
        api: LifeApiClient,
        accessToken: String,
        zoneName: String,
        days: Int = 7,
    ): ApiResult<HealthSyncOutcome> {
        val status = sdkStatus(context)
        if (status != HealthConnectClient.SDK_AVAILABLE) {
            val msg = if (status == HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) {
                "Потрібно оновити Health Connect у Google Play."
            } else {
                "Health Connect недоступний на цьому пристрої."
            }
            return ApiResult.Success(HealthSyncOutcome(ok = false, syncedDays = 0, message = msg, isRetryable = false))
        }

        if (!hasAnyReadPermission(context)) {
            return ApiResult.Success(
                HealthSyncOutcome(
                    ok = false,
                    syncedDays = 0,
                    message = "Надай доступ до Health Connect, щоб підтягувати Mi Fitness.",
                    missingPermissions = true,
                    isRetryable = false,
                ),
            )
        }

        val zone = runCatching { ZoneId.of(zoneName) }.getOrElse { ZoneId.of("Europe/Kyiv") }
        val readResult = try {
            readRecentDays(context, zone, days)
        } catch (e: CancellationException) {
            throw e
        } catch (_: SecurityException) {
            return ApiResult.Success(
                HealthSyncOutcome(
                    ok = false,
                    syncedDays = 0,
                    message = "Доступ до Health Connect відкликано. Надай дозвіл ще раз.",
                    missingPermissions = true,
                    isRetryable = false,
                ),
            )
        } catch (_: Exception) {
            return ApiResult.Success(
                HealthSyncOutcome(
                    ok = false,
                    syncedDays = 0,
                    message = "Не вдалося прочитати дані з Health Connect.",
                    isRetryable = true,
                ),
            )
        }

        val batch = buildHealthSyncBatch(readResult.records, Instant.now().toString())
        if (batch.records.isEmpty()) {
            if (readResult.hadError) {
                val msg = "Помилка читання Health Connect. Спробуй ще раз."
                saveMeta(context, 0, msg, updateTime = false)
                return ApiResult.Success(HealthSyncOutcome(ok = false, syncedDays = 0, message = msg, isRetryable = true))
            }
            val msg = "За останні $days дн. у Health Connect ще немає кроків чи сну. Перевір синк у Mi Fitness."
            saveMeta(context, 0, msg, updateTime = true)
            return ApiResult.Success(HealthSyncOutcome(ok = true, syncedDays = 0, message = msg, isRetryable = false))
        }

        return when (val res = api.syncHealthMeasurements(accessToken, batch)) {
            is ApiResult.Success -> {
                val count = res.value.synced
                val msg = "Mi Fitness синхронізовано: $count дн."
                saveMeta(context, count, msg, updateTime = true)
                ApiResult.Success(HealthSyncOutcome(ok = true, syncedDays = count, message = msg, isRetryable = false))
            }
            is ApiResult.Error -> {
                if (res.httpStatus == 401) {
                    res
                } else {
                    val retryable = res.isNetwork || res.httpStatus == 429 || res.httpStatus >= 500
                    val msg = if (res.isNetwork) "Немає мережі для синку здоров’я." else res.message
                    saveMeta(context, 0, msg, updateTime = false)
                    ApiResult.Success(HealthSyncOutcome(ok = false, syncedDays = 0, message = msg, isRetryable = retryable))
                }
            }
        }
    }
}
