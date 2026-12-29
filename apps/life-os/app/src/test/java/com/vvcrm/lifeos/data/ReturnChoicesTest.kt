package com.vvcrm.lifeos.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ReturnChoicesTest {
    private val tasks = listOf("a", "b", "previous", "c").map { LifeTask(id = it, title = it) }
    private val plan = ActionPlan(tasks.map { Suggestion(it, FocusReason.TODAY) }, null)

    @Test fun showsPreviousAndAtMostTwoDistinctAlternatives() {
        val (previous, alternatives, primary) = returnChoices(plan, "previous")
        assertEquals("previous", previous?.id)
        assertEquals("previous", primary?.id)
        assertEquals(listOf("a", "b"), alternatives.map { it.id })
    }

    @Test fun omitsUnavailablePreviousTask() {
        val (previous, alternatives, primary) = returnChoices(plan, "unavailable")
        assertNull(previous)
        assertEquals("a", primary?.id)
        assertEquals(listOf("b", "previous"), alternatives.map { it.id })
    }
}
