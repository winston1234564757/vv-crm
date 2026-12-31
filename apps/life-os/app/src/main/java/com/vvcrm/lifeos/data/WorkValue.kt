package com.vvcrm.lifeos.data

import kotlinx.serialization.Serializable

@Serializable data class WorkPeriod(val month:String,val through:String,val minutes:Int,val included:List<String>)
@Serializable data class EarningChoice(val id:String,val name:String)
@Serializable data class WorkValue(val month:String,val through:String,val income:Long,val minutes:Int,
    val choices:List<EarningChoice>,val cost:Map<String,Long>)
