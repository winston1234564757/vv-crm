package com.vvcrm.lifeos.data

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.*
import com.vvcrm.lifeos.util.Money
import java.util.UUID
import java.time.LocalDate

@Serializable data class Schedule(
    val id:String,val kind:String,val amount:Long,val account:String,val category:String,
    val date:String,val freq:String,val interval:Int,val note:String?=null
) {
    fun command(stop:Boolean)=buildJsonObject {
        put("id",id)
        put("action",if(stop)"stop" else "confirm")
        if(!stop)put("date",date)
    }
}

data class ScheduleForm(
    val account:String,val day:String,val kind:String="expense",val amount:String="",val category:String="",
    val custom:String="",val note:String="",val frequency:String="monthly",val interval:String="1",val end:String="",
) {
    fun payload(options:List<ExpenseOption>,id:String,categoryId:String):JsonObject? {
        val minor=Money.parseToMinor(amount)?.takeIf { it>0 && it<=9007199254740991L }?:return null
        val step=interval.toIntOrNull()?.takeIf { it in 1..99 }?:return null
        if(account.isBlank() || kind !in listOf("income","expense") || frequency !in listOf("weekly","monthly","yearly"))return null
        if(runCatching {LocalDate.parse(day);end.isEmpty() || LocalDate.parse(end)>=LocalDate.parse(day)}.getOrDefault(false).not())return null
        val name=if(category.isEmpty())custom.trim() else category
        if(name.isBlank() || name.length>120 || note.length>500)return null
        val known=options.find { expenseKey(it.name)==expenseKey(name) }
        if(known==null && category.isNotEmpty())return null
        return buildJsonObject {
            put("action","create");put("id",id);put("kind",kind);put("account_id",account)
            put("amount_minor",minor);put("category_id",known?.id?:categoryId)
            if(known?.id==null)put("new_category",known?.name?:name)
            put("freq",frequency);put("interval",step);put("anchor_date",day)
            if(end.isNotBlank())put("end_date",end)
            if(note.isNotBlank())put("note",note.trim())
        }
    }
}

class ScheduleRequest {
    private var last:ScheduleForm?=null
    private var id=""
    private var categoryId=""
    fun prepare(value:ScheduleForm,options:List<ExpenseOption>):JsonObject? {
        if(last!=value) {
            id=UUID.randomUUID().toString()
            categoryId=UUID.randomUUID().toString()
            last=value
        }
        return value.payload(options,id,categoryId)
    }
}
