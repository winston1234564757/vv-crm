package com.vvcrm.lifeos.ui

import org.junit.Assert.*
import org.junit.Test
import com.vvcrm.lifeos.data.LifeTask
import java.time.Instant

class DashboardTest {
    @Test fun upcomingAppointmentsSurviveRestButPastAndClosedAreSkipped(){
        val now=Instant.parse("2026-12-31T07:00:00Z")
        val t=LifeTask(id="a",title="Крок",scheduledStart="2026-12-31T06:55:00Z",scheduledEnd="2026-12-31T07:15:00Z")
        val later=t.copy(id="b",scheduledStart="2026-12-31T07:05:00Z")
        assertEquals(t,nextFixedBlock(listOf(later,t),now))
        assertEquals(later,nextFixedBlock(listOf(t.copy(status="done"),later),now))
        assertNull(nextFixedBlock(listOf(t,later),now.plusSeconds(900)))
    }
    @Test fun featuredRespectsPhoneOrderAndNeverReintroducesHiddenTiles(){
        val order=listOf("habits","money","goals","debts","discipline")
        assertEquals(listOf(listOf("habits","money")),dashboardRows(order,true))
        assertEquals(listOf(listOf("goals","debts"), listOf("discipline")),dashboardRows(order,false))
    }
    @Test fun noForcedCardsOrDuplicates(){
        assertEquals(emptyList<List<String>>(),dashboardRows(emptyList(),true))
        assertEquals(listOf(listOf("shop")),dashboardRows(listOf("unknown","shop","shop"),true))
        assertTrue(dashboardRows(listOf("shop","shop"),false).isEmpty())
    }
}
