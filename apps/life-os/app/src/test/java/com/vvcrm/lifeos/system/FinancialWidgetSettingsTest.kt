package com.vvcrm.lifeos.system

import com.vvcrm.lifeos.data.BudgetPlan
import com.vvcrm.lifeos.data.BudgetWidgetSnapshot
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class FinancialWidgetSettingsTest {
    @Test fun defaultsShowHomeAmountsAndPermissionsAreIndependent() {
        val defaults = FinancialWidgetSettings()
        assertTrue(defaults.allowHome)
        assertEquals(FinancialWidgetMetric.Forecast, defaults.metric)
        assertFalse(defaults.allowLockScreen)
        assertFalse(defaults.copy(allowHome = true).allowLockScreen)
        assertTrue(defaults.copy(allowLockScreen = true).allowHome)
        assertFalse(defaults.copy(allowHome = false).allowHome)
    }

    @Test fun onlyTheMatchingActiveAccountCanReadSavedPermissions() {
        val saved = FinancialWidgetSettings(FinancialWidgetMetric.Forecast, allowLockScreen = true)
        assertTrue(saved.forAccount("owner@example.test", " OWNER@example.test ").allowLockScreen)
        assertEquals(FinancialWidgetSettings(), saved.forAccount("owner@example.test", "other@example.test"))
        assertEquals(FinancialWidgetSettings(), saved.forAccount("owner@example.test", ""))
    }
    @Test fun aMissingSnapshotValueDoesNotFallBackToALegacyZero() {
        val plan = BudgetPlan(1, 2, emptyList(), 0, 0, 0, "2026-12-30")
        assertEquals(0L, FinancialWidgetMetric.Balance.amountMinor(plan))
        assertNull(FinancialWidgetMetric.Forecast.amountMinor(plan))
        val snapshot = BudgetWidgetSnapshot(null, -501L, "2026-12-30", "2026-12-29T12:00:00Z")
        assertNull(FinancialWidgetMetric.Balance.amountMinor(plan.copy(widgetSnapshot = snapshot)))
        assertEquals(-501L, FinancialWidgetMetric.Forecast.amountMinor(plan.copy(widgetSnapshot = snapshot)))
    }

    @Test fun widgetMetricShortcutRequiresNormalAppAccess() {
        assertEquals(LifeDestination.Budget, LifeWidget.Money.primary.destination)
        assertFalse(LifeWidget.Money.primary.destination.isRestrictedCapture())
    }
}
