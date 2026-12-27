package com.vvcrm.lifeos.data

import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class TaskPayloadsTest {
    @Test
    fun `taskCreateJson includes id and omits blank nullable fields`() {
        val obj = taskCreateJson(
            id = "uuid-1",
            data = TaskFormData(
                title = "  Тест  ",
                notes = "   ",
                priority = 2,
                dueDate = "2026-12-26",
            ),
        )
        assertEquals("uuid-1", obj["id"]?.jsonPrimitive?.content)
        assertEquals("Тест", obj["title"]?.jsonPrimitive?.content)
        assertEquals("2", obj["priority"]?.jsonPrimitive?.content)
        assertEquals("2026-12-26", obj["due_date"]?.jsonPrimitive?.content)
        assertFalse(obj.containsKey("notes"))
        assertFalse(obj.containsKey("recurrence_rule"))
    }

    @Test
    fun `taskUpdateJson serializes explicit nulls for clearing fields`() {
        val obj = taskUpdateJson(
            data = TaskFormData(
                title = "Оновлено",
                notes = null,
                dueDate = null,
                recurrenceFreq = null,
            ),
            status = "done",
        )
        assertTrue(obj["notes"] is JsonNull)
        assertTrue(obj["due_date"] is JsonNull)
        assertTrue(obj["recurrence_rule"] is JsonNull)
        assertEquals("done", obj["status"]?.jsonPrimitive?.content)
        assertTrue(obj.toString().contains(""""recurrence_rule":null"""))
    }

    @Test
    fun `taskRecurrenceJson builds rule object`() {
        val rule = taskRecurrenceJson("monthly", 2).jsonObject
        assertEquals("monthly", rule["freq"]?.jsonPrimitive?.content)
        assertEquals("2", rule["interval"]?.jsonPrimitive?.content)
        assertTrue(taskRecurrenceJson(null, 1) is JsonNull)
    }

    @Test
    fun `project payloads serialize cleanly`() {
        val create = projectCreateJson("p1", "  Дім  ")
        assertEquals("p1", create["id"]?.jsonPrimitive?.content)
        assertEquals("Дім", create["name"]?.jsonPrimitive?.content)

        val update = projectUpdateJson(archived = true)
        assertEquals(JsonPrimitive(true), update["archived"])
        assertFalse(update.containsKey("name"))
    }
}
