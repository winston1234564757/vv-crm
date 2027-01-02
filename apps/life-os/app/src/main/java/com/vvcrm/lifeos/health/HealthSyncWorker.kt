package com.vvcrm.lifeos.health

import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.vvcrm.lifeos.data.DataEnvelope
import com.vvcrm.lifeos.data.LifeBootstrapResponse
import com.vvcrm.lifeos.data.LifeStorage
import com.vvcrm.lifeos.network.ApiResult
import com.vvcrm.lifeos.network.LifeApiClient
import kotlinx.serialization.json.Json
import java.util.concurrent.TimeUnit

/**
 * Periodic background sync for Mi Fitness -> Health Connect -> /api/life/health/sync.
 * Uses SessionCoordinator mutex so token rotation never races with LifeViewModel,
 * honors user's profile timezone, and retries only transient failures (max 3 attempts).
 */
class HealthSyncWorker(
    appContext: Context,
    workerParams: WorkerParameters,
) : CoroutineWorker(appContext, workerParams) {

    private val json = Json { ignoreUnknownKeys = true; isLenient = true; explicitNulls = false }

    override suspend fun doWork(): Result {
        val storage = LifeStorage(applicationContext)
        if (storage.loadSession() == null) return Result.success()
        if (!HealthConnectSyncManager.isAvailable(applicationContext)) return Result.success()
        if (!HealthConnectSyncManager.hasAnyReadPermission(applicationContext)) return Result.success()
        if (!HealthConnectSyncManager.hasBackgroundPermission(applicationContext)) return Result.success()

        val api = LifeApiClient()
        var activeSession = when (val fresh = SessionCoordinator.ensureFresh(storage, api)) {
            is ApiResult.Success -> fresh.value
            is ApiResult.Error -> {
                return if (fresh.isNetwork && runAttemptCount < 3) Result.retry() else Result.success()
            }
        }

        val tz = storage.loadBootstrap()?.raw?.let { raw ->
            runCatching { json.decodeFromString<DataEnvelope<LifeBootstrapResponse>>(raw).data.settings.timezone }
                .getOrNull()
                ?.takeIf { it.isNotBlank() }
        } ?: "Europe/Kyiv"

        var syncRes = HealthConnectSyncManager.syncToServer(
            context = applicationContext,
            api = api,
            accessToken = activeSession.accessToken,
            zoneName = tz,
            days = 3,
        )
        if (syncRes is ApiResult.Error && syncRes.httpStatus == 401) {
            val refreshed = SessionCoordinator.ensureFresh(storage, api, forceRefresh = true, expectedEmail = activeSession.email)
            if (refreshed is ApiResult.Success) {
                activeSession = refreshed.value
                syncRes = HealthConnectSyncManager.syncToServer(
                    context = applicationContext,
                    api = api,
                    accessToken = activeSession.accessToken,
                    zoneName = tz,
                    days = 3,
                )
            } else {
                return if (refreshed is ApiResult.Error && refreshed.isNetwork && runAttemptCount < 3) Result.retry() else Result.success()
            }
        }

        return when (syncRes) {
            is ApiResult.Success -> {
                val out = syncRes.value
                if (out.ok) {
                    runCatching { com.vvcrm.lifeos.system.WidgetSyncWorker.enqueueImmediate(applicationContext) }
                    Result.success()
                }
                else if (out.isRetryable && runAttemptCount < 3) Result.retry()
                else Result.failure()
            }
            is ApiResult.Error -> {
                if (syncRes.isNetwork && runAttemptCount < 3) Result.retry() else Result.failure()
            }
        }
    }

    companion object {
        private const val UNIQUE_WORK_NAME = "life_os_health_connect_sync"

        suspend fun scheduleIfPermitted(context: Context) {
            if (!HealthConnectSyncManager.isAvailable(context)) return
            if (!HealthConnectSyncManager.hasBackgroundPermission(context)) return
            schedule(context)
        }

        fun schedule(context: Context) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()
            val request = PeriodicWorkRequestBuilder<HealthSyncWorker>(6, TimeUnit.HOURS)
                .setConstraints(constraints)
                .build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                UNIQUE_WORK_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                request,
            )
        }

        fun cancel(context: Context) {
            WorkManager.getInstance(context).cancelUniqueWork(UNIQUE_WORK_NAME)
        }
    }
}
