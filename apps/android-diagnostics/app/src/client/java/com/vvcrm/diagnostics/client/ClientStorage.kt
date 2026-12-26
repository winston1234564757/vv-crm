package com.vvcrm.diagnostics.client

import android.content.Context
import androidx.datastore.core.CorruptionException
import androidx.datastore.core.handlers.ReplaceFileCorruptionHandler
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.emptyPreferences
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.first
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.util.UUID

private val Context.careDataStore by preferencesDataStore(
    name = "mobimarket_care_prefs",
    corruptionHandler = ReplaceFileCorruptionHandler<Preferences> { _: CorruptionException ->
        emptyPreferences()
    }
)

data class CachedSession(
    val installationId: String,
    val careMode: String,
    val sessionToken: String?,
    val cachedPassport: ClientPassportPayload?,
    val cachedAtMillis: Long,
)

class ClientStorage(private val context: Context) {
    private val json = Json { ignoreUnknownKeys = true; isLenient = true }

    private object Keys {
        val INSTALLATION_ID = stringPreferencesKey("installation_id")
        val CARE_MODE = stringPreferencesKey("care_mode")
        val SESSION_TOKEN = stringPreferencesKey("session_token")
        val CACHED_PASSPORT = stringPreferencesKey("cached_passport_json")
        val CACHED_AT = longPreferencesKey("cached_at_millis")
    }

    suspend fun loadSession(): CachedSession {
        val prefs = context.careDataStore.data.first()
        var installationId = prefs[Keys.INSTALLATION_ID]
        if (installationId.isNullOrBlank()) {
            installationId = UUID.randomUUID().toString()
            context.careDataStore.edit { it[Keys.INSTALLATION_ID] = installationId }
        }

        val careMode = prefs[Keys.CARE_MODE]?.takeIf { it == "sale" || it == "repair" } ?: "sale"

        val passport = prefs[Keys.CACHED_PASSPORT]?.let { raw ->
            runCatching { json.decodeFromString<ClientPassportPayload>(raw) }.getOrNull()
        }

        return CachedSession(
            installationId = installationId,
            careMode = careMode,
            sessionToken = prefs[Keys.SESSION_TOKEN],
            cachedPassport = passport,
            cachedAtMillis = prefs[Keys.CACHED_AT] ?: 0L,
        )
    }

    suspend fun saveCareMode(careMode: String) {
        val normalized = if (careMode == "repair") "repair" else "sale"
        context.careDataStore.edit { prefs ->
            prefs[Keys.CARE_MODE] = normalized
        }
    }

    suspend fun saveSession(sessionToken: String, passport: ClientPassportPayload) {
        val now = System.currentTimeMillis()
        val encoded = json.encodeToString(passport)
        val mode = if (passport.passportType == "repair") "repair" else "sale"
        context.careDataStore.edit { prefs ->
            prefs[Keys.CARE_MODE] = mode
            prefs[Keys.SESSION_TOKEN] = sessionToken
            prefs[Keys.CACHED_PASSPORT] = encoded
            prefs[Keys.CACHED_AT] = now
        }
    }

    suspend fun updateCachedPassport(passport: ClientPassportPayload) {
        val now = System.currentTimeMillis()
        val encoded = json.encodeToString(passport)
        context.careDataStore.edit { prefs ->
            prefs[Keys.CACHED_PASSPORT] = encoded
            prefs[Keys.CACHED_AT] = now
        }
    }

    suspend fun clearSession() {
        context.careDataStore.edit { prefs ->
            prefs.remove(Keys.SESSION_TOKEN)
            prefs.remove(Keys.CACHED_PASSPORT)
            prefs.remove(Keys.CACHED_AT)
        }
    }

    suspend fun rotateInstallationId(): String {
        val fresh = UUID.randomUUID().toString()
        context.careDataStore.edit { prefs ->
            prefs[Keys.INSTALLATION_ID] = fresh
        }
        return fresh
    }
}
