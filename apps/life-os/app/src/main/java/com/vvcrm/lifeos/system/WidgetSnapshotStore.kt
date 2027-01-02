package com.vvcrm.lifeos.system

import android.content.Context
import com.vvcrm.lifeos.data.WidgetSummaryData
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.util.Locale

internal data class StoredWidgetSnapshot(
    val ownerEmail: String,
    val data: WidgetSummaryData,
    val fetchedAtMillis: Long,
    val altTaskIndex: Int,
    val stuckEasyMode: Boolean,
    val offlineQueueCount: Int,
    val statusNote: String?,
)

internal class WidgetSnapshotStore(context: Context) {
    private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    private val json = Json { ignoreUnknownKeys = true; isLenient = true; explicitNulls = false }

    fun read(activeEmail: String?): StoredWidgetSnapshot? {
        val owner = normalizeEmail(activeEmail) ?: return null
        val storedOwner = prefs.getString(KEY_OWNER, null) ?: return null
        if (storedOwner != owner) return null
        val raw = prefs.getString(KEY_JSON, null) ?: return null
        val data = runCatching { json.decodeFromString<WidgetSummaryData>(raw) }.getOrNull() ?: return null
        return StoredWidgetSnapshot(
            ownerEmail = owner,
            data = data,
            fetchedAtMillis = prefs.getLong(KEY_FETCHED_AT, 0L),
            altTaskIndex = prefs.getInt(KEY_ALT_INDEX, 0),
            stuckEasyMode = prefs.getBoolean(KEY_STUCK_EASY, false),
            offlineQueueCount = prefs.getInt(KEY_OFFLINE_QUEUE, 0),
            statusNote = prefs.getString(KEY_STATUS_NOTE, null)?.takeIf { it.isNotBlank() },
        )
    }

    fun readAnyOwner(): String? = prefs.getString(KEY_OWNER, null)?.takeIf { it.isNotBlank() }

    fun save(ownerEmail: String, data: WidgetSummaryData, offlineQueueCount: Int? = null) {
        val owner = normalizeEmail(ownerEmail) ?: return
        val editor = prefs.edit()
            .putString(KEY_OWNER, owner)
            .putString(KEY_JSON, json.encodeToString(data))
            .putLong(KEY_FETCHED_AT, System.currentTimeMillis())
            .putInt(KEY_ALT_INDEX, 0)
            .putBoolean(KEY_STUCK_EASY, false)
            .remove(KEY_STATUS_NOTE)
        if (offlineQueueCount != null) {
            editor.putInt(KEY_OFFLINE_QUEUE, offlineQueueCount.coerceAtLeast(0))
        }
        editor.apply()
    }

    fun updateOfflineQueueCount(ownerEmail: String, count: Int) {
        val owner = normalizeEmail(ownerEmail) ?: return
        val storedOwner = prefs.getString(KEY_OWNER, null)
        if (storedOwner != null && storedOwner != owner) return
        prefs.edit()
            .putString(KEY_OWNER, owner)
            .putInt(KEY_OFFLINE_QUEUE, count.coerceAtLeast(0))
            .apply()
    }

    fun cycleAltIndex(ownerEmail: String, totalCandidates: Int): Int {
        val owner = normalizeEmail(ownerEmail) ?: return 0
        if (prefs.getString(KEY_OWNER, null) != owner || totalCandidates <= 1) return 0
        val next = (prefs.getInt(KEY_ALT_INDEX, 0) + 1) % totalCandidates
        prefs.edit()
            .putInt(KEY_ALT_INDEX, next)
            .remove(KEY_STATUS_NOTE)
            .apply()
        return next
    }

    fun toggleStuckEasy(ownerEmail: String): Boolean {
        val owner = normalizeEmail(ownerEmail) ?: return false
        if (prefs.getString(KEY_OWNER, null) != owner) return false
        val next = !prefs.getBoolean(KEY_STUCK_EASY, false)
        prefs.edit()
            .putBoolean(KEY_STUCK_EASY, next)
            .remove(KEY_STATUS_NOTE)
            .apply()
        return next
    }

    fun setStatusNote(ownerEmail: String, note: String?) {
        val owner = normalizeEmail(ownerEmail) ?: return
        if (prefs.getString(KEY_OWNER, null) != owner) return
        val edit = prefs.edit()
        if (note.isNullOrBlank()) edit.remove(KEY_STATUS_NOTE) else edit.putString(KEY_STATUS_NOTE, note)
        edit.apply()
    }

    fun clear() {
        prefs.edit().clear().apply()
    }

    private fun normalizeEmail(email: String?): String? =
        email?.trim()?.lowercase(Locale.ROOT)?.takeIf { it.isNotBlank() }

    companion object {
        private const val PREFS_NAME = "life_os_widget_snapshot"
        private const val KEY_OWNER = "owner"
        private const val KEY_JSON = "summary_json"
        private const val KEY_FETCHED_AT = "fetched_at_ms"
        private const val KEY_ALT_INDEX = "alt_index"
        private const val KEY_STUCK_EASY = "stuck_easy"
        private const val KEY_OFFLINE_QUEUE = "offline_queue_count"
        private const val KEY_STATUS_NOTE = "status_note"
    }
}
