package com.vvcrm.lifeos.security

import org.junit.Assert.*
import org.junit.Test

class LockPolicyTest {
    @Test fun coldStartProtectedAndNoGrantSurvivesLock() {
        val policy = LockPolicy(initiallyEnabled = true)
        assertTrue(policy.blocksContent)
        assertTrue(policy.complete(checkNotNull(policy.begin(LockOperation.Unlock))))
        assertFalse(policy.blocksContent)
        assertNull(policy.begin(LockOperation.Unlock))
        policy.onDeviceLocked()
        assertTrue(policy.blocksContent)
        assertNull(policy.begin(LockOperation.Disable))
    }

    @Test fun staleAuthenticationCannotReopenAfterDeviceLocks() {
        val policy = LockPolicy(initiallyEnabled = true)
        val stale = checkNotNull(policy.begin(LockOperation.Unlock))
        policy.onDeviceLocked()
        assertFalse(policy.complete(stale))
        assertTrue(policy.blocksContent)
        val next = checkNotNull(policy.begin(LockOperation.Unlock))
        assertTrue(policy.complete(next))
        assertFalse(policy.complete(next))
    }

    @Test fun togglingNeedsACurrentChallenge() {
        val policy = LockPolicy(initiallyEnabled = false)
        val cancelled = checkNotNull(policy.begin(LockOperation.Enable))
        val confirmed = checkNotNull(policy.begin(LockOperation.Enable))
        assertFalse(policy.complete(cancelled))
        assertFalse(policy.enabled)
        assertTrue(policy.complete(confirmed))
        assertTrue(policy.enabled)
        assertFalse(policy.blocksContent)
        val disable = checkNotNull(policy.begin(LockOperation.Disable))
        assertTrue(policy.complete(disable))
        assertFalse(policy.enabled)
    }
}
