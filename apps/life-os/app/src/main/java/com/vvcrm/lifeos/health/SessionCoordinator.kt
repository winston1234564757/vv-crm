package com.vvcrm.lifeos.health

import com.vvcrm.lifeos.data.LifeSession
import com.vvcrm.lifeos.data.LifeStorage
import com.vvcrm.lifeos.network.ApiResult
import com.vvcrm.lifeos.network.LifeApiClient
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/**
 * Process-wide mutex coordinator for Supabase refresh token rotation shared across
 * LifeViewModel (foreground) and HealthSyncWorker (WorkManager background) so
 * concurrent token refreshes never trigger Supabase reuse-detection revocations.
 */
object SessionCoordinator {
    private val mutex = Mutex()

    suspend fun ensureFresh(
        storage: LifeStorage,
        api: LifeApiClient,
        forceRefresh: Boolean = false,
        expectedEmail: String? = null,
    ): ApiResult<LifeSession> = mutex.withLock {
        val current = storage.loadSession()
            ?: return@withLock ApiResult.Error("UNAUTHENTICATED", "Сесія завершилася, увійдіть ще раз", 401)
        if (expectedEmail != null && !current.email.equals(expectedEmail, ignoreCase = true)) {
            return@withLock ApiResult.Error("UNAUTHENTICATED", "Сесія змінилася", 401)
        }
        val nowSeconds = System.currentTimeMillis() / 1000
        if (!forceRefresh && current.expiresAtSeconds - nowSeconds > 60) {
            return@withLock ApiResult.Success(current)
        }
        when (val refreshed = api.refresh(current.refreshToken)) {
            is ApiResult.Success -> {
                val updated = refreshed.value.copy(
                    email = refreshed.value.email.ifBlank { current.email },
                )
                storage.saveSession(updated)
                ApiResult.Success(updated)
            }
            is ApiResult.Error -> refreshed
        }
    }

    suspend fun persistUpdated(storage: LifeStorage, session: LifeSession) = mutex.withLock {
        val existing = storage.loadSession() ?: return@withLock
        if (existing.email.equals(session.email, ignoreCase = true)) {
            storage.saveSession(session)
        }
    }
}
