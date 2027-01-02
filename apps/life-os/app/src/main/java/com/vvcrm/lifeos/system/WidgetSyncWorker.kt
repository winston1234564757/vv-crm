package com.vvcrm.lifeos.system

import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.OutOfQuotaPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.vvcrm.lifeos.data.LifeStorage
import com.vvcrm.lifeos.health.SessionCoordinator
import com.vvcrm.lifeos.network.ApiResult
import com.vvcrm.lifeos.network.LifeApiClient
import java.util.Locale
import java.util.concurrent.TimeUnit

/**
 * Background widget updater running every 10 minutes via a self-chaining OneTimeWorkRequest
 * backed by a 15-minute PeriodicWorkRequest safety net (Android WorkManager's periodic floor).
 * Shares SessionCoordinator mutex so token rotation never races with HealthSyncWorker or UI.
 */
class WidgetSyncWorker(
    appContext: Context,
    workerParams: WorkerParameters,
) : CoroutineWorker(appContext, workerParams) {

    override suspend fun doWork(): Result {
        val synced = syncOnce(applicationContext)
        val storage = LifeStorage(applicationContext)
        if (storage.loadSession() != null) {
            scheduleNext10Min(applicationContext)
        }
        return if (synced || runAttemptCount >= 2) Result.success() else Result.retry()
    }

    companion object {
        private const val PERIODIC_WORK_NAME = "life_os_widget_sync_periodic"
        private const val CHAIN_10M_WORK_NAME = "life_os_widget_sync_10m"
        private const val IMMEDIATE_WORK_NAME = "life_os_widget_sync_now"
        private const val REFRESH_INTERVAL_MINUTES = 10L

        suspend fun syncOnce(context: Context): Boolean {
            val appCtx = context.applicationContext
            val storage = LifeStorage(appCtx)
            val store = WidgetSnapshotStore(appCtx)
            val session = storage.loadSession()
            if (session == null) {
                store.clear()
                WidgetUpdater.refreshAll(appCtx)
                return true
            }

            val api = LifeApiClient()
            var active = when (val fresh = SessionCoordinator.ensureFresh(storage, api)) {
                is ApiResult.Success -> fresh.value
                is ApiResult.Error -> {
                    if (fresh.httpStatus == 401 || fresh.httpStatus == 403) {
                        store.setStatusNote(session.email, "Онови вхід у Life OS")
                        WidgetUpdater.refreshAll(appCtx)
                    }
                    return false
                }
            }

            var res = api.fetchWidgetSummary(active.accessToken)
            if (res is ApiResult.Error && res.httpStatus == 401) {
                val refreshed = SessionCoordinator.ensureFresh(
                    storage = storage,
                    api = api,
                    forceRefresh = true,
                    expectedEmail = active.email,
                )
                if (refreshed is ApiResult.Success) {
                    active = refreshed.value
                    res = api.fetchWidgetSummary(active.accessToken)
                }
            }

            val queueCount = countOfflineQueue(storage, active.email)
            return when (res) {
                is ApiResult.Success -> {
                    store.save(active.email, res.value, offlineQueueCount = queueCount)
                    WidgetUpdater.refreshAll(appCtx)
                    true
                }
                is ApiResult.Error -> {
                    store.updateOfflineQueueCount(active.email, queueCount)
                    if (res.isNetwork) {
                        store.setStatusNote(active.email, "Немає мережі")
                    }
                    WidgetUpdater.refreshAll(appCtx)
                    false
                }
            }
        }

        internal suspend fun countOfflineQueue(storage: LifeStorage, email: String): Int {
            val owner = email.trim().lowercase(Locale.ROOT)
            val walletCount = runCatching {
                storage.loadWalletJournal().records.count { it.owner == owner }
            }.getOrDefault(0)
            val inboxCount = runCatching {
                storage.changeInbox(email).size
            }.getOrDefault(0)
            return walletCount + inboxCount
        }

        fun schedule(context: Context) {
            val appCtx = context.applicationContext
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()
            val periodic = PeriodicWorkRequestBuilder<WidgetSyncWorker>(15, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .build()
            WorkManager.getInstance(appCtx).enqueueUniquePeriodicWork(
                PERIODIC_WORK_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                periodic,
            )
            scheduleNext10Min(appCtx)
        }

        private fun scheduleNext10Min(context: Context) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()
            val next = OneTimeWorkRequestBuilder<WidgetSyncWorker>()
                .setInitialDelay(REFRESH_INTERVAL_MINUTES, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .build()
            WorkManager.getInstance(context.applicationContext).enqueueUniqueWork(
                CHAIN_10M_WORK_NAME,
                ExistingWorkPolicy.REPLACE,
                next,
            )
        }

        fun enqueueImmediate(context: Context) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()
            val now = OneTimeWorkRequestBuilder<WidgetSyncWorker>()
                .setConstraints(constraints)
                .setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST)
                .build()
            WorkManager.getInstance(context.applicationContext).enqueueUniqueWork(
                IMMEDIATE_WORK_NAME,
                ExistingWorkPolicy.REPLACE,
                now,
            )
        }

        fun cancel(context: Context) {
            val wm = WorkManager.getInstance(context.applicationContext)
            wm.cancelUniqueWork(PERIODIC_WORK_NAME)
            wm.cancelUniqueWork(CHAIN_10M_WORK_NAME)
            wm.cancelUniqueWork(IMMEDIATE_WORK_NAME)
        }
    }
}
