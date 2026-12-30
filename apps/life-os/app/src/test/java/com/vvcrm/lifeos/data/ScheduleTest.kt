package com.vvcrm.lifeos.data

import kotlinx.serialization.json.*
import org.junit.Assert.*
import org.junit.Test

class ScheduleTest {
    private val create=ScheduleForm("a","2026-12-31",amount="1 250,50",category="Кава")
    @Test fun retryKeepsBothIdsAndMinorUnits(){
        val request=ScheduleRequest()
        val options=listOf(ExpenseOption(name="Кава"))
        val payload=request.prepare(create,options)!!
        assertEquals("125050",payload["amount_minor"]!!.jsonPrimitive.content)
        assertEquals("Кава",payload["new_category"]!!.jsonPrimitive.content)
        assertEquals(payload,request.prepare(create,options))
        assertNotEquals(payload["id"],request.prepare(create.copy(note="Інший"),options)!!["id"])
    }
    @Test fun categoryAndDateValidation(){
        val options=listOf(ExpenseOption("existing","Кава"))
        assertNull(create.payload(emptyList(),"r","c"))
        assertNull(create.copy(end="2026-12-30").payload(options,"r","c"))
        assertNull(create.copy(amount="-1").payload(options,"r","c"))
        val p=create.copy(category="",custom=" кава ").payload(options,"r","c")!!
        assertEquals("existing",p["category_id"]!!.jsonPrimitive.content)
        assertFalse(p.containsKey("new_category"))
    }
    @Test fun commandsNeverSendAnAmount(){
        val row=Schedule("r","expense",5000,"a","c","2026-12-30","monthly",1)
        assertEquals(setOf("date","action","id"),row.command(false).keys)
        assertEquals(setOf("action","id"),row.command(true).keys)
    }
    @Test fun payoutUsesTheOriginalSourceOnly(){
        val payment=Json.decodeFromString<PendingPayout>("""{"id":"p","amount_minor":14420,"date":"2026-12-30","method":null}""")
        val payload=payment.confirmation("a","c")
        assertEquals(setOf("source_id","account_id","category_id"),payload.keys)
        assertEquals("p",payload["source_id"]!!.jsonPrimitive.content)
        assertEquals(14420L,payment.amount)
    }
}
