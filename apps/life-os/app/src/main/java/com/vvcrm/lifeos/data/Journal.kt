@file:OptIn(kotlinx.serialization.ExperimentalSerializationApi::class)
package com.vvcrm.lifeos.data

import kotlinx.serialization.Serializable
import kotlinx.serialization.EncodeDefault
import java.time.LocalDate
import java.time.Instant
import java.time.ZoneId
import java.util.UUID
import java.math.BigDecimal
import java.math.RoundingMode

val journalKinds = linkedMapOf(
    "fuel" to "Заправка", "vehicle" to "Автомобіль","defect" to "Дефект","household" to "Дім або зона","upkeep" to "Обслуговування",
    "person" to "Картка людини","gift" to "Подарунок","contact" to "Зв’язатися","occasion" to "Важлива дата",
    "decision" to "Рішення","delegate" to "Делегування","later" to "Подивитися пізніше","idea" to "Ідея",
    "thought" to "Думка", "note" to "Нотатка", "diary" to "Щоденник", "win" to "Досягнення",
    "experiment" to "Експеримент", "shift" to "Зміна", "training" to "Тренування", "energy" to "Енергія",
    "recipe" to "Рецепт", "buy" to "Покупка", "service" to "Сервіс", "repair" to "Ремонт",
    "promise" to "Обіцянка", "practice" to "Практика", "wish" to "Бажана покупка",
)
val journalUnits = mapOf("shift" to "год","training" to "хв","practice" to "хв","energy" to "з 5","recipe" to "порцій","service" to "км")
val estimateKinds = setOf("fuel","service","repair","recipe","buy","wish","gift","upkeep")
val cardKinds=setOf("vehicle","person","household")
val phases=mapOf("plan" to "Заплановано","research" to "Дослідження","trial" to "Перевірка","doing" to "У роботі","wait" to "Очікування","ready" to "Готово")
@Serializable data class EntryDetail(
    val card:String="",val goal:String="",val project:String="",val phase:String="plan",val reserve:Boolean=false,
    val outcome:String="",val result:String="",val link:String="",val details:String="",
)
@Serializable data class JournalExpense(val amount:Long, val day:String, val voided:Boolean)
@Serializable data class ProjectCost(val spent:Long, val remaining:Long?, val entries:List<String>)
fun JournalEntry.expenseId():String? = id.takeIf { kind in estimateKinds && kind != "recipe" }
fun kindsFor(area:String) = (when(area) {
    "money" -> listOf("wish")
    "kitchen" -> listOf("recipe","buy")
    "home" -> listOf("buy","repair","household","upkeep")
    "people" -> listOf("promise","person","gift","contact","occasion")
    "health" -> listOf("training","energy")
    "growth" -> listOf("practice","experiment","later","idea")
    "car" -> listOf("vehicle","fuel","defect","service","repair")
    "shop" -> listOf("shift","decision","delegate")
    else -> listOf("diary","win","later","idea")
} + listOf("note","thought","diary","win","experiment")).distinct()

@Serializable data class Ingredient(val name:String,val qty:Double,val unit:String)
@Serializable data class JournalEntry(
    val id:String=UUID.randomUUID().toString(), val area:String, val kind:String,
    val day:String, val title:String="", val text:String="", val due:String="",
    val archived:Boolean=false,val completed:String="",
    // Board includes defaults, whereas the shared schema permits omitted optional fields only.
    @EncodeDefault(EncodeDefault.Mode.NEVER) val value:Int?=null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val estimate:Long?=null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val ingredients:List<Ingredient>?=null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val source:String?=null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val expenseProject:String?=null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val detail:EntryDetail?=null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val cook:Cooking?=null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val facts:Map<String,String>?=null,
) {
    fun actionable() = due.isNotEmpty() || kind in setOf("buy","repair","promise","wish","experiment","gift","contact","upkeep","defect","decision","delegate","later","idea")
    fun task(project:String?) = TaskFormData(title,notes=text.ifBlank { null },projectId=project,dueDate=due.ifBlank { null })
    fun valid(today:String):Boolean {
        val limit=when(kind) {
            "training","practice" -> 1440
            "energy" -> 5
            "shift" -> 24
            "recipe" -> 100
            "service" -> 9999999
            else -> 0
        }
        return title.isNotBlank() && title.length<=140 && text.length<=1000 && kind in kindsFor(area) &&
            (detail?.reserve!=true || (due.isNotBlank() && estimate!=null && expenseId()!=null)) &&
            (detail==null || detail.link.isEmpty() || detail.link.startsWith("https://",true)) &&
            runCatching { LocalDate.parse(day); if(due.isNotBlank()) LocalDate.parse(due); day<=today }.getOrDefault(false) &&
            (if(limit==0) value==null else value!=null && value in 1..limit) &&
            (estimate==null || kind in estimateKinds && estimate in 1..1000000000000L) &&
            (ingredients==null || kind=="recipe" && ingredients.size<=24 && ingredients.all {
                it.name.isNotBlank() && it.name.length<=80 && it.unit.length<=12 && it.qty>0 && it.qty<=100000
            })
    }
    fun scaled(portions:Int):List<Pair<String,String>> {
        if(kind!="recipe" || value==null || value<1 || portions !in 1..100)return emptyList()
        return ingredients.orEmpty().map {
            val n=BigDecimal.valueOf(it.qty).multiply(portions.toBigDecimal())
                .divide(value.toBigDecimal(),4,RoundingMode.HALF_UP).stripTrailingZeros().toPlainString().replace('.',',')
            it.name to (n+" "+it.unit).trim()
        }
    }
    fun shopping(portions:Int,today:String) = scaled(portions).map { (name,amount)->
        JournalEntry(area="kitchen",kind="buy",day=today,title=name,text=amount+" · "+title,source=id)
    }
}
fun Board.withEntry(entry:JournalEntry):Board = copy(journal=if(journal.any { it.id==entry.id })
    journal.map { if(it.id==entry.id) entry else it } else listOf(entry)+journal)
fun JournalEntry.isPending(links:Map<String,LifeTask>) = !archived && completed.isBlank() && (links[id]?.status?:"todo")=="todo"

data class JournalStats(val days:Int,val training:Int,val practice:Int,val hours:Int,val energy:Double?,val actions:Int)
fun journalStats(entries:List<JournalEntry>,end:LocalDate,length:Int,links:Map<String,LifeTask>,zone:String):JournalStats {
    val range=end.minusDays(length-1L).toString()..end.toString()
    val active=entries.filterNot { it.archived }
    val rows=active.filter { it.day in range }
    fun total(key:String)=rows.filter { it.kind==key }.sumOf { it.value?:0 }
    val energy=rows.filter { it.kind=="energy" }.mapNotNull { it.value }
    val completed=active.count { e->
        val task=links[e.id]
        val day=if(task==null)e.completed else runCatching {
            Instant.parse(task.completedAt).atZone(ZoneId.of(zone)).toLocalDate().toString()
        }.getOrDefault("")
        e.actionable() && day in range
    }
    return JournalStats(rows.map { it.day }.distinct().size,total("training"),total("practice"),total("shift"),
        energy.takeIf { it.isNotEmpty() }?.let { Math.round(it.average()*10)/10.0 },completed)
}
