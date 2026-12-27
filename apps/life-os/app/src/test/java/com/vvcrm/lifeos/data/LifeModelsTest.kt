package com.vvcrm.lifeos.data

import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class LifeModelsTest {
    private val json = Json { ignoreUnknownKeys = true; explicitNulls = false }

    @Test
    fun `parses login session payload with snake case keys`() {
        val raw = """{"data":{"access_token":"a","refresh_token":"r","expires_at":1234567890,"email":"me@example.com"}}"""
        val session = json.decodeFromString<DataEnvelope<LifeSession>>(raw).data
        assertEquals("a", session.accessToken)
        assertEquals("r", session.refreshToken)
        assertEquals(1234567890L, session.expiresAtSeconds)
        assertEquals("me@example.com", session.email)
    }

    @Test
    fun `parses today and bootstrap payloads with typed projects and tasks`() {
        val today = json.decodeFromString<DataEnvelope<LifeTodayResponse>>(
            """{"data":{"date":"2026-12-26","tasks_due":[{"id":"t1","title":"Купити хліб","status":"todo","priority":2}],"time_blocks":[{"id":"t2","title":"Фокус","scheduled_start":"2026-12-26T08:00:00.000Z","scheduled_end":"2026-12-26T09:00:00.000Z"}],"finance_summary":null}}"""
        ).data
        assertEquals("2026-12-26", today.date)
        assertEquals(1, today.tasksDue.size)
        assertEquals("Купити хліб", today.tasksDue[0].title)
        assertEquals(1, today.timeBlocks.size)

        val bootstrap = json.decodeFromString<DataEnvelope<LifeBootstrapResponse>>(
            """{"data":{"settings":{"timezone":"Europe/Kyiv","week_starts_on":1,"today":"2026-12-26"},"accounts":[],"categories":[],"projects":[{"id":"p1","name":"Робота","sort_order":1}]}}"""
        ).data
        assertEquals("Europe/Kyiv", bootstrap.settings.timezone)
        assertEquals(1, bootstrap.settings.weekStartsOn)
        assertEquals(1, bootstrap.projects.size)
        assertEquals("Робота", bootstrap.projects[0].name)
    }

    @Test
    fun `parses tasks list detail and mutation payloads`() {
        val listRaw = """{"data":{"tasks":[{"id":"t1","title":"Звіт","status":"todo","due_date":"2026-12-30","recurrence_rule":{"freq":"monthly","interval":1}}]}}"""
        val list = json.decodeFromString<DataEnvelope<LifeTasksResponse>>(listRaw).data
        assertEquals(1, list.tasks.size)
        assertEquals("monthly", list.tasks[0].recurrenceRule?.freq)
        assertEquals(1, list.tasks[0].recurrenceRule?.interval)

        val detailRaw = """{"data":{"task":{"id":"t1","title":"Звіт"},"subtasks":[{"id":"s1","parent_task_id":"t1","title":"Крок 1"}]}}"""
        val detail = json.decodeFromString<DataEnvelope<LifeTaskDetailResponse>>(detailRaw).data
        assertEquals("t1", detail.task.id)
        assertEquals(1, detail.subtasks.size)
        assertEquals("t1", detail.subtasks[0].parentTaskId)

        val mutWithNext = json.decodeFromString<DataEnvelope<LifeTaskMutationResponse>>(
            """{"data":{"task":{"id":"t1","title":"Звіт","status":"done"},"next_task":{"id":"t2","title":"Звіт","status":"todo"}}}"""
        ).data
        assertNotNull(mutWithNext.nextTask)
        assertEquals("t2", mutWithNext.nextTask?.id)

        val mutWithoutNext = json.decodeFromString<DataEnvelope<LifeTaskMutationResponse>>(
            """{"data":{"task":{"id":"t1","title":"Звіт","status":"done"},"next_task":null}}"""
        ).data
        assertNull(mutWithoutNext.nextTask)
    }

    @Test
    fun `parses api error envelope with fieldErrors`() {
        val raw = """{"error":{"code":"VALIDATION_ERROR","message":"Некоректні дані","fieldErrors":{"title":"Обов'язково"}}}"""
        val error = json.decodeFromString<ApiErrorEnvelope>(raw).error
        assertEquals("VALIDATION_ERROR", error.code)
        assertEquals("Некоректні дані", error.message)
        assertEquals("Обов'язково", error.fieldErrors["title"])
    }
}
