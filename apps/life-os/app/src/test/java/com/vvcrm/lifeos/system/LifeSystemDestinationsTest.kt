package com.vvcrm.lifeos.system

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class LifeSystemDestinationsTest {
    @Test fun everyDestinationHasADistinctActionAndUnknownActionsAreIgnored() {
        val actions = LifeDestination.entries.map(LifeShortcutIntents::action)
        assertEquals(LifeDestination.entries.size, actions.distinct().size)
        LifeDestination.entries.forEach { destination ->
            assertEquals(destination, LifeShortcutIntents.parseAction(LifeShortcutIntents.action(destination)))
        }
        assertNull(LifeShortcutIntents.parseAction(null))
        assertNull(LifeShortcutIntents.parseAction("android.intent.action.VIEW"))
        assertNull(LifeShortcutIntents.parseAction("com.vvcrm.lifeos.open.unknown"))
    }

    @Test fun eachOfSevenWidgetsHasAFirstAction() {
        assertEquals(7, LifeWidget.entries.size)
        LifeWidget.entries.forEach { widget -> assertNotNull(widget.primary.destination) }
    }
}
