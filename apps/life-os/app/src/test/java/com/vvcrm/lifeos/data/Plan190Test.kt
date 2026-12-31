package com.vvcrm.lifeos.data

import kotlinx.serialization.json.*
import org.junit.Assert.*
import org.junit.Test

class Plan190Test {
    @Test fun overviewIsOptionalAndReadsTheServerQueue(){
        val legacy="""{"body":{"items":[],"widgets":[],"auto":true,"name":"","city":"","limit":0,"sleep":0,"night":"","habits":[]},"revision":1,"date":"2026-12-31","progress":{},"completed":0}"""
        assertTrue(Json.decodeFromString(DayPlan.serializer(),legacy).areaOverview.isEmpty())
        val data=legacy.dropLast(1)+""","areaOverview":[{"area":"car","priority":true,"summary":"Авто","queue":[{"id":"t","title":"Сервіс","linked":true,"due":""}],"overdue":0,"today":0,"week":[0,0,0,0,0,1,0],"habitCount":1,"habitsDone":1,"latest":null}]}"""
        val row=Json.decodeFromString(DayPlan.serializer(),data).areaOverview.single()
        assertTrue(row.queue.single().linked)
        assertEquals(1,row.week.sum())
    }
    @Test fun clearingCalendarSelectionSendsAnExplicitEmptyList(){
        val value=Json.encodeToJsonElement(BudgetDraft.serializer(),BudgetDraft(3,30,emptyList(),emptyList()))
        assertEquals(JsonArray(emptyList()),value.jsonObject["occurrences"])
    }

    @Test fun menuConfirmationSpendsStockOnceAndKeepsOtherEntries(){
        val body=Json.decodeFromString(Board.serializer(),"""{"items":[],"widgets":[],"auto":true,"name":"","city":"","limit":0,"sleep":0,"night":"","habits":[]}""")
        val base=body.copy(kitchen=Kitchen(listOf(StockLine("Молоко",1.0,"л")),listOf(MenuLine("recipe","2026-12-31",2))))
        val preview=KitchenPreview(emptyList(),emptyList(),0,listOf(Ingredient("Рис",125.0,"г")),emptyList(),emptyList())
        val day=DayPlan(base,3,"2026-12-31",emptyMap(),0,kitchenPreview=preview)
        val next=requireNotNull(day.packMenu())
        assertTrue(next.kitchen.stock.isEmpty())
        assertTrue(next.kitchen.menu.single().packed)
        assertEquals("Рис",next.journal.single().title)
        assertNull(day.copy(body=next).packMenu())
        assertNull(day.copy(kitchenPreview=preview.copy(missing=1)).packMenu())
    }

    @Test fun reservedGiftKeepsCardAndOmitsUnusedRecipeData(){
        val e=JournalEntry(area="people",kind="gift",title="Подарунок",day="2026-12-31",estimate=12500,
            due="2027-01-05",detail=EntryDetail(card="card",reserve=true))
        assertTrue(e.valid(e.day))
        assertFalse(e.copy(due="").valid(e.day))
        val json=Json {encodeDefaults=true}.encodeToJsonElement(JournalEntry.serializer(),e).jsonObject
        assertEquals("card",json.getValue("detail").jsonObject.getValue("card").jsonPrimitive.content)
        assertFalse("cook" in json)
    }
}
