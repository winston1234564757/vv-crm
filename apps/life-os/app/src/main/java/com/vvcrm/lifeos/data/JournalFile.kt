package com.vvcrm.lifeos.data

import kotlinx.serialization.Serializable
import java.util.UUID

@Serializable data class JournalFile(val mime:String,val payload:String,val id:String=UUID.randomUUID().toString())
@Serializable data class MediaResponse(val file:JournalFile?=null)
@Serializable data class PendingThought(
    val id: String,
    val day: String,
    val title: String,
    val text: String = "",
    val area: String = "personal",
)
