package com.vvcrm.lifeos.data

import kotlinx.serialization.json.*
import org.junit.Assert.*
import org.junit.Test
import java.time.LocalDate

class JournalTest {
    @Test fun projectExpenseWireContract() {
        val row=JournalEntry(area="car",kind="repair",day=day,title="Test",expenseProject="p")
        fun payload(item:JournalEntry)=board.withEntry(item).payload(3)["body"]!!.jsonObject["journal"]!!.jsonArray.single().jsonObject
        assertEquals("p",payload(row)["expenseProject"]!!.jsonPrimitive.content)
        assertEquals("",payload(row.copy(expenseProject=""))["expenseProject"]!!.jsonPrimitive.content)
        assertFalse(payload(recipe).containsKey("expenseProject"))
        val totals=Json.decodeFromString<ProjectCost>("""{"spent":65432,"remaining":-5432,"entries":["a"]}""")
        assertEquals(-5432L,totals.remaining)
        assertEquals(65432L,totals.spent)
    }
    @Test fun expenseIsStableForOneTimeItemsButNotRecipeTemplates() {
        val item = JournalEntry(area="car",kind="repair",day="2027-01-02",title="Test")
        listOf("repair","service","wish","buy").forEach { assertEquals(item.id,item.copy(kind=it).expenseId()) }
        assertNull(item.copy(kind="recipe").expenseId())
    }
    private val day="2027-01-02"
    private val recipe=JournalEntry(area="kitchen",kind="recipe",title="Каша",day=day,value=2,
        ingredients=listOf(Ingredient("Крупа",125.0,"г"),Ingredient("Молоко",0.4,"л")))
    private val board=Board(emptyList(),emptyList(),true,"","",0,0,"",emptyList())
    @Test fun sharedPlanContract() {
        val encoded=board.withEntry(recipe).payload(3)["body"]!!.jsonObject
        val entry=encoded["journal"]!!.jsonArray.single().jsonObject
        assertFalse(entry.containsKey("estimate"))
        assertFalse(entry.containsKey("source"))
        assertTrue(entry.containsKey("completed"))
        assertTrue(entry.containsKey("archived"))
        assertEquals(JsonNull,encoded["phoneWidgets"])
        assertEquals(recipe,Json.decodeFromJsonElement<Board>(encoded).journal.single())
        assertTrue(Json.decodeFromJsonElement<Board>(JsonObject(encoded-"journal")).journal.isEmpty())
        assertEquals(1,board.withEntry(recipe).withEntry(recipe.copy(text="Інший опис")).journal.size)
    }
    @Test fun portionsMatchWeb() {
        val list=recipe.shopping(3,day)
        assertEquals(listOf("187,5 г · Каша","0,6 л · Каша"),list.map { it.text })
        assertTrue(list.all { it.source==recipe.id && it.valid(day) && it.estimate==null && it.kind=="buy" })
        assertTrue(recipe.shopping(0,day).isEmpty())
        assertEquals(2,recipe.value)
    }
    @Test fun validation() {
        assertTrue(recipe.valid(day))
        assertFalse(recipe.copy(estimate=-1).valid(day))
        assertFalse(recipe.copy(area="money").valid(day))
        assertFalse(recipe.copy(value=0).valid(day))
        assertFalse(recipe.copy(day="2026-02-29").valid(day))
        assertFalse(recipe.copy(day="2027-01-03").valid(day))
    }
    @Test fun linkedTaskAndDates() {
        val row=JournalEntry(area="people",kind="promise",title="Прочитати",day="2026-12-26")
        assertNull(row.task(null).dueDate)
        val task=LifeTask(id=row.id,title=row.title,status="done",completedAt="2027-01-01T22:30:00Z")
        assertFalse(row.isPending(mapOf(task.id to task)))
        val energy=listOf(2,5,1).map { JournalEntry(area="health",kind="energy",title="Ранок",day=day,value=it,archived=it==1) }
        val result=journalStats(energy+row,LocalDate.parse(day),1,mapOf(task.id to task),"Europe/Kyiv")
        assertEquals(JournalStats(1,0,0,0,3.5,1),result)
        assertNull(journalStats(energy,LocalDate.parse(day).minusDays(1),7,emptyMap(),"Europe/Kyiv").energy)
    }
}
