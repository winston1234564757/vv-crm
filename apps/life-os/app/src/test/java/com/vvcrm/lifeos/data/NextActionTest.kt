package com.vvcrm.lifeos.data

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File
import java.time.OffsetDateTime
import java.time.ZoneId

class NextActionTest {
    @Serializable
    private data class Case(
        val name: String,
        val now: String,
        val tasks: List<LifeTask>,
        val ready: List<String>,
        val reason: String?,
        val next: String?,
    )

    @Test
    fun sharedExamples() {
        val file = generateSequence(File("").absoluteFile) { it.parentFile }
            .map { it.resolve("tests/fixtures/life-os/next-action.json") }.first { it.exists() }
        val cases = Json.decodeFromString<List<Case>>(file.readText())
        for (case in cases) {
            val now = OffsetDateTime.parse(case.now).toInstant()
            val plan = nextActions(case.tasks, setOf("archived"), now, ZoneId.of("Europe/Kyiv"))
            assertEquals(case.name, case.ready, plan.ready.map { it.task.id })
            assertEquals(case.name, case.reason, plan.ready.firstOrNull()?.reason?.name)
            assertEquals(case.name, case.next, plan.upcoming?.id)
        }
    }
}
