package com.vvcrm.lifeos.data

import kotlinx.serialization.json.*
import org.junit.Assert.*
import org.junit.Test

class ProjectScopeTest {
    @Test fun ideaReviewDoesNotStartAProject() {
        val now = 1806134400000L
        val idea = ProjectIdea("Test").defer(now)
        val box = Incubator(limit = 4, ideas = listOf(idea))
        assertEquals(259200000L, idea.reviewAt - now)
        assertEquals(listOf(idea),box.pending(emptyList()))
        assertTrue(box.pending(listOf(LifeProject(idea.id,"Started"))).isEmpty())
        assertTrue(box.pending(listOf(LifeProject(idea.id,"Archived",archivedAt = "2027-01-01"))).isEmpty())
    }

    private val original = ProjectPassport(
        criteria = listOf("A","A","B").map { ProjectCheckpoint(it,true) },
        stages = listOf(ProjectCheckpoint("Launch",true)), baseline = listOf("A","B","C"),
        budgetMinor = 12345, hidden = listOf("budget"), fields = listOf(ProjectField("Users","10")),
        notes = "private", later = listOf(ProjectCheckpoint("Next")),
    )

    @Test fun checklistsCompareTitlesWithMultiplicity() {
        assertEquals(ProjectScope(listOf(1), listOf("C")), original.scopeChanges())
        assertEquals(ProjectScope(emptyList(), emptyList()), original.copy(baseline=listOf("B","A","A")).scopeChanges())
    }

    @Test fun templateKeepsStructureOnly() {
        val fresh = original.asTemplate()
        assertTrue(fresh.criteria.none { it.done } && fresh.stages.none { it.done })
        assertEquals(listOf(ProjectField("Users")),fresh.fields)
        assertTrue(fresh.notes.isEmpty() && fresh.later.isEmpty() && fresh.baseline.isEmpty())
        assertNull(fresh.budgetMinor)
        assertEquals(listOf("budget"),fresh.hidden)
    }

    @Test fun editingHiddenBudgetPreservesAmount() {
        val body = projectUpdateJson(passport=original)["passport"]!!.jsonObject
        assertEquals(12345L,body["budget_minor"]!!.jsonPrimitive.long)
        assertEquals(original,Json.decodeFromJsonElement(ProjectPassport.serializer(),body))
    }
}
