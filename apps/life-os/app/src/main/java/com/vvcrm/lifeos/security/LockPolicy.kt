package com.vvcrm.lifeos.security

internal enum class LockOperation { Enable, Unlock, Disable }

internal data class LockChallenge(val operation: LockOperation, val generation: Long)

/** The unlock grant lives only in this activity instance. */
internal class LockPolicy(initiallyEnabled: Boolean) {
    var enabled = initiallyEnabled
        private set
    private var granted = false
    private var generation = 0L

    val blocksContent: Boolean get() = enabled && !granted

    fun begin(operation: LockOperation): LockChallenge? {
        val allowed = when (operation) {
            LockOperation.Enable -> !enabled
            LockOperation.Unlock -> blocksContent
            LockOperation.Disable -> enabled && granted
        }
        return if (allowed) LockChallenge(operation, ++generation) else null
    }

    fun onDeviceLocked() {
        generation++
        granted = false
    }

    fun isCurrent(challenge: LockChallenge): Boolean = challenge.generation == generation

    fun complete(challenge: LockChallenge): Boolean {
        if (!isCurrent(challenge)) return false
        generation++
        when (challenge.operation) {
            LockOperation.Enable -> {
                enabled = true
                granted = true
            }
            LockOperation.Unlock -> granted = true
            LockOperation.Disable -> {
                enabled = false
                granted = false
            }
        }
        return true
    }
}
