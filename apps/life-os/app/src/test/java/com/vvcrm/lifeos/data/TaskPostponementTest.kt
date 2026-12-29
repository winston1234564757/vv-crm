package com.vvcrm.lifeos.data

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class TaskPostponementTest {
    @Test fun reviewRequiresActiveHighPriorityTaskWithThreeUnreviewedPostponements() {
        val task = LifeTask(id = "task", title = "Task", priority = 3, postponementCount = 3)
        assertTrue(task.needsPostponementReview())
        assertFalse(task.copy(postponementCount = 2).needsPostponementReview())
        assertFalse(task.copy(priority = 2).needsPostponementReview())
        assertFalse(task.copy(status = "done").needsPostponementReview())
        assertFalse(task.copy(postponementReason = "not_needed").needsPostponementReview())
    }
}
