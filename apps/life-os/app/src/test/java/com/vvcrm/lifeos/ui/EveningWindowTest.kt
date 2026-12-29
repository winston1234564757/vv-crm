package com.vvcrm.lifeos.ui

import java.time.LocalTime
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class EveningWindowTest {
    @Test fun defaultWindowIncludesStartAndExcludesEnd() {
        val window = EveningWindow()
        assertFalse(window.contains(LocalTime.of(17, 59)))
        assertTrue(window.contains(LocalTime.of(18, 0)))
        assertTrue(window.contains(LocalTime.of(21, 59)))
        assertFalse(window.contains(LocalTime.of(22, 0)))
    }

    @Test fun customWindowRejectsInvalidBounds() {
        assertFalse(EveningWindow("20:00", "18:00").isValid())
        assertFalse(EveningWindow("20:00", "20:00").isValid())
        assertFalse(EveningWindow("20:00", "24:00").isValid())
        assertTrue(EveningWindow("20:15", "21:00").contains(LocalTime.of(20, 15)))
    }
}
