package com.vvcrm.lifeos.data

import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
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
    fun `parses today and bootstrap payloads with defaults`() {
        val today = json.decodeFromString<DataEnvelope<LifeTodayResponse>>(
            """{"data":{"date":"2026-12-23","tasks_due":[],"finance_summary":null}}"""
        ).data
        assertEquals("2026-12-23", today.date)
        assertEquals(0, today.tasksDue.size)

        val bootstrap = json.decodeFromString<DataEnvelope<LifeBootstrapResponse>>(
            """{"data":{"settings":{"timezone":"Europe/Kyiv","week_starts_on":1,"today":"2026-12-23"},"accounts":[],"categories":[],"projects":[]}}"""
        ).data
        assertEquals("Europe/Kyiv", bootstrap.settings.timezone)
        assertEquals(1, bootstrap.settings.weekStartsOn)
    }

    @Test
    fun `parses api error envelope`() {
        val raw = """{"error":{"code":"FORBIDDEN_EMAIL","message":"Немає доступу"}}"""
        val error = json.decodeFromString<ApiErrorEnvelope>(raw).error
        assertEquals("FORBIDDEN_EMAIL", error.code)
        assertEquals("Немає доступу", error.message)
    }
}
