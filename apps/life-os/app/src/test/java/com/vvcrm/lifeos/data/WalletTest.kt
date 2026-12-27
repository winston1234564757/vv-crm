package com.vvcrm.lifeos.data

import org.junit.Assert.*
import org.junit.Test
import kotlinx.serialization.json.*

class WalletTest {
    @Test fun paymentsRequireAccountAndOnlyReducePrincipal() {
        val p = WalletDraft("payment","id","1000",limit=80000,fee="50",estimate=15000)
        assertNull(p.payload("2026-12-27"))
        val d=p.copy(account="cash")
        val body=d.payload("2026-12-27")!!
        assertEquals("cash",body["account_id"]!!.jsonPrimitive.content)
        assertEquals(80000L,d.split()!!.principal)
        assertEquals(5000L,body["fee_minor"]!!.jsonPrimitive.long)
        assertNull(d.copy(amount="1000.01").split())
        assertEquals(10000L,d.copy(amount="100",fee="",manual="200").split()!!.carry)
        assertNull(d.copy(manual="bad").split())
    }
    @Test fun validatesMoneyAndKeepsId() {
        val draft = WalletDraft("expense", "a", "15,05", account = "cash", category = "food")
        val body = draft.payload("2026-12-27")!!
        assertEquals("a", body["id"]!!.jsonPrimitive.content)
        assertEquals(1505L, body["amount_minor"]!!.jsonPrimitive.long)
        assertNull(draft.copy(amount="0").payload("2026-12-27"))
        assertNull(draft.copy(amount="0.123").payload("2026-12-27"))
        assertNull(draft.copy(category="").payload("2026-12-27"))
        assertNull(draft.copy(amount="9999999999999999").payload("2026-12-27"))
    }

    @Test fun accountAndDebt() {
        val a = WalletDraft("account","b","0",name="Mono")
        assertEquals(0L, a.payload("2026-12-27")!!["opening_balance_minor"]!!.jsonPrimitive.long)
        assertNull(a.copy(kind="debt").payload("2026-12-27"))
        val d = a.copy(kind="debt", amount="100", rate="12,5")
        assertEquals(1250, d.payload("2026-12-27")!!["interest_rate_bps"]!!.jsonPrimitive.int)
        assertNull(d.copy(rate="bad").payload("2026-12-27"))
        assertNull(d.copy(kind="payment", limit=9000).payload("2026-12-27"))
    }
}
