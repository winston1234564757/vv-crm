package com.vvcrm.lifeos.system

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import com.vvcrm.lifeos.R
import com.vvcrm.lifeos.data.WidgetLogic
import com.vvcrm.lifeos.ui.QuickWidgetSheetActivity

internal object WidgetUpdater {
    private val providers: List<Pair<Class<out AppWidgetProvider>, () -> AppWidgetProvider>> = listOf(
        NextActionWidget::class.java to { NextActionWidget() },
        MoneyWidget::class.java to { MoneyWidget() },
        GoalsWidget::class.java to { GoalsWidget() },
        CaptureWidget::class.java to { CaptureWidget() },
        TodayWidget::class.java to { TodayWidget() },
        StuckWidget::class.java to { StuckWidget() },
        UniversalWidget::class.java to { UniversalWidget() },
        HabitsWidget::class.java to { HabitsWidget() },
    )

    fun refreshAll(context: Context) {
        val appCtx = context.applicationContext
        val manager = AppWidgetManager.getInstance(appCtx)
        for ((cls, factory) in providers) {
            val ids = manager.getAppWidgetIds(ComponentName(appCtx, cls))
            if (ids.isEmpty()) continue
            factory().onUpdate(appCtx, manager, ids)
        }
    }
}

internal abstract class LifeWidgetProvider(private val widget: LifeWidget) : AppWidgetProvider() {

    override fun onEnabled(context: Context) {
        super.onEnabled(context)
        WidgetSyncWorker.schedule(context)
        WidgetSyncWorker.enqueueImmediate(context)
    }

    override fun onUpdate(context: Context, manager: AppWidgetManager, widgetIds: IntArray) {
        val store = WidgetSnapshotStore(context)
        val owner = store.readAnyOwner()
        val snap = owner?.let { store.read(it) }
        val stale = snap == null || (System.currentTimeMillis() - snap.fetchedAtMillis > 5 * 60_000L)
        if (stale) {
            WidgetSyncWorker.enqueueImmediate(context)
        }
        widgetIds.forEach { id ->
            onAppWidgetOptionsChanged(context, manager, id, manager.getAppWidgetOptions(id))
        }
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        manager: AppWidgetManager,
        id: Int,
        options: Bundle,
    ) {
        val store = WidgetSnapshotStore(context)
        val owner = store.readAnyOwner()
        val snap = owner?.let { store.read(it) }
        val views = when (widget) {
            LifeWidget.Capture -> renderCapture(context, id, snap)
            LifeWidget.Next -> renderNext(context, id, snap)
            LifeWidget.Today -> renderToday(context, id, snap)
            LifeWidget.Money -> renderMoney(context, id, snap)
            LifeWidget.Goals -> renderGoals(context, id, snap)
            LifeWidget.Stuck -> renderStuck(context, id, snap)
            LifeWidget.Universal -> renderUniversal(context, id, snap, options)
        }
        manager.updateAppWidget(id, views)
    }

    protected fun openSheetOrApp(context: Context, dest: LifeDestination, reqCode: Int) = when (dest) {
        LifeDestination.Expense -> QuickWidgetSheetActivity.pendingIntent(context, QuickWidgetSheetActivity.MODE_EXPENSE, reqCode)
        LifeDestination.Income -> QuickWidgetSheetActivity.pendingIntent(context, QuickWidgetSheetActivity.MODE_INCOME, reqCode)
        LifeDestination.Capture -> QuickWidgetSheetActivity.pendingIntent(context, QuickWidgetSheetActivity.MODE_INBOX, reqCode)
        LifeDestination.Task -> QuickWidgetSheetActivity.pendingIntent(context, QuickWidgetSheetActivity.MODE_TASK, reqCode)
        else -> LifeShortcutIntents.pending(context, dest)
    }

    private fun renderCapture(context: Context, widgetId: Int, snap: StoredWidgetSnapshot?): RemoteViews {
        val base = widgetId * 20 + 100
        return RemoteViews(context.packageName, R.layout.life_widget_capture_layout).apply {
            setOnClickPendingIntent(R.id.widget_root, LifeShortcutIntents.pending(context, LifeDestination.Today))
            setOnClickPendingIntent(R.id.capture_refresh, WidgetActionReceiver.refreshIntent(context, base + 1))
            setOnClickPendingIntent(
                R.id.capture_btn_expense,
                QuickWidgetSheetActivity.pendingIntent(context, QuickWidgetSheetActivity.MODE_EXPENSE, base + 2),
            )
            setOnClickPendingIntent(
                R.id.capture_btn_inbox,
                QuickWidgetSheetActivity.pendingIntent(context, QuickWidgetSheetActivity.MODE_INBOX, base + 3),
            )
            setOnClickPendingIntent(
                R.id.capture_btn_income,
                QuickWidgetSheetActivity.pendingIntent(context, QuickWidgetSheetActivity.MODE_INCOME, base + 4),
            )

            if (snap == null) {
                setTextViewText(R.id.capture_spent, "Life OS")
                setTextViewText(R.id.capture_meta, "Увійди в застосунок для синхронізації")
            } else {
                val spent = snap.data.money.spentTodayMinor
                setTextViewText(
                    R.id.capture_spent,
                    if (spent > 0L) "−${WidgetLogic.formatCompactMoney(spent)}" else "0 ₴ сьогодні",
                )
                val status = snap.statusNote ?: buildString {
                    append("Вхідні: ${snap.data.inboxCount}")
                    if (snap.offlineQueueCount > 0) append(" · Черга: ${snap.offlineQueueCount}")
                    val time = WidgetLogic.formatUpdatedTime(snap.fetchedAtMillis, snap.data.timezone)
                    if (time.isNotBlank()) append(" · $time")
                }
                setTextViewText(R.id.capture_meta, status)
            }
        }
    }

    private fun renderNext(context: Context, widgetId: Int, snap: StoredWidgetSnapshot?): RemoteViews {
        val base = widgetId * 20 + 200
        return RemoteViews(context.packageName, R.layout.life_widget_next_layout).apply {
            setOnClickPendingIntent(R.id.widget_root, LifeShortcutIntents.pending(context, LifeDestination.NextAction))
            setOnClickPendingIntent(R.id.next_refresh, WidgetActionReceiver.refreshIntent(context, base + 1))

            if (snap == null) {
                setTextViewText(R.id.next_mode_badge, "Life OS")
                setTextViewText(R.id.next_counter, "")
                setTextViewText(R.id.next_task_title, "Увійди в Life OS")
                setTextViewText(R.id.next_task_meta, "Щоб бачити фокус дня й закривати задачі")
                setViewVisibility(R.id.next_btn_done, View.GONE)
                setViewVisibility(R.id.next_btn_log, View.GONE)
                setTextViewText(R.id.next_btn_alt, "Відкрити")
                setOnClickPendingIntent(R.id.next_btn_alt, LifeShortcutIntents.pending(context, LifeDestination.Today))
                return@apply
            }

            val data = snap.data
            val task = WidgetLogic.resolveDisplayedTask(data.focus, snap.altTaskIndex)
            val candidatesCount = WidgetLogic.allFocusCandidates(data.focus).size
            setTextViewText(R.id.next_mode_badge, WidgetLogic.dayModeLabel(data.mode))
            setOnClickPendingIntent(R.id.next_mode_badge, WidgetActionReceiver.cycleModeIntent(context, base + 2))

            val totalToday = data.focus.openTodayCount + data.focus.doneTodayCount
            val counter = buildString {
                append("Сьогодні ${data.focus.doneTodayCount}/$totalToday")
                if (data.focus.overdueCount > 0) append(" · +${data.focus.overdueCount} простр.")
            }
            setTextViewText(R.id.next_counter, snap.statusNote ?: counter)

            if (task == null) {
                setTextViewText(R.id.next_task_title, "Усе головне на сьогодні зроблено")
                setTextViewText(R.id.next_task_meta, "Можна додати задачу або відпочити")
                setViewVisibility(R.id.next_btn_done, View.GONE)
                setViewVisibility(R.id.next_btn_log, View.GONE)
                setViewVisibility(R.id.next_btn_alt, View.VISIBLE)
                setTextViewText(R.id.next_btn_alt, "+ Задача")
                setOnClickPendingIntent(
                    R.id.next_btn_alt,
                    QuickWidgetSheetActivity.pendingIntent(context, QuickWidgetSheetActivity.MODE_TASK, base + 5),
                )
            } else {
                val step = WidgetLogic.stepMinutesFor(task)
                val effort = WidgetLogic.formatTaskEffort(task)
                setTextViewText(R.id.next_task_title, task.title)
                setTextViewText(
                    R.id.next_task_meta,
                    effort.ifBlank {
                        if (candidatesCount > 1) "Фокус ${snap.altTaskIndex + 1}/$candidatesCount" else "Наступний крок"
                    },
                )
                setViewVisibility(R.id.next_btn_done, View.VISIBLE)
                setViewVisibility(R.id.next_btn_log, View.VISIBLE)
                setViewVisibility(R.id.next_btn_alt, View.VISIBLE)
                setTextViewText(R.id.next_btn_done, "✓ Готово")
                setTextViewText(R.id.next_btn_log, "+$step хв")
                setTextViewText(R.id.next_btn_alt, if (candidatesCount > 1) "Інша →" else "+ Задача")

                setOnClickPendingIntent(
                    R.id.next_btn_done,
                    WidgetActionReceiver.completeTaskIntent(context, base + 3, task.id),
                )
                setOnClickPendingIntent(
                    R.id.next_btn_log,
                    WidgetActionReceiver.addMinutesIntent(context, base + 4, task.id, step),
                )
                setOnClickPendingIntent(
                    R.id.next_btn_alt,
                    if (candidatesCount > 1) {
                        WidgetActionReceiver.nextAltIntent(context, base + 5)
                    } else {
                        QuickWidgetSheetActivity.pendingIntent(context, QuickWidgetSheetActivity.MODE_TASK, base + 5)
                    },
                )
            }
        }
    }

    private fun renderToday(context: Context, widgetId: Int, snap: StoredWidgetSnapshot?): RemoteViews {
        val base = widgetId * 20 + 300
        return RemoteViews(context.packageName, R.layout.life_widget_today_layout).apply {
            setOnClickPendingIntent(R.id.widget_root, LifeShortcutIntents.pending(context, LifeDestination.Today))
            setOnClickPendingIntent(R.id.today_refresh, WidgetActionReceiver.refreshIntent(context, base + 1))
            setOnClickPendingIntent(R.id.today_tile_money, LifeShortcutIntents.pending(context, LifeDestination.Finance))
            setOnClickPendingIntent(R.id.today_tile_health, LifeShortcutIntents.pending(context, LifeDestination.Today))
            setOnClickPendingIntent(
                R.id.today_tile_inbox,
                QuickWidgetSheetActivity.pendingIntent(context, QuickWidgetSheetActivity.MODE_INBOX, base + 6),
            )
            setOnClickPendingIntent(
                R.id.today_btn_expense,
                QuickWidgetSheetActivity.pendingIntent(context, QuickWidgetSheetActivity.MODE_EXPENSE, base + 4),
            )
            setOnClickPendingIntent(
                R.id.today_btn_inbox,
                QuickWidgetSheetActivity.pendingIntent(context, QuickWidgetSheetActivity.MODE_INBOX, base + 5),
            )

            if (snap == null) {
                setTextViewText(R.id.today_mode_btn, "Life OS")
                setTextViewText(R.id.today_stats, "")
                setTextViewText(R.id.today_task_title, "Увійди в Life OS")
                setTextViewText(R.id.today_task_sub, "Торкнись, щоб відкрити застосунок")
                setViewVisibility(R.id.today_btn_done, View.GONE)
                setTextViewText(R.id.today_money_lbl, "Гроші")
                setTextViewText(R.id.today_money_val, "—")
                setTextViewText(R.id.today_health_val, "—")
                setTextViewText(R.id.today_inbox_val, "0")
                setViewVisibility(R.id.today_habits_row, View.GONE)
                return@apply
            }

            val data = snap.data
            setTextViewText(R.id.today_mode_btn, "${WidgetLogic.dayModeLabel(data.mode)} ▾")
            setOnClickPendingIntent(R.id.today_mode_btn, WidgetActionReceiver.cycleModeIntent(context, base + 2))

            val totalTasks = data.focus.openTodayCount + data.focus.doneTodayCount
            val stats = snap.statusNote ?: "Задач ${data.focus.doneTodayCount}/$totalTasks · Звички ${data.habits.doneCount}/${data.habits.totalCount}"
            setTextViewText(R.id.today_stats, stats)

            val task = WidgetLogic.resolveDisplayedTask(data.focus, snap.altTaskIndex)
            if (task == null) {
                setTextViewText(R.id.today_task_title, "Усе головне зроблено")
                setTextViewText(R.id.today_task_sub, "Натисни + щоб додати справу")
                setViewVisibility(R.id.today_btn_done, View.VISIBLE)
                setTextViewText(R.id.today_btn_done, "+")
                setOnClickPendingIntent(
                    R.id.today_btn_done,
                    QuickWidgetSheetActivity.pendingIntent(context, QuickWidgetSheetActivity.MODE_TASK, base + 3),
                )
            } else {
                setTextViewText(R.id.today_task_title, task.title)
                val effort = WidgetLogic.formatTaskEffort(task)
                setTextViewText(R.id.today_task_sub, effort.ifBlank { "Головна справа зараз" })
                setViewVisibility(R.id.today_btn_done, View.VISIBLE)
                setTextViewText(R.id.today_btn_done, "✓")
                setOnClickPendingIntent(
                    R.id.today_btn_done,
                    WidgetActionReceiver.completeTaskIntent(context, base + 3, task.id),
                )
            }

            // 3 Bento tiles
            val hasFree = data.money.freeUntilNextMinor != null
            setTextViewText(R.id.today_money_lbl, if (hasFree) "Вільно" else "Баланс")
            setTextViewText(
                R.id.today_money_val,
                (data.money.freeUntilNextMinor ?: data.money.balanceMinor)?.let { WidgetLogic.formatCompactMoney(it) } ?: "—",
            )
            setTextViewText(
                R.id.today_health_val,
                data.health.stepsToday?.let { "$it" } ?: "—",
            )
            setTextViewText(
                R.id.today_inbox_val,
                if (snap.offlineQueueCount > 0) "${data.inboxCount}+${snap.offlineQueueCount}" else "${data.inboxCount}",
            )

            // 1-tap Habits strip inside Today widget (up to 2 active habits)
            val habits = data.habits.items
            if (habits.isEmpty()) {
                setViewVisibility(R.id.today_habits_row, View.GONE)
            } else {
                setViewVisibility(R.id.today_habits_row, View.VISIBLE)
                val slots = listOf(R.id.today_habit_0, R.id.today_habit_1)
                for (i in 0 until 2) {
                    val h = habits.getOrNull(i)
                    if (h == null) {
                        setViewVisibility(slots[i], View.GONE)
                    } else {
                        setViewVisibility(slots[i], View.VISIBLE)
                        val badge = WidgetLogic.habitTierShortLabel(h.complexityTier, h.kind, h.tierLevel)
                        val prefix = if (h.tierLevel > 0) "$badge " else "○ "
                        setTextViewText(slots[i], "$prefix${h.title}")
                        setInt(
                            slots[i],
                            "setBackgroundResource",
                            if (h.tierLevel > 0) R.drawable.life_widget_pill_green else R.drawable.life_widget_pill_soft,
                        )
                        setOnClickPendingIntent(
                            slots[i],
                            WidgetActionReceiver.cycleHabitIntent(
                                context = context,
                                reqCode = base + 8 + i,
                                habitId = h.id,
                                complexityTier = h.complexityTier,
                                kind = h.kind,
                                currentTier = h.tierLevel,
                            ),
                        )
                    }
                }
            }
        }
    }

    private fun renderMoney(context: Context, widgetId: Int, snap: StoredWidgetSnapshot?): RemoteViews {
        val base = widgetId * 20 + 400
        return RemoteViews(context.packageName, R.layout.life_widget_money_layout).apply {
            setOnClickPendingIntent(R.id.widget_root, LifeShortcutIntents.pending(context, LifeDestination.Finance))
            setOnClickPendingIntent(R.id.money_refresh, WidgetActionReceiver.refreshIntent(context, base + 1))
            setOnClickPendingIntent(R.id.money_btn_switch, WidgetActionReceiver.toggleMoneyMetricIntent(context, base + 2))
            setOnClickPendingIntent(
                R.id.money_btn_expense,
                QuickWidgetSheetActivity.pendingIntent(context, QuickWidgetSheetActivity.MODE_EXPENSE, base + 3),
            )
            setOnClickPendingIntent(
                R.id.money_btn_income,
                QuickWidgetSheetActivity.pendingIntent(context, QuickWidgetSheetActivity.MODE_INCOME, base + 4),
            )

            if (snap == null) {
                setTextViewText(R.id.money_label, "Гроші сьогодні")
                setTextViewText(R.id.money_updated, "")
                setTextViewText(R.id.money_amount, "Увійди в Life OS")
                setTextViewText(R.id.money_spent_today, "—")
                setTextViewText(R.id.money_secondary_label, "Найближчий платіж")
                setTextViewText(R.id.money_secondary_value, "—")
                return@apply
            }

            val prefs = FinancialWidgetPreferences(context).read(snap.ownerEmail)
            val money = snap.data.money
            val showForecast = prefs.metric == FinancialWidgetMetric.Forecast && money.freeUntilNextMinor != null
            val amountMinor = if (showForecast) money.freeUntilNextMinor else money.balanceMinor
            val nextDate = WidgetLogic.formatShortDate(money.nextPaymentDate)

            val label = when {
                showForecast && nextDate.isNotBlank() -> "Вільно до $nextDate"
                showForecast -> "Вільно до платежу"
                else -> "Загальний баланс"
            }
            setTextViewText(R.id.money_label, label)
            setTextViewText(
                R.id.money_updated,
                snap.statusNote ?: WidgetLogic.formatUpdatedTime(snap.fetchedAtMillis, snap.data.timezone),
            )
            setTextViewText(
                R.id.money_amount,
                amountMinor?.let { WidgetLogic.formatCompactMoney(it) } ?: "Немає рахунків",
            )
            setTextViewText(
                R.id.money_spent_today,
                if (money.spentTodayMinor > 0L) "−${WidgetLogic.formatCompactMoney(money.spentTodayMinor)}" else "0 ₴",
            )

            // Right bento tile: show alternative metric, debt total, or next payment date
            when {
                nextDate.isNotBlank() -> {
                    setTextViewText(R.id.money_secondary_label, "Платіж $nextDate")
                    val altVal = if (showForecast) money.balanceMinor else money.freeUntilNextMinor
                    setTextViewText(
                        R.id.money_secondary_value,
                        altVal?.let { WidgetLogic.formatCompactMoney(it) } ?: "За планом",
                    )
                }
                money.totalDebtMinor > 0L -> {
                    setTextViewText(R.id.money_secondary_label, "Залишок боргів")
                    setTextViewText(R.id.money_secondary_value, WidgetLogic.formatCompactMoney(money.totalDebtMinor))
                }
                else -> {
                    setTextViewText(R.id.money_secondary_label, if (showForecast) "Загальний баланс" else "Платежі")
                    setTextViewText(
                        R.id.money_secondary_value,
                        if (showForecast && money.balanceMinor != null) WidgetLogic.formatCompactMoney(money.balanceMinor) else "Без прострочень",
                    )
                }
            }

            setTextViewText(
                R.id.money_btn_switch,
                if (showForecast) "⇄ Баланс" else "⇄ Вільно",
            )
        }
    }

    private fun renderGoals(context: Context, widgetId: Int, snap: StoredWidgetSnapshot?): RemoteViews {
        val base = widgetId * 20 + 500
        val rowIds = listOf(R.id.goal_row_0, R.id.goal_row_1, R.id.goal_row_2)
        val titleIds = listOf(R.id.goal_title_0, R.id.goal_title_1, R.id.goal_title_2)
        val pctIds = listOf(R.id.goal_pct_0, R.id.goal_pct_1, R.id.goal_pct_2)
        val barIds = listOf(R.id.goal_bar_0, R.id.goal_bar_1, R.id.goal_bar_2)

        return RemoteViews(context.packageName, R.layout.life_widget_goals_layout).apply {
            setOnClickPendingIntent(R.id.widget_root, LifeShortcutIntents.pending(context, LifeDestination.Plans))
            setOnClickPendingIntent(R.id.goals_refresh, WidgetActionReceiver.refreshIntent(context, base + 1))

            val goals = snap?.data?.goals.orEmpty()
            if (snap == null || goals.isEmpty()) {
                setViewVisibility(R.id.goals_empty, View.VISIBLE)
                setTextViewText(
                    R.id.goals_empty,
                    if (snap == null) "Увійди в Life OS, щоб бачити прогрес цілей" else "Додай активні цілі у розділі «Плани»",
                )
                rowIds.forEach { setViewVisibility(it, View.GONE) }
                return@apply
            }

            setViewVisibility(R.id.goals_empty, View.GONE)
            setTextViewText(R.id.goals_title, snap.statusNote ?: "Мої цілі · ${goals.size}")
            for (i in 0 until 3) {
                val goal = goals.getOrNull(i)
                if (goal == null) {
                    setViewVisibility(rowIds[i], View.GONE)
                } else {
                    setViewVisibility(rowIds[i], View.VISIBLE)
                    setTextViewText(titleIds[i], goal.title)
                    setTextViewText(pctIds[i], "${goal.progressPct}%")
                    setProgressBar(barIds[i], 100, goal.progressPct.coerceIn(0, 100), false)
                }
            }
        }
    }

    private fun renderStuck(context: Context, widgetId: Int, snap: StoredWidgetSnapshot?): RemoteViews {
        val base = widgetId * 20 + 600
        return RemoteViews(context.packageName, R.layout.life_widget_stuck_layout).apply {
            setOnClickPendingIntent(R.id.widget_root, LifeShortcutIntents.pending(context, LifeDestination.Stuck))
            setOnClickPendingIntent(R.id.stuck_refresh, WidgetActionReceiver.refreshIntent(context, base + 1))
            setOnClickPendingIntent(
                R.id.stuck_btn_thought,
                QuickWidgetSheetActivity.pendingIntent(context, QuickWidgetSheetActivity.MODE_INBOX, base + 4),
            )

            if (snap == null) {
                setTextViewText(R.id.stuck_task_title, "Увійди в Life OS")
                setTextViewText(R.id.stuck_sub, "Швидкий вихід із прокрастинації")
                setViewVisibility(R.id.stuck_btn_10m, View.GONE)
                setViewVisibility(R.id.stuck_btn_easy, View.GONE)
                return@apply
            }

            val focus = snap.data.focus
            val activeTask = if (snap.stuckEasyMode && focus.stuckEasy != null) focus.stuckEasy else focus.primary ?: focus.stuckEasy
            setTextViewText(
                R.id.stuck_sub,
                snap.statusNote ?: if (snap.stuckEasyMode && focus.stuckEasy != null) "Легкий крок ≤20 хв" else "Зроби лише 10 хв без тиску",
            )

            if (activeTask == null) {
                setTextViewText(R.id.stuck_task_title, "Немає відкритих справ — видихни")
                setViewVisibility(R.id.stuck_btn_10m, View.GONE)
                setViewVisibility(R.id.stuck_btn_easy, View.GONE)
            } else {
                setTextViewText(R.id.stuck_task_title, activeTask.title)
                setViewVisibility(R.id.stuck_btn_10m, View.VISIBLE)
                setOnClickPendingIntent(
                    R.id.stuck_btn_10m,
                    WidgetActionReceiver.addMinutesIntent(context, base + 2, activeTask.id, 10),
                )
                val hasEasy = focus.stuckEasy != null && focus.primary != null && focus.stuckEasy.id != focus.primary.id
                setViewVisibility(R.id.stuck_btn_easy, if (hasEasy) View.VISIBLE else View.GONE)
                if (hasEasy) {
                    setTextViewText(R.id.stuck_btn_easy, if (snap.stuckEasyMode) "Головна →" else "Легша →")
                    setOnClickPendingIntent(R.id.stuck_btn_easy, WidgetActionReceiver.toggleStuckEasyIntent(context, base + 3))
                }
            }
        }
    }

    private fun renderUniversal(
        context: Context,
        widgetId: Int,
        snap: StoredWidgetSnapshot?,
        options: Bundle,
    ): RemoteViews {
        val base = widgetId * 20 + 700
        val width = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH)
        val buttons = DeviceActions.buttons(context)
        val btnIds = listOf(R.id.universal_btn_0, R.id.universal_btn_1, R.id.universal_btn_2)

        return RemoteViews(context.packageName, R.layout.life_widget_universal_layout).apply {
            setOnClickPendingIntent(R.id.widget_root, LifeShortcutIntents.pending(context, LifeDestination.Today))
            setOnClickPendingIntent(R.id.universal_refresh, WidgetActionReceiver.refreshIntent(context, base + 1))

            if (snap == null) {
                setTextViewText(R.id.universal_status, "Увійди в Life OS для живих показників")
            } else {
                val data = snap.data
                val moneyStr = (data.money.freeUntilNextMinor ?: data.money.balanceMinor)
                    ?.let { WidgetLogic.formatCompactMoney(it) } ?: "—"
                val totalTasks = data.focus.openTodayCount + data.focus.doneTodayCount
                val status = snap.statusNote
                    ?: "${WidgetLogic.dayModeLabel(data.mode)} · Задач ${data.focus.doneTodayCount}/$totalTasks · $moneyStr"
                setTextViewText(R.id.universal_status, status)
            }

            buttons.forEachIndexed { i, action ->
                val visible = when (i) {
                    0 -> true
                    1 -> width == 0 || width >= 180
                    else -> width == 0 || width >= 240
                }
                setViewVisibility(btnIds[i], if (visible) View.VISIBLE else View.GONE)
                if (visible) {
                    setTextViewText(btnIds[i], action.label)
                    setOnClickPendingIntent(btnIds[i], openSheetOrApp(context, action.destination, base + 2 + i))
                }
            }
        }
    }
}

internal class NextActionWidget : LifeWidgetProvider(LifeWidget.Next)
internal class MoneyWidget : LifeWidgetProvider(LifeWidget.Money)
internal class GoalsWidget : LifeWidgetProvider(LifeWidget.Goals)
internal class CaptureWidget : LifeWidgetProvider(LifeWidget.Capture)
internal class TodayWidget : LifeWidgetProvider(LifeWidget.Today)
internal class StuckWidget : LifeWidgetProvider(LifeWidget.Stuck)
internal class UniversalWidget : LifeWidgetProvider(LifeWidget.Universal)

/** 8th widget: 1-tap Elastic Habits tracker right on the Android home screen. */
internal class HabitsWidget : AppWidgetProvider() {
    override fun onEnabled(context: Context) {
        super.onEnabled(context)
        WidgetSyncWorker.schedule(context)
        WidgetSyncWorker.enqueueImmediate(context)
    }

    override fun onUpdate(context: Context, manager: AppWidgetManager, widgetIds: IntArray) {
        val store = WidgetSnapshotStore(context)
        val owner = store.readAnyOwner()
        val snap = owner?.let { store.read(it) }
        if (snap == null || (System.currentTimeMillis() - snap.fetchedAtMillis > 5 * 60_000L)) {
            WidgetSyncWorker.enqueueImmediate(context)
        }
        val rowIds = listOf(R.id.habit_row_0, R.id.habit_row_1, R.id.habit_row_2)
        val titleIds = listOf(R.id.habit_title_0, R.id.habit_title_1, R.id.habit_title_2)
        val streakIds = listOf(R.id.habit_streak_0, R.id.habit_streak_1, R.id.habit_streak_2)
        val badgeIds = listOf(R.id.habit_badge_0, R.id.habit_badge_1, R.id.habit_badge_2)

        for (widgetId in widgetIds) {
            val base = widgetId * 20 + 800
            val views = RemoteViews(context.packageName, R.layout.life_widget_habits_layout).apply {
                setOnClickPendingIntent(R.id.widget_root, LifeShortcutIntents.pending(context, LifeDestination.Today))
                setOnClickPendingIntent(R.id.habits_refresh, WidgetActionReceiver.refreshIntent(context, base + 1))

                val items = snap?.data?.habits?.items.orEmpty()
                if (snap == null || items.isEmpty()) {
                    setTextViewText(R.id.habits_title, "Звички сьогодні")
                    setViewVisibility(R.id.habits_empty, View.VISIBLE)
                    setTextViewText(
                        R.id.habits_empty,
                        if (snap == null) "Увійди в Life OS, щоб відмічати звички" else "Додай звички в Life OS, щоб відмічати їх в 1 тап",
                    )
                    rowIds.forEach { setViewVisibility(it, View.GONE) }
                } else {
                    setViewVisibility(R.id.habits_empty, View.GONE)
                    setTextViewText(
                        R.id.habits_title,
                        snap.statusNote ?: "Звички сьогодні · ${snap.data.habits.doneCount}/${snap.data.habits.totalCount}",
                    )
                    for (i in 0 until 3) {
                        val habit = items.getOrNull(i)
                        if (habit == null) {
                            setViewVisibility(rowIds[i], View.GONE)
                        } else {
                            setViewVisibility(rowIds[i], View.VISIBLE)
                            setTextViewText(titleIds[i], habit.title)
                            setTextViewText(streakIds[i], if (habit.streak > 0) "🔥${habit.streak}" else "")
                            val badgeLabel = WidgetLogic.habitTierShortLabel(habit.complexityTier, habit.kind, habit.tierLevel)
                            setTextViewText(badgeIds[i], badgeLabel)
                            setInt(
                                badgeIds[i],
                                "setBackgroundResource",
                                if (habit.tierLevel > 0) R.drawable.life_widget_pill_green else R.drawable.life_widget_pill_soft,
                            )
                            val tapIntent = WidgetActionReceiver.cycleHabitIntent(
                                context = context,
                                reqCode = base + 2 + i,
                                habitId = habit.id,
                                complexityTier = habit.complexityTier,
                                kind = habit.kind,
                                currentTier = habit.tierLevel,
                            )
                            setOnClickPendingIntent(rowIds[i], tapIntent)
                            setOnClickPendingIntent(badgeIds[i], tapIntent)
                        }
                    }
                }
            }
            manager.updateAppWidget(widgetId, views)
        }
    }
}
