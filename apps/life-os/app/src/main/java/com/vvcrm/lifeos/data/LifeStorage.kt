package com.vvcrm.lifeos.data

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
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

private val Context.lifeDataStore by preferencesDataStore(
    name = "life_os_prefs",
    corruptionHandler = ReplaceFileCorruptionHandler<Preferences> { _: CorruptionException -> emptyPreferences() }
)

data class CachedJson(val raw: String, val cachedAtMillis: Long)

class LifeStorage(private val context: Context) {
    private val json = Json { ignoreUnknownKeys = true; isLenient = true; explicitNulls = false }

    private object Keys {
        val SESSION = stringPreferencesKey("session_json")
        val TODAY = stringPreferencesKey("cached_today_json")
        val TODAY_AT = longPreferencesKey("cached_today_at")
        val BOOTSTRAP = stringPreferencesKey("cached_bootstrap_json")
        val BOOTSTRAP_AT = longPreferencesKey("cached_bootstrap_at")
        val TASKS = stringPreferencesKey("cached_tasks_json")
        val TASKS_AT = longPreferencesKey("cached_tasks_at")
        val WALLET_JOURNAL = stringPreferencesKey("wallet_journal_encrypted_v1")
        val INBOX_QUEUE = stringPreferencesKey("inbox_queue_encrypted_v1")
    }

    suspend fun loadSession(): LifeSession? {
        val prefs = context.lifeDataStore.data.first()
        val raw = prefs[Keys.SESSION] ?: return null
        return runCatching { json.decodeFromString<LifeSession>(raw) }.getOrNull()
    }

    internal suspend fun changeInbox(owner:String,add:PendingThought?=null,remove:String?=null):List<PendingThought>{
        var result=emptyList<PendingThought>()
        context.lifeDataStore.edit { prefs->
            val all=prefs[Keys.INBOX_QUEUE]?.let {
                json.decodeFromString<Map<String,List<PendingThought>>>(WalletJournalCipher.decrypt(it))
            }.orEmpty().toMutableMap()
            val queue=all[owner].orEmpty().filterNot{it.id==remove}
            if(add!=null)require(queue.size<50)
            result=if(add==null)queue else (queue+add).distinctBy { it.id }
            if(result.isEmpty())all.remove(owner) else all[owner]=result
            if(add!=null||remove!=null){
                if(all.isEmpty())prefs.remove(Keys.INBOX_QUEUE)
                else prefs[Keys.INBOX_QUEUE]=WalletJournalCipher.encrypt(json.encodeToString(all))
            }
        }
        return result
    }

    suspend fun saveSession(session: LifeSession) {
        context.lifeDataStore.edit { prefs -> prefs[Keys.SESSION] = json.encodeToString(session) }
    }

    suspend fun clearSession() {
        context.lifeDataStore.edit { prefs -> prefs.remove(Keys.SESSION) }
    }

    suspend fun saveToday(raw: String) {
        context.lifeDataStore.edit { prefs ->
            prefs[Keys.TODAY] = raw
            prefs[Keys.TODAY_AT] = System.currentTimeMillis()
        }
    }

    suspend fun loadToday(): CachedJson? {
        val prefs = context.lifeDataStore.data.first()
        val raw = prefs[Keys.TODAY] ?: return null
        return CachedJson(raw, prefs[Keys.TODAY_AT] ?: 0L)
    }

    suspend fun saveBootstrap(raw: String) {
        context.lifeDataStore.edit { prefs ->
            prefs[Keys.BOOTSTRAP] = raw
            prefs[Keys.BOOTSTRAP_AT] = System.currentTimeMillis()
        }
    }

    suspend fun loadBootstrap(): CachedJson? {
        val prefs = context.lifeDataStore.data.first()
        val raw = prefs[Keys.BOOTSTRAP] ?: return null
        return CachedJson(raw, prefs[Keys.BOOTSTRAP_AT] ?: 0L)
    }

    suspend fun saveTasks(raw: String) {
        context.lifeDataStore.edit { prefs ->
            prefs[Keys.TASKS] = raw
            prefs[Keys.TASKS_AT] = System.currentTimeMillis()
        }
    }

    suspend fun loadTasks(): CachedJson? {
        val prefs = context.lifeDataStore.data.first()
        val raw = prefs[Keys.TASKS] ?: return null
        return CachedJson(raw, prefs[Keys.TASKS_AT] ?: 0L)
    }

    suspend fun clearCache() {
        context.lifeDataStore.edit { prefs ->
            prefs.remove(Keys.TODAY)
            prefs.remove(Keys.TODAY_AT)
            prefs.remove(Keys.BOOTSTRAP)
            prefs.remove(Keys.BOOTSTRAP_AT)
            prefs.remove(Keys.TASKS)
            prefs.remove(Keys.TASKS_AT)
        }
    }

    internal suspend fun loadWalletJournal(): WalletJournal =
        readWalletJournal(context.lifeDataStore.data.first())

    internal suspend fun updateWalletJournal(change: (WalletJournal) -> WalletJournal): WalletJournal {
        val values = context.lifeDataStore.edit { prefs ->
            val changed = change(readWalletJournal(prefs))
            if (changed.wallet == null && changed.records.isEmpty()) prefs.remove(Keys.WALLET_JOURNAL)
            else prefs[Keys.WALLET_JOURNAL] = WalletJournalCipher.encrypt(json.encodeToString(changed))
        }
        return readWalletJournal(values)
    }

    private fun readWalletJournal(prefs: Preferences): WalletJournal =
        prefs[Keys.WALLET_JOURNAL]?.let { json.decodeFromString<WalletJournal>(WalletJournalCipher.decrypt(it)) } ?: WalletJournal()
}
