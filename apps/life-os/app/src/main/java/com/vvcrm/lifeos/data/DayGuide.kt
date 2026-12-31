package com.vvcrm.lifeos.data

import kotlinx.serialization.Serializable

@Serializable data class Meal(
    val day:String,val recipe:String,val title:String,val tenths:Int,val kcal:Int?,val protein:Int?,
    val id:String=java.util.UUID.randomUUID().toString(),
)

@Serializable data class DayChoice(
    val day:String,val appliedAt:Long,val mode:String,val focus:String,val busyMinutes:Int,val endTime:String,
    val receiptLimit:Int=8,
    val label:String="",val minutes:Int=120,
)
@Serializable data class Routine(
    val title:String,val trigger:String,val threshold:Int,val focus:String,val mode:String,val minutes:Int,
    val enabled:Boolean=true,val id:String=java.util.UUID.randomUUID().toString(),
)
@Serializable data class RuleDecision(val id:String,val text:String)
@Serializable data class GuideSlot(val start:String,val end:String,val label:String,val taskId:String)
@Serializable data class DayPayment(val day:String?=null,val free:Long,val overdue:Int)
@Serializable data class DayGuide(
    val payment:DayPayment?=null,val alternatives:List<String> = emptyList(),
    val selection:DayChoice,val manual:Boolean,val mode:String,val reason:String,val left:Int,
    val minutes:Int,val upcoming:Int,val slots:List<GuideSlot>,val free:Int,val conflict:Boolean,
    val context:Map<String,Int?> = emptyMap(),val decisions:List<RuleDecision> = emptyList(),val focusId:String="balance",
)
@Serializable data class Measurement(
    val day:String,val grams:Int?=null,val steps:Int?=null,val energy:Int?=null,
    val training:Int?=null,val sleep:Int?=null,val note:String="",
)
fun Board.withMeasurement(row:Measurement)=copy(
    measurements=(measurements.filterNot { it.day==row.day }+row).sortedByDescending { it.day },
    sleep=if(row.sleep!=null && row.day>=night)row.sleep else sleep,
    night=if(row.sleep!=null && row.day>=night)row.day else night,
)
