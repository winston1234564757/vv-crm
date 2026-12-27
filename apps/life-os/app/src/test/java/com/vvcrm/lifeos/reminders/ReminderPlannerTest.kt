package com.vvcrm.lifeos.reminders

import com.vvcrm.lifeos.data.LifeTask
import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.Instant

class ReminderPlannerTest {
    @Test
    fun `plans only active future reminders sorted by time`() {
        val now = Instant.parse("2026-12-26T10:00:00Z").toEpochMilli()
        val tasks = listOf(
            LifeTask(id = "past", title = "Минула", status = "todo", remindAt = "2026-12-26T09:59:59Z"),
            LifeTask(id = "exact", title = "Рівно зараз", status = "todo", remindAt = "2026-12-26T10:00:00Z"),
            LifeTask(id = "done", title = "Виконана", status = "done", remindAt = "2026-12-26T12:00:00Z"),
            LifeTask(id = "cancelled", title = "Скасована", status = "cancelled", remindAt = "2026-12-26T12:00:00Z"),
            LifeTask(id = "bad", title = "Невалідна", status = "todo", remindAt = "oops"),
            LifeTask(id = "later", title = "Пізніше", status = "todo", remindAt = "2026-12-26T14:00:00+02:00"),
            LifeTask(id = "soon", title = "Скоро", status = "todo", remindAt = "2026-12-26T11:00:00Z"),
        )
        val planned = planTaskReminders(tasks, now)
        assertEquals(2, planned.size)
        assertEquals("soon", planned[0].taskId)
        assertEquals("later", planned[1].taskId)
    }
}
