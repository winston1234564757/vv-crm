package com.vvcrm.lifeos.data

import kotlinx.serialization.Serializable
import java.util.UUID

@Serializable data class Cooking(val equipment:String="",val minutes:Int=0,val priced:String="")
@Serializable data class StockLine(val name:String,val qty:Double,val unit:String,val id:String=UUID.randomUUID().toString())
@Serializable data class MenuLine(val recipe:String,val day:String,val portions:Int,val id:String=UUID.randomUUID().toString(),val packed:Boolean=false)
@Serializable data class Kitchen(val stock:List<StockLine> = emptyList(),val menu:List<MenuLine> = emptyList())
@Serializable data class KitchenPreview(
    val samples:List<JournalEntry>,val ready:List<String>,val missing:Int,
    val buy:List<Ingredient>,val used:List<Ingredient>,val remaining:List<StockLine>,
)

fun Ingredient.display()=name+" · "+java.math.BigDecimal.valueOf(qty).stripTrailingZeros().toPlainString().replace('.',',')+" "+unit

fun DayPlan.packMenu():Board? {
    val preview=kitchenPreview?:return null
    if(preview.missing!=0 || body.kitchen.menu.none { !it.packed })return null
    val rows=preview.buy.map { JournalEntry(area="kitchen",kind="buy",day=date,title=it.name,
        text=it.display()+" · Меню "+date.split("-").reversed().joinToString(".")) }
    return body.copy(kitchen=Kitchen(preview.remaining,body.kitchen.menu.map { it.copy(packed=true) }),
        journal=rows+body.journal)
}
