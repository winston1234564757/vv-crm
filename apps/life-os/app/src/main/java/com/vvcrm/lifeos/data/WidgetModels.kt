package com.vvcrm.lifeos.data

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

@Serializable
data class WidgetTaskItem(
    val id: String,
    val title: String,
    val priority: Int = 0,
    @SerialName("due_date") val dueDate: String? = null,
    @SerialName("estimated_minutes") val estimatedMinutes: Int? = null,
    @SerialName("logged_minutes") val loggedMinutes: Int = 0,
    @SerialName("complexity_tier") val complexityTier: Int = 1,
    val area: String? = null,
)

@Serializable
data class WidgetFocusData(
    val primary: WidgetTaskItem? = null,
    val alternatives: List<WidgetTaskItem> = emptyList(),
    @SerialName("stuck_easy") val stuckEasy: WidgetTaskItem? = null,
    val reason: String = "QUIET",
    @SerialName("open_today_count") val openTodayCount: Int = 0,
    @SerialName("done_today_count") val doneTodayCount: Int = 0,
    @SerialName("overdue_count") val overdueCount: Int = 0,
)

@Serializable
data class WidgetMoneyData(
    @SerialName("balance_minor") val balanceMinor: Long? = null,
    @SerialName("free_until_next_minor") val freeUntilNextMinor: Long? = null,
    @SerialName("next_payment_date") val nextPaymentDate: String? = null,
    @SerialName("spent_today_minor") val spentTodayMinor: Long = 0L,
    @SerialName("total_debt_minor") val totalDebtMinor: Long = 0L,
    @SerialName("overdue_payments_count") val overduePaymentsCount: Int = 0,
    @SerialName("has_accounts") val hasAccounts: Boolean = false,
)

@Serializable
data class WidgetHabitItem(
    val id: String,
    val title: String,
    val area: String = "personal",
    val kind: String = "boolean",
    @SerialName("complexity_tier") val complexityTier: Int = 1,
    @SerialName("tier_level") val tierLevel: Int = 0,
    val streak: Int = 0,
)

@Serializable
data class WidgetHabitsData(
    @SerialName("done_count") val doneCount: Int = 0,
    @SerialName("total_count") val totalCount: Int = 0,
    val items: List<WidgetHabitItem> = emptyList(),
)

@Serializable
data class WidgetGoalItem(
    val id: String,
    val title: String,
    val area: String = "personal",
    @SerialName("progress_pct") val progressPct: Int = 0,
)

@Serializable
data class WidgetHealthData(
    @SerialName("steps_today") val stepsToday: Int? = null,
    @SerialName("sleep_minutes") val sleepMinutes: Int? = null,
)

@Serializable
data class WidgetRefItem(
    val id: String,
    val name: String,
)

@Serializable
data class WidgetCategoryItem(
    val id: String? = null,
    val name: String,
)

@Serializable
data class WidgetQuickCaptureData(
    val accounts: List<WidgetRefItem> = emptyList(),
    @SerialName("expense_categories") val expenseCategories: List<WidgetCategoryItem> = emptyList(),
    @SerialName("income_categories") val incomeCategories: List<WidgetCategoryItem> = emptyList(),
)

@Serializable
data class WidgetSummaryData(
    @SerialName("generated_at") val generatedAt: String = "",
    val today: String = "",
    val timezone: String = "Europe/Kyiv",
    val mode: String = "steady",
    val focus: WidgetFocusData = WidgetFocusData(),
    val money: WidgetMoneyData = WidgetMoneyData(),
    val habits: WidgetHabitsData = WidgetHabitsData(),
    val goals: List<WidgetGoalItem> = emptyList(),
    val health: WidgetHealthData = WidgetHealthData(),
    @SerialName("inbox_count") val inboxCount: Int = 0,
    @SerialName("quick_capture") val quickCapture: WidgetQuickCaptureData = WidgetQuickCaptureData(),
)

@Serializable
data class WidgetHabitLogResponse(
    @SerialName("habit_id") val habitId: String,
    val day: String,
    @SerialName("tier_level") val tierLevel: Int,
)

@Serializable
data class WidgetDayModeResponse(
    val mode: String,
    val day: String,
)

@Serializable
data class WidgetLogMinutesResponse(
    @SerialName("task_id") val taskId: String,
    @SerialName("logged_minutes") val loggedMinutes: Int,
    @SerialName("applied_delta") val appliedDelta: Int,
)

object WidgetLogic {
    private val MODE_ORDER = listOf("steady", "shop", "deep", "heavy_shift", "rest")
    private val timeFmt = DateTimeFormatter.ofPattern("HH:mm")

    val DEFAULT_EXPENSE_CATEGORIES: List<String> = listOf(
        "Продукти", "Кава", "Кафе й доставка", "Дім", "Оренда житла", "Комунальні послуги",
        "Зв’язок та інтернет", "Транспорт", "Авто", "Пальне", "Здоров’я", "Догляд за собою",
        "Одяг і взуття", "Спорт", "Освіта", "Підписки", "Дозвілля", "Подарунки", "Благодійність", "Інше",
    )

    val DEFAULT_INCOME_CATEGORIES: List<String> = listOf(
        "Зарплата", "Підробіток", "Оренда", "Відсотки", "Інші доходи",
    )

    fun mergeCategoriesWithCatalog(
        kind: String,
        serverItems: List<WidgetCategoryItem>,
    ): List<WidgetCategoryItem> {
        val norm = { s: String -> s.trim().lowercase().replace('’', '\'').replace('ʼ', '\'') }
        val result = mutableListOf<WidgetCategoryItem>()
        val seen = mutableSetOf<String>()
        for (item in serverItems) {
            val k = norm(item.name)
            if (k.isNotBlank() && seen.add(k)) result.add(item)
        }
        val fallback = if (kind == "income") DEFAULT_INCOME_CATEGORIES else DEFAULT_EXPENSE_CATEGORIES
        if (result.size < 3) {
            for (name in fallback) {
                val k = norm(name)
                if (seen.add(k)) result.add(WidgetCategoryItem(id = null, name = name))
            }
        }
        return result
    }

    fun nextDayMode(current: String): String {
        val idx = MODE_ORDER.indexOf(current)
        if (idx < 0) return MODE_ORDER.first()
        return MODE_ORDER[(idx + 1) % MODE_ORDER.size]
    }

    fun dayModeLabel(mode: String): String = when (mode) {
        "shop" -> "На зміні"
        "deep" -> "Фокус"
        "heavy_shift" -> "Важка зміна"
        "rest" -> "Вихідний"
        else -> "Звичайний"
    }

    fun nextHabitTier(complexityTier: Int, kind: String, currentTier: Int): Int {
        if (complexityTier <= 1 || kind == "limit") {
            return if (currentTier > 0) 0 else 2
        }
        return when (currentTier) {
            0 -> 1
            1 -> 2
            2 -> 3
            else -> 0
        }
    }

    fun habitTierShortLabel(complexityTier: Int, kind: String, tierLevel: Int): String {
        if (complexityTier <= 1 || kind == "limit") {
            return if (tierLevel > 0) "✓" else "—"
        }
        return when (tierLevel) {
            1 -> "М"
            2 -> "Н"
            3 -> "М+"
            else -> "—"
        }
    }

    fun allFocusCandidates(focus: WidgetFocusData): List<WidgetTaskItem> {
        val list = mutableListOf<WidgetTaskItem>()
        if (focus.primary != null) list.add(focus.primary)
        for (alt in focus.alternatives) {
            if (list.none { it.id == alt.id }) list.add(alt)
        }
        return list
    }

    fun resolveDisplayedTask(focus: WidgetFocusData, altIndex: Int): WidgetTaskItem? {
        val candidates = allFocusCandidates(focus)
        if (candidates.isEmpty()) return null
        val safeIdx = ((altIndex % candidates.size) + candidates.size) % candidates.size
        return candidates[safeIdx]
    }

    fun stepMinutesFor(task: WidgetTaskItem?): Int =
        if (task != null && task.complexityTier >= 3) 30 else 15

    fun formatTaskEffort(task: WidgetTaskItem): String {
        val est = task.estimatedMinutes
        val logged = task.loggedMinutes
        return when {
            task.complexityTier >= 3 && est != null && est > 0 ->
                "${formatMinutesShort(logged)} / ${formatMinutesShort(est)}"
            logged > 0 && est != null -> "${formatMinutesShort(logged)} / ${formatMinutesShort(est)}"
            logged > 0 -> "Зроблено ${formatMinutesShort(logged)}"
            est != null -> formatMinutesShort(est)
            else -> ""
        }
    }

    fun formatMinutesShort(minutes: Int): String {
        if (minutes < 60) return "${minutes} хв"
        val h = minutes / 60
        val m = minutes % 60
        return if (m == 0) "${h} год" else "${h}г ${m}хв"
    }

    fun formatCompactMoney(minor: Long): String {
        val negative = minor < 0
        val abs = if (negative) -minor else minor
        val whole = abs / 100
        val frac = abs % 100
        val grouped = whole.toString().reversed().chunked(3).joinToString(" ").reversed()
        val prefix = if (negative) "-" else ""
        return if (frac == 0L) {
            "$prefix$grouped ₴"
        } else {
            "$prefix$grouped,${frac.toString().padStart(2, '0')} ₴"
        }
    }

    fun formatShortDate(isoDate: String?): String {
        if (isoDate.isNullOrBlank() || isoDate.length < 10) return ""
        val day = isoDate.substring(8, 10)
        val month = isoDate.substring(5, 7)
        return "$day.$month"
    }

    fun formatUpdatedTime(fetchedAtMillis: Long, timezone: String): String {
        if (fetchedAtMillis <= 0L) return ""
        return runCatching {
            val zone = runCatching { ZoneId.of(timezone) }.getOrElse { ZoneId.systemDefault() }
            Instant.ofEpochMilli(fetchedAtMillis).atZone(zone).format(timeFmt)
        }.getOrDefault("")
    }
}
