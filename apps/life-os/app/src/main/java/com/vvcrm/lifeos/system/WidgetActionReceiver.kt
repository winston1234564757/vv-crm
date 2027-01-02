package com.vvcrm.lifeos.system

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.vvcrm.lifeos.data.LifeStorage
import com.vvcrm.lifeos.data.WidgetLogic
import com.vvcrm.lifeos.health.SessionCoordinator
import com.vvcrm.lifeos.network.ApiResult
import com.vvcrm.lifeos.network.LifeApiClient
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.util.concurrent.ConcurrentHashMap

/**
 * Handles all 1-tap interactive actions directly on Life OS home-screen widgets
 * (complete task, log minutes, cycle focus alternative, cycle OS mode, log elastic habit,
 * toggle money metric, refresh) without launching MainActivity WebView.
 */
class WidgetActionReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        val appCtx = context.applicationContext

        // Guard against rapid double-taps on network mutations
        val dedupeKey = "$action:${intent.getStringExtra(EXTRA_TASK_ID).orEmpty()}:${intent.getStringExtra(EXTRA_HABIT_ID).orEmpty()}"
        val nowMs = System.currentTimeMillis()
        val prevMs = inFlightGuards[dedupeKey]
        val isLocalOnly = action == ACTION_NEXT_ALT || action == ACTION_TOGGLE_STUCK_EASY || action == ACTION_TOGGLE_MONEY_METRIC
        if (!isLocalOnly && prevMs != null && nowMs - prevMs < 1_500L) return
        if (!isLocalOnly) inFlightGuards[dedupeKey] = nowMs

        val pendingResult = goAsync()
        scope.launch {
            try {
                handleAction(appCtx, action, intent)
            } finally {
                if (!isLocalOnly) inFlightGuards.remove(dedupeKey)
                pendingResult.finish()
            }
        }
    }

    private suspend fun handleAction(context: Context, action: String, intent: Intent) {
        val storage = LifeStorage(context)
        val store = WidgetSnapshotStore(context)
        val session = storage.loadSession()
        if (session == null) {
            store.clear()
            WidgetUpdater.refreshAll(context)
            return
        }

        val email = session.email
        val snapshot = store.read(email)

        when (action) {
            ACTION_NEXT_ALT -> {
                val total = snapshot?.data?.focus?.let { WidgetLogic.allFocusCandidates(it).size } ?: 0
                store.cycleAltIndex(email, total)
                WidgetUpdater.refreshAll(context)
                return
            }

            ACTION_TOGGLE_STUCK_EASY -> {
                store.toggleStuckEasy(email)
                WidgetUpdater.refreshAll(context)
                return
            }

            ACTION_TOGGLE_MONEY_METRIC -> {
                val prefs = FinancialWidgetPreferences(context)
                val current = prefs.read(email)
                val nextMetric = if (current.metric == FinancialWidgetMetric.Forecast) {
                    FinancialWidgetMetric.Balance
                } else {
                    FinancialWidgetMetric.Forecast
                }
                prefs.save(email, current.copy(metric = nextMetric, allowHome = true))
                WidgetUpdater.refreshAll(context)
                return
            }

            ACTION_REFRESH -> {
                store.setStatusNote(email, "Оновлюю…")
                WidgetUpdater.refreshAll(context)
                WidgetSyncWorker.syncOnce(context)
                return
            }

            ACTION_COMPLETE_TASK -> {
                val taskId = intent.getStringExtra(EXTRA_TASK_ID)?.takeIf { it.isNotBlank() } ?: return
                store.setStatusNote(email, "Завершую…")
                WidgetUpdater.refreshAll(context)
                val ok = callWithAuth(storage) { api, token ->
                    api.updateTask(token, taskId, buildJsonObject { put("status", "done") })
                }
                if (ok) {
                    WidgetSyncWorker.syncOnce(context)
                } else {
                    store.setStatusNote(email, "Не вдалося завершити")
                    WidgetUpdater.refreshAll(context)
                }
            }

            ACTION_ADD_MINUTES -> {
                val taskId = intent.getStringExtra(EXTRA_TASK_ID)?.takeIf { it.isNotBlank() } ?: return
                val minutes = intent.getIntExtra(EXTRA_MINUTES, 15).coerceIn(1, 240)
                store.setStatusNote(email, "+$minutes хв…")
                WidgetUpdater.refreshAll(context)
                val ok = callWithAuth(storage) { api, token ->
                    api.logTaskMinutes(token, taskId, minutes)
                }
                if (ok) {
                    WidgetSyncWorker.syncOnce(context)
                } else {
                    store.setStatusNote(email, "Помилка мережі")
                    WidgetUpdater.refreshAll(context)
                }
            }

            ACTION_CYCLE_MODE -> {
                val currentMode = snapshot?.data?.mode ?: "steady"
                val nextMode = WidgetLogic.nextDayMode(currentMode)
                store.setStatusNote(email, "${WidgetLogic.dayModeLabel(nextMode)}…")
                WidgetUpdater.refreshAll(context)
                val ok = callWithAuth(storage) { api, token ->
                    api.setDayMode(token, nextMode, snapshot?.data?.today?.takeIf { it.isNotBlank() })
                }
                if (ok) {
                    WidgetSyncWorker.syncOnce(context)
                } else {
                    store.setStatusNote(email, "Не вдалося змінити режим")
                    WidgetUpdater.refreshAll(context)
                }
            }

            ACTION_CYCLE_HABIT -> {
                val habitId = intent.getStringExtra(EXTRA_HABIT_ID)?.takeIf { it.isNotBlank() } ?: return
                val complexityTier = intent.getIntExtra(EXTRA_HABIT_COMPLEXITY, 1)
                val kind = intent.getStringExtra(EXTRA_HABIT_KIND) ?: "boolean"
                val currentTier = intent.getIntExtra(EXTRA_HABIT_TIER, 0)
                val nextTier = WidgetLogic.nextHabitTier(complexityTier, kind, currentTier)
                store.setStatusNote(email, "Зберігаю звичку…")
                WidgetUpdater.refreshAll(context)
                val ok = callWithAuth(storage) { api, token ->
                    api.logHabitTier(token, habitId, nextTier, snapshot?.data?.today?.takeIf { it.isNotBlank() })
                }
                if (ok) {
                    WidgetSyncWorker.syncOnce(context)
                } else {
                    store.setStatusNote(email, "Помилка мережі")
                    WidgetUpdater.refreshAll(context)
                }
            }
        }
    }

    private suspend fun <T> callWithAuth(
        storage: LifeStorage,
        block: suspend (LifeApiClient, String) -> ApiResult<T>,
    ): Boolean {
        val api = LifeApiClient()
        var session = when (val fresh = SessionCoordinator.ensureFresh(storage, api)) {
            is ApiResult.Success -> fresh.value
            is ApiResult.Error -> return false
        }
        var result = block(api, session.accessToken)
        if (result is ApiResult.Error && result.httpStatus == 401) {
            val refreshed = SessionCoordinator.ensureFresh(
                storage = storage,
                api = api,
                forceRefresh = true,
                expectedEmail = session.email,
            )
            if (refreshed is ApiResult.Success) {
                session = refreshed.value
                result = block(api, session.accessToken)
            }
        }
        return result is ApiResult.Success
    }

    companion object {
        private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
        private val inFlightGuards = ConcurrentHashMap<String, Long>()

        const val ACTION_REFRESH = "com.vvcrm.lifeos.widget.REFRESH"
        const val ACTION_COMPLETE_TASK = "com.vvcrm.lifeos.widget.COMPLETE_TASK"
        const val ACTION_ADD_MINUTES = "com.vvcrm.lifeos.widget.ADD_MINUTES"
        const val ACTION_NEXT_ALT = "com.vvcrm.lifeos.widget.NEXT_ALT"
        const val ACTION_TOGGLE_STUCK_EASY = "com.vvcrm.lifeos.widget.TOGGLE_STUCK_EASY"
        const val ACTION_CYCLE_MODE = "com.vvcrm.lifeos.widget.CYCLE_MODE"
        const val ACTION_CYCLE_HABIT = "com.vvcrm.lifeos.widget.CYCLE_HABIT"
        const val ACTION_TOGGLE_MONEY_METRIC = "com.vvcrm.lifeos.widget.TOGGLE_MONEY_METRIC"

        private const val EXTRA_TASK_ID = "task_id"
        private const val EXTRA_MINUTES = "minutes"
        private const val EXTRA_HABIT_ID = "habit_id"
        private const val EXTRA_HABIT_COMPLEXITY = "habit_complexity"
        private const val EXTRA_HABIT_KIND = "habit_kind"
        private const val EXTRA_HABIT_TIER = "habit_tier"

        private fun buildPending(context: Context, requestCode: Int, intent: Intent): PendingIntent =
            PendingIntent.getBroadcast(
                context,
                requestCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )

        fun refreshIntent(context: Context, reqCode: Int): PendingIntent =
            buildPending(context, reqCode, Intent(context, WidgetActionReceiver::class.java).setAction(ACTION_REFRESH))

        fun completeTaskIntent(context: Context, reqCode: Int, taskId: String): PendingIntent =
            buildPending(
                context,
                reqCode,
                Intent(context, WidgetActionReceiver::class.java)
                    .setAction(ACTION_COMPLETE_TASK)
                    .putExtra(EXTRA_TASK_ID, taskId),
            )

        fun addMinutesIntent(context: Context, reqCode: Int, taskId: String, minutes: Int): PendingIntent =
            buildPending(
                context,
                reqCode,
                Intent(context, WidgetActionReceiver::class.java)
                    .setAction(ACTION_ADD_MINUTES)
                    .putExtra(EXTRA_TASK_ID, taskId)
                    .putExtra(EXTRA_MINUTES, minutes),
            )

        fun nextAltIntent(context: Context, reqCode: Int): PendingIntent =
            buildPending(context, reqCode, Intent(context, WidgetActionReceiver::class.java).setAction(ACTION_NEXT_ALT))

        fun toggleStuckEasyIntent(context: Context, reqCode: Int): PendingIntent =
            buildPending(
                context,
                reqCode,
                Intent(context, WidgetActionReceiver::class.java).setAction(ACTION_TOGGLE_STUCK_EASY),
            )

        fun cycleModeIntent(context: Context, reqCode: Int): PendingIntent =
            buildPending(context, reqCode, Intent(context, WidgetActionReceiver::class.java).setAction(ACTION_CYCLE_MODE))

        fun cycleHabitIntent(
            context: Context,
            reqCode: Int,
            habitId: String,
            complexityTier: Int,
            kind: String,
            currentTier: Int,
        ): PendingIntent =
            buildPending(
                context,
                reqCode,
                Intent(context, WidgetActionReceiver::class.java)
                    .setAction(ACTION_CYCLE_HABIT)
                    .putExtra(EXTRA_HABIT_ID, habitId)
                    .putExtra(EXTRA_HABIT_COMPLEXITY, complexityTier)
                    .putExtra(EXTRA_HABIT_KIND, kind)
                    .putExtra(EXTRA_HABIT_TIER, currentTier),
            )

        fun toggleMoneyMetricIntent(context: Context, reqCode: Int): PendingIntent =
            buildPending(
                context,
                reqCode,
                Intent(context, WidgetActionReceiver::class.java).setAction(ACTION_TOGGLE_MONEY_METRIC),
            )
    }
}
