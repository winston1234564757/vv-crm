package com.vvcrm.lifeos.data

import java.io.File
import kotlinx.serialization.json.Json
import org.junit.Assert.*
import org.junit.Test

class ExpenseOptionTest {
    @Test fun sharedServerOptions() {
        val file = generateSequence(File("").absoluteFile) { it.parentFile }
            .map { it.resolve("tests/fixtures/life-os/expense-options.json") }.first { it.exists() }
        val items = Json.decodeFromString<List<ExpenseOption>>(file.readText())
        assertEquals(listOf("Пальне", "Кава", "Здоров'я"),
            items.rankedExpenses(setOf("Пальне"), "").map { it.name })
        assertEquals("health", items.rankedExpenses(emptySet(), "здоров’я").single().id)
        assertEquals(0, items.rankedExpenses(emptySet(), "Борги").size)
    }
}
