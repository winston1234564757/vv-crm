package com.vvcrm.lifeos.data

import com.vvcrm.lifeos.util.Money
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerialName
import kotlinx.serialization.json.*

@Serializable data class Pocket(val id:String, val name:String, val balance:Long, val cash:Boolean=false)
@Serializable data class WalletCategory(val id:String, val name:String, val kind:String)
@Serializable data class ExpenseOption(val id: String? = null, val name: String, val uses: Int = 0)
@Serializable data class PendingPayout(
    val id:String,val date:String,@SerialName("amount_minor") val amount:Long,val method:String?=null,
) {
    fun confirmation(account:String,category:String)=buildJsonObject {
        put("source_id",id)
        put("account_id",account)
        put("category_id",category)
    }
}

fun expenseKey(value: String) = value.trim().lowercase().replace(Regex("[’ʼ]"), "'").replace(Regex("\\s+"), " ")

fun List<ExpenseOption>.rankedExpenses(pinned: Set<String>, query: String): List<ExpenseOption> {
    val term = expenseKey(query)
    return filter { expenseKey(it.name).contains(term) }
        .sortedWith(compareByDescending<ExpenseOption> { it.name in pinned }.thenByDescending { it.uses })
}

@Serializable data class WalletLine(val day:String, val label:String, val account:String, val amount:Long, val kind:String)
@Serializable data class DebtDeadline(
    val id: String, val date: String, @SerialName("final") val isFinal: Boolean,
    val paidToday: Long? = null, val coveredDate: String? = null,
) {
    fun formattedDate() = date.split("-").reversed().joinToString(".")
}

@Serializable data class Obligation(
    val interest:Long? = null, val days:Int? = null, val lastPayment:String? = null,
    val id:String, val name:String, val direction:String, val principal:Long, val remaining:Long,
    val monthly:Long?=null,val paymentDay:Int?=null,val rate:Int? = null, val due:String? = null, val minimum:Long? = null,
    val deadline: DebtDeadline? = null, val updatedAt: String? = null,
)

// The server orders dated liabilities first, then undated ones.
fun List<Obligation>.nextObligation() = firstOrNull { it.direction == "owe" && it.remaining > 0 }
@Serializable data class Wallet(
    val date:String, val balance:Long, val income:Long, val expense:Long,
    val accounts:List<Pocket>, val categories:List<WalletCategory>, val recent:List<WalletLine>,
    val week:List<Long>, val debts:List<Obligation>, val principal:Long, val owed:Long,
    val expenseOptions: List<ExpenseOption>? = null,
    val incomeOptions: List<ExpenseOption>? = null,
    val recurring: List<Schedule>? = null,
    val repeatPurchases: List<Purchase> = emptyList(),
    val freeUntilNextMinor: Long? = null, val nextPaymentDate: String? = null, val freeMoneyStatus: String? = null,
)

@Serializable data class DebtForecast(
    val strategy: String, val months: Int?, val reason: String?, val feasible: Boolean,
    @SerialName("extra_minor") val extraMinor: Long,
    @SerialName("budget_minor") val budgetMinor: Long,
    @SerialName("shortfall_minor") val shortfallMinor: Long,
    @SerialName("total_interest_minor") val interestMinor: Long?,
    @SerialName("total_paid_minor") val totalMinor: Long?,
)

@Serializable data class DebtPaymentHistory(
    val payments: List<DebtPayment>,
    val terms: List<DebtTermsRevision>? = null,
)

@Serializable data class DebtTermsRevision(
    val revision: Int,
    @SerialName("recorded_at") val recordedAt: String,
    @SerialName("partial_start") val partialStart: Boolean = false,
    @SerialName("interest_rate_bps") val rateBps: Int? = null,
    @SerialName("minimum_payment_minor") val minimumMinor: Long? = null,
    @SerialName("payment_day") val paymentDay: Int? = null,
    @SerialName("due_date") val dueDate: String? = null,
) {
    fun localTime(timezone: String): String = runCatching {
        java.time.OffsetDateTime.parse(recordedAt).atZoneSameInstant(java.time.ZoneId.of(timezone))
            .format(java.time.format.DateTimeFormatter.ofPattern("dd.MM.yyyy HH:mm"))
    }.getOrDefault(recordedAt)
}

@Serializable data class DebtPayment(
    val id: String, val note: String? = null,
    @SerialName("paid_on") val paidOn: String,
    @SerialName("amount_minor") val amountMinor: Long,
    @SerialName("principal_minor") val principalMinor: Long? = null,
    @SerialName("interest_minor") val interestMinor: Long? = null,
    @SerialName("fee_minor") val feeMinor: Long? = null,
    @SerialName("transaction_id") val transactionId: String? = null,
) {
    val incomplete: Boolean get() = interestMinor == null || transactionId == null
}

data class PaymentSplit(val fee:Long,val due:Long,val interest:Long,val principal:Long,val carry:Long)

data class WalletDraft(
    val kind:String, val id:String, val amount:String, val name:String="",
    val account:String="", val category:String="", val cash:Boolean=false,
    val rate:String="", val limit:Long=0, val due:String="", val minimum:String="",
    val note:String="", val direction:String="owe",
    val fee:String="", val manual:String="", val estimate:Long?=null,
    val start:String="",val payDay:String="",val expectedUpdatedAt:String?=null,
) {
    fun split():PaymentSplit? {
        fun parse(raw:String)=Money.parseToMinor(raw)?.takeIf { it in 0L..9_007_199_254_740_991L }
        val total=parse(amount) ?: return null
        val charge=parse(fee.ifBlank { "0" }) ?: return null
        val dueInterest=if(manual.isBlank()) estimate ?: return null else parse(manual) ?: return null
        if (charge>=total || limit<=0 || dueInterest<0) return null
        val interest=minOf(total-charge,dueInterest)
        val principal=total-charge-interest
        return if (principal>limit) null else PaymentSplit(charge,dueInterest,interest,principal,dueInterest-interest)
    }

    fun payload(date:String):JsonObject? {
        if(kind=="terms") {
            val annual=if(rate.isBlank()) null else Money.parseToMinor(rate)?.takeIf { it in 0..100000L } ?: return null
            val min=if(minimum.isBlank()) null else Money.parseToMinor(minimum)?.takeIf { it in 1..9007199254740991L } ?: return null
            val day=if(payDay.isBlank()) null else payDay.toIntOrNull()?.takeIf { it in 1..31 } ?: return null
            if(due.isNotBlank() && runCatching { java.time.LocalDate.parse(due) }.isFailure) return null
            return buildJsonObject {
                put("id",id)
                expectedUpdatedAt?.let { put("expected_updated_at", it) }
                put("interest_rate_bps",JsonPrimitive(annual))
                put("minimum_payment_minor",JsonPrimitive(min))
                put("payment_day",JsonPrimitive(day))
                put("due_date",JsonPrimitive(due.takeIf { it.isNotBlank() }))
            }
        }
        val cents = Money.parseToMinor(amount)?.takeIf { it in 0L..9_007_199_254_740_991L } ?: return null
        if (cents == 0L && kind != "account") return null
        if (kind in listOf("account","debt") && name.isBlank()) return null
        if (kind in listOf("expense","income") && (account.isBlank() || category.isBlank())) return null
        val split=if(kind=="payment") split() ?: return null else null
        if (kind=="payment" && account.isBlank()) return null
        val bps = if (kind == "debt" && rate.isNotBlank()) Money.parseToMinor(rate)?.takeIf { it in 0..100000L } ?: return null else null
        val min = if (kind == "debt" && minimum.isNotBlank()) Money.parseToMinor(minimum)?.takeIf { it in 1..cents } ?: return null else null
        val from=start.ifBlank { date }
        if (kind == "debt" && (runCatching { java.time.LocalDate.parse(from) }.isFailure || from>date)) return null
        if (kind == "debt" && due.isNotBlank() && (runCatching { java.time.LocalDate.parse(due) }.isFailure || due < from)) return null
        return buildJsonObject {
            put("id",id)
            when(kind) {
                "account" -> {
                    put("name",name.trim())
                    put("type",if (cash) "cash" else "card")
                    put("opening_balance_minor",cents)
                }
                "income","expense" -> {
                    put("kind",kind)
                    put("account_id",account)
                    put("category_id",category)
                    put("amount_minor",cents)
                    put("occurred_on",date)
                    if (note.isNotBlank()) put("note",note.trim())
                }
                "debt" -> {
                    put("counterparty",name.trim())
                    put("direction",direction)
                    put("principal_minor",cents)
                    put("start_date",from)
                    if (bps != null) put("interest_rate_bps",bps)
                    if (min != null) put("minimum_payment_minor",min)
                    if (due.isNotBlank()) put("due_date",due)
                }
                "payment" -> {
                    put("account_id",account)
                    put("fee_minor",split!!.fee)
                    put("quoted_interest_minor",split.due)
                    put("quoted_balance_minor",limit)
                    if(manual.isNotBlank()) put("manual_interest_minor",split.due)
                    put("amount_minor",cents)
                    put("paid_on",date)
                }
                else -> error("Unknown operation")
            }
        }
    }
}
