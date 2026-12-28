package com.vvcrm.lifeos.system

import android.content.Context

internal data class QuickCapturePreset(
    val accountId: String?,
    val expenseCategoryId: String?,
    val incomeCategoryId: String?,
) {
    fun category(kind: String): String? = when (kind) {
        "expense" -> expenseCategoryId
        "income" -> incomeCategoryId
        else -> null
    }
}

internal class QuickCapturePreferences(context: Context) {
    private val preferences = context.getSharedPreferences("life_os_quick_capture", Context.MODE_PRIVATE)

    fun read() = QuickCapturePreset(
        preferences.getString("account", null),
        preferences.getString("expense", null),
        preferences.getString("income", null),
    )

    fun save(preset: QuickCapturePreset) {
        preferences.edit()
            .putString("account", preset.accountId)
            .putString("expense", preset.expenseCategoryId)
            .putString("income", preset.incomeCategoryId)
            .apply()
    }

    fun clear() {
        preferences.edit().clear().apply()
    }
}
