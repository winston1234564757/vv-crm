package com.vvcrm.lifeos.data

import kotlinx.serialization.Serializable
import java.util.UUID

@Serializable data class ProjectEvent(
    val project:String,val day:String,val kind:String,val text:String,
    val minutes:Int=0,val link:String="",val dependency:String="",val id:String=UUID.randomUUID().toString(),
)
@Serializable data class ProjectHistory(
    val state:String,val since:String,val moved:String,val elapsed:Int,val minutes:Int,val stuck:Boolean,
    val missing:List<String>,val criteria:List<String>,val next:String,val reason:String,
)
