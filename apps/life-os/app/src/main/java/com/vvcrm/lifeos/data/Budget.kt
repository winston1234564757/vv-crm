package com.vvcrm.lifeos.data

import kotlinx.serialization.Serializable

@Serializable data class BudgetCommitment(val id: String, val title: String, val due: Long, val date: String, val fundId: String? = null)

@Serializable data class BudgetDraft(val revision: Int, val days: Int, val items: List<BudgetCommitment>)

@Serializable data class BudgetRevision(val revision: Int)

@Serializable data class BudgetWidgetSnapshot(
    val balanceMinor: Long?,
    val forecastMinor: Long?,
    val forecastThrough: String?,
    val updatedAt: String,
)

@Serializable data class BudgetPlan(
    val revision: Int,
    val days: Int,
    val items: List<BudgetCommitment>,
    val liquid: Long,
    val planned: Long,
    val free: Long,
    val through: String,
    val deficitDate: String? = null,
    val status: String? = null,
    val freeUntilNextMinor: Long? = null,
    val hasAccounts: Boolean = true,
    val widgetSnapshot: BudgetWidgetSnapshot? = null,
)
