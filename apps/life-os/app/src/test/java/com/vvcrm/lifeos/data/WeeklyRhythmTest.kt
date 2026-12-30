package com.vvcrm.lifeos.data

import org.junit.Test
import org.junit.Assert.*

class WeeklyRhythmTest {
    @Test fun collectionTracksChangesWithoutCopyingTheTask() {
        val rule=TaskCollection("c","Сьогодні","дім","todo","p",true,true)
        val task=LifeTask(id="t",title="Купити лампу",projectId="p",priority=3)
        assertTrue(rule.matches(task,"Дім",setOf("t")))
        assertFalse(rule.matches(task.copy(status="done"),"Дім",setOf("t")))
        assertFalse(rule.matches(task.copy(priority=1),"Дім",setOf("t")))
        assertFalse(rule.matches(task,"Дім",emptySet()))
    }
    @Test fun shiftIsReversibleAndDoesNotCompleteStrategy() {
        val plan = WeeklyRhythm()
        val busy = plan.changeShift("2026-12-29")
        assertEquals(0, busy.completed("2026-12-29"))
        assertEquals(plan, busy.changeShift("2026-12-29"))
    }
    @Test fun mondayResetsWeeklyCounterAndUndoRemovesOneBlock() {
        val date = "2027-01-04"
        val p = WeeklyRhythm().addBlock("2027-01-03").addBlock(date).addBlock(date).addBlock("2027-01-05")
        assertEquals(2, p.completed(date))
        assertEquals(1, p.undoBlock(date).completed(date))
    }
}
