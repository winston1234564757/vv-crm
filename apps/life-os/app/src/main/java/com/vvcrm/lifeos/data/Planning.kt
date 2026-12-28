package com.vvcrm.lifeos.data

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.*
import java.util.UUID

@Serializable data class Aim(
    val kind:String,val id:String=UUID.randomUUID().toString(),val title:String="",val description:String="",
    val date:String="",val parent:String="",val projects:List<String> = emptyList(),
    val target:Double=0.0,val current:Double=0.0,val unit:String="",val done:Boolean=false,val archived:Boolean=false,
)
@Serializable data class Habit(val title:String,val id:String=UUID.randomUUID().toString(),val days:List<String> = emptyList())
@Serializable data class Board(
    val items:List<Aim>,val widgets:List<String>,val auto:Boolean,val name:String,val city:String,
    val limit:Long,val sleep:Int,val night:String,val habits:List<Habit>
) {
    fun without(id:String)=copy(items=items.filter { it.id!=id }.map { if(it.parent==id) it.copy(parent="") else it })
    fun upsert(a:Aim)=copy(items=if(items.any { it.id==a.id }) items.map { if(it.id==a.id) a else it } else items+a)
    fun mark(id:String,date:String)=copy(habits=habits.map { h->
        if (h.id!=id) h else h.copy(days=if(date in h.days) h.days-date else (h.days+date).sorted().takeLast(366))
    })
    fun payload(revision:Int)=buildJsonObject {
        put("revision",revision)
        put("body",Json { encodeDefaults=true }.encodeToJsonElement(serializer(),this@Board))
    }
}
@Serializable data class Turnover(val total:Long,val count:Int,val week:List<Long>)
@Serializable data class Weather(val place:String,val degrees:Int,val sky:String)
@Serializable data class SleepDay(val day: String, val minutes: Int? = null)
@Serializable data class AdaptiveDayRequest(val endTime: String, val busyMinutes: Int, val strategicMinutes: Int)
@Serializable data class AdaptiveDay(
    val date: String, val freeMinutes: Int, val strategicMinutes: Int, val conflict: Boolean,
    val scenarios: List<AdaptiveDayScenario>,
)
@Serializable data class AdaptiveDayScenario(val id: String, val label: String, val strategyMinutes: Int, val flexibleMinutes: Int)
@Serializable data class DayPlan(
    val body:Board,val revision:Int,val date:String,val progress:Map<String,Int>,val completed:Int,
    val available:Long?=null,val shop:Turnover?=null,val weather:Weather?=null,
    val sleepWeek: List<SleepDay> = emptyList(),
)
