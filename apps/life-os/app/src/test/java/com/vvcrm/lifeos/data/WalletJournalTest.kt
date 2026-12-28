package com.vvcrm.lifeos.data

import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class WalletJournalTest {
    private val first = QueuedWalletRecord(
        owner = "owner@example.test",
        id = "d9b10451-07cc-494e-81a1-dc2a252ff74e",
        body = buildJsonObject {
            put("id", "d9b10451-07cc-494e-81a1-dc2a252ff74e")
            put("kind", "expense")
            put("occurred_on", "2026-12-27")
            put("amount_minor", 12345)
        },
        category = null,
        label = "Тестова витрата",
    )

    @Test fun retryDoesNotReplaceOrDuplicateOriginalPayload() {
        val original = WalletJournal().enqueue(first)
        assertEquals(original, original.enqueue(first))
        assertThrows(IllegalArgumentException::class.java) {
            original.enqueue(first.copy(body = buildJsonObject { put("amount_minor", 12344) }))
        }
    }

    @Test fun blockingAndAcknowledgementDoNotAffectAnotherOwner() {
        val second = first.copy(owner = "other@example.test")
        val pending = WalletJournal().enqueue(first).enqueue(second)
        val changed = pending.block(first.owner, first.id, "Потрібна звірка")
        assertEquals(listOf(first.copy(blocked = "Потрібна звірка"), second), changed.records)
        assertEquals(listOf(second), changed.remove(first.owner, first.id).records)
    }
}
