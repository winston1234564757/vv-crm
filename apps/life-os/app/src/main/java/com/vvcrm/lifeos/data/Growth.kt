package com.vvcrm.lifeos.data

import kotlinx.serialization.Serializable
import java.util.UUID

@Serializable data class Track(
    val title:String,val area:String,val source:String,val method:String,val start:String,val end:String,
    val levels:List<Double>,val unit:String="",val ref:String="",val threshold:Double=0.0,val misses:Int=0,
    val values:Map<String,Double> = emptyMap(),val archived:Boolean=false,val id:String=UUID.randomUUID().toString(),
)
@Serializable data class ReviewPrefs(
    val period:String="week",val until:String="",val compare:String="",
    val order:List<String> = listOf("tasks","blocks","work","habits","wins","training","energy"),
)
@Serializable data class ReportMetric(val key:String,val label:String,val now:Double?,val was:Double?,val samples:Int)
@Serializable data class AreaActivity(val area:String,val priority:Boolean,val now:Int,val was:Int)
@Serializable data class TrackScore(
    val id:String,val actual:Double?,val was:Double?,val level:Int?,val next:Double?,val status:String,
    val samples:Int,val unknown:Int,val failed:Int,val daily:Boolean,
)
@Serializable data class ActivityReport(
    val from:String,val until:String,val before:String,val previous:String,val metrics:List<ReportMetric>,
    val areas:List<AreaActivity>,val results:List<TrackScore>,val pairs:Int,val shortSleep:Double?,val longSleep:Double?,
)
