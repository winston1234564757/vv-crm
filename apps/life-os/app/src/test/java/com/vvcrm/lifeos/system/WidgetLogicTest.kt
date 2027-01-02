package com.vvcrm.lifeos.system

import com.vvcrm.lifeos.data.WidgetFocusData
import com.vvcrm.lifeos.data.WidgetLogic
import com.vvcrm.lifeos.data.WidgetSummaryData
import com.vvcrm.lifeos.data.WidgetTaskItem
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class WidgetLogicTest {
    private val json = Json { ignoreUnknownKeys = true; isLenient = true; explicitNulls = false }

    @Test
    fun `nextDayMode cycles through all 5 OS modes deterministically`() {
        assertEquals("shop", WidgetLogic.nextDayMode("steady"))
        assertEquals("deep", WidgetLogic.nextDayMode("shop"))
        assertEquals("heavy_shift", WidgetLogic.nextDayMode("deep"))
        assertEquals("rest", WidgetLogic.nextDayMode("heavy_shift"))
        assertEquals("steady", WidgetLogic.nextDayMode("rest"))
        assertEquals("steady", WidgetLogic.nextDayMode("unknown"))
    }

    @Test
    fun `nextHabitTier toggles boolean or limit habits and cycles elastic habits`() {
        // Simple tier-1 or limit habits toggle 0 <-> 2
        assertEquals(2, WidgetLogic.nextHabitTier(complexityTier = 1, kind = "boolean", currentTier = 0))
        assertEquals(0, WidgetLogic.nextHabitTier(complexityTier = 1, kind = "boolean", currentTier = 2))
        assertEquals(2, WidgetLogic.nextHabitTier(complexityTier = 3, kind = "limit", currentTier = 0))
        assertEquals(0, WidgetLogic.nextHabitTier(complexityTier = 3, kind = "limit", currentTier = 2))

        // Elastic tier 2/3 habits cycle 0 -> 1 -> 2 -> 3 -> 0
        assertEquals(1, WidgetLogic.nextHabitTier(complexityTier = 2, kind = "count", currentTier = 0))
        assertEquals(2, WidgetLogic.nextHabitTier(complexityTier = 2, kind = "count", currentTier = 1))
        assertEquals(3, WidgetLogic.nextHabitTier(complexityTier = 2, kind = "count", currentTier = 2))
        assertEquals(0, WidgetLogic.nextHabitTier(complexityTier = 2, kind = "count", currentTier = 3))
    }

    @Test
    fun `resolveDisplayedTask wraps through primary and alternatives`() {
        val t1 = WidgetTaskItem(id = "1", title = "Головна", complexityTier = 1)
        val t2 = WidgetTaskItem(id = "2", title = "Друга", complexityTier = 2)
        val t3 = WidgetTaskItem(id = "3", title = "Третя", complexityTier = 3)
        val focus = WidgetFocusData(primary = t1, alternatives = listOf(t2, t3))

        assertEquals(t1, WidgetLogic.resolveDisplayedTask(focus, 0))
        assertEquals(t2, WidgetLogic.resolveDisplayedTask(focus, 1))
        assertEquals(t3, WidgetLogic.resolveDisplayedTask(focus, 2))
        assertEquals(t1, WidgetLogic.resolveDisplayedTask(focus, 3))
        assertNull(WidgetLogic.resolveDisplayedTask(WidgetFocusData(), 0))
    }

    @Test
    fun `stepMinutesFor returns 30 for tier-3 monoliths and 15 otherwise`() {
        assertEquals(30, WidgetLogic.stepMinutesFor(WidgetTaskItem(id = "1", title = "Моноліт", complexityTier = 3)))
        assertEquals(15, WidgetLogic.stepMinutesFor(WidgetTaskItem(id = "2", title = "Фокус", complexityTier = 2)))
        assertEquals(15, WidgetLogic.stepMinutesFor(WidgetTaskItem(id = "3", title = "Швидка", complexityTier = 1)))
    }

    @Test
    fun `formatCompactMoney renders integer minor UAH cleanly without floating point`() {
        assertEquals("12 450 ₴", WidgetLogic.formatCompactMoney(1_245_000L))
        assertEquals("12 450,50 ₴", WidgetLogic.formatCompactMoney(1_245_050L))
        assertEquals("-420 ₴", WidgetLogic.formatCompactMoney(-42_000L))
        assertEquals("0 ₴", WidgetLogic.formatCompactMoney(0L))
    }

    @Test
    fun `decodes server widget-summary JSON payload cleanly`() {
        val raw = """
            {
              "generated_at": "2027-01-02T09:30:00.000Z",
              "today": "2027-01-02",
              "timezone": "Europe/Kyiv",
              "mode": "shop",
              "focus": {
                "primary": {
                  "id": "11111111-1111-4111-8111-111111111111",
                  "title": "Замовити дисплей",
                  "priority": 2,
                  "due_date": "2027-01-02",
                  "estimated_minutes": 15,
                  "logged_minutes": 0,
                  "complexity_tier": 1,
                  "area": "shop"
                },
                "alternatives": [],
                "stuck_easy": null,
                "reason": "SHOP_WINDOW",
                "open_today_count": 4,
                "done_today_count": 2,
                "overdue_count": 1
              },
              "money": {
                "balance_minor": 1245000,
                "free_until_next_minor": 845000,
                "next_payment_date": "2027-01-05",
                "spent_today_minor": 42000,
                "overdue_payments_count": 0,
                "has_accounts": true
              },
              "habits": {
                "done_count": 1,
                "total_count": 3,
                "items": [
                  { "id": "h1", "title": "Вода", "area": "health", "kind": "count", "complexity_tier": 2, "tier_level": 1, "streak": 5 }
                ]
              },
              "goals": [
                { "id": "g1", "title": "Закрити борги", "area": "finance", "progress_pct": 42 }
              ],
              "health": { "steps_today": 6420, "sleep_minutes": 440 },
              "inbox_count": 3,
              "quick_capture": {
                "accounts": [{ "id": "a1", "name": "Моно" }],
                "expense_categories": [{ "id": "c1", "name": "Продукти" }],
                "income_categories": [{ "id": "c2", "name": "Виплата" }]
              }
            }
        """.trimIndent()

        val parsed = json.decodeFromString<WidgetSummaryData>(raw)
        assertEquals("shop", parsed.mode)
        assertEquals("Замовити дисплей", parsed.focus.primary?.title)
        assertEquals(845000L, parsed.money.freeUntilNextMinor)
        assertEquals(6420, parsed.health.stepsToday)
        assertEquals("Продукти", parsed.quickCapture.expenseCategories.first().name)
    }

    @Test
    fun `financial widget settings show amounts on home screen by default per owner decision`() {
        val defaults = FinancialWidgetSettings()
        assertTrue(defaults.allowHome)
        assertEquals(FinancialWidgetMetric.Forecast, defaults.metric)
    }

    @Test
    fun `mergeCategoriesWithCatalog expands single DB category with full 20-item catalog without duplicates`() {
        val onlyGroceries = listOf(com.vvcrm.lifeos.data.WidgetCategoryItem(id = "cat-1", name = "Продукти"))
        val merged = WidgetLogic.mergeCategoriesWithCatalog("expense", onlyGroceries)
        assertEquals(20, merged.size)
        assertEquals("cat-1", merged.first().id)
        assertEquals("Продукти", merged.first().name)
        assertEquals(1, merged.count { it.name == "Продукти" })
        assertTrue(merged.any { it.name == "Кава" && it.id == null })
    }
}
