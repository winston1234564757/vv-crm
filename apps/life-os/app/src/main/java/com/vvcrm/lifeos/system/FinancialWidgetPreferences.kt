package com.vvcrm.lifeos.system

import android.content.Context
import com.vvcrm.lifeos.data.BudgetPlan
import java.util.Locale

internal enum class FinancialWidgetMetric(val label: String) {
    Balance("Баланс"),
    Forecast("Прогноз за планом");

    fun amountMinor(plan: BudgetPlan): Long? {
        val snapshot = plan.widgetSnapshot
        return when (this) {
            Balance -> if (snapshot != null) snapshot.balanceMinor else plan.liquid.takeIf { plan.hasAccounts }
            Forecast -> if (snapshot != null) snapshot.forecastMinor
                else plan.free.takeIf { plan.hasAccounts && plan.items.isNotEmpty() }
        }
    }
}

internal data class FinancialWidgetSettings(
    val metric: FinancialWidgetMetric = FinancialWidgetMetric.Forecast,
    val allowHome: Boolean = true,
    val allowLockScreen: Boolean = false,
) {
    fun forAccount(stored: String?, active: String): FinancialWidgetSettings =
        if (active.isNotBlank() && stored == widgetAccount(active)) this else FinancialWidgetSettings()
}

private fun widgetAccount(email: String) = email.trim().lowercase(Locale.ROOT)

internal class FinancialWidgetPreferences(context: Context) {
    private val preferences = context.getSharedPreferences("life_os_financial_widget", Context.MODE_PRIVATE)

    fun read(account: String): FinancialWidgetSettings {
        val metric = FinancialWidgetMetric.entries.firstOrNull {
            it.name == preferences.getString("metric", null)
        } ?: FinancialWidgetMetric.Forecast
        return FinancialWidgetSettings(
            metric = metric,
            allowHome = preferences.getBoolean("home", true),
            allowLockScreen = preferences.getBoolean("lock_screen", false),
        ).forAccount(preferences.getString("account", null), account)
    }

    fun save(account: String, settings: FinancialWidgetSettings) {
        if (account.isBlank()) return
        preferences.edit()
            .putString("account", widgetAccount(account))
            .putString("metric", settings.metric.name)
            .putBoolean("home", settings.allowHome)
            .putBoolean("lock_screen", settings.allowLockScreen)
            .apply()
    }
}
