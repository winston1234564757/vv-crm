package com.vvcrm.lifeos.data

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.*
import java.util.UUID

@Serializable data class Aim(
    val kind:String,val id:String=UUID.randomUUID().toString(),val title:String="",val description:String="",
    val date:String="",val parent:String="",val projects:List<String> = emptyList(),
    val target:Double=0.0,val current:Double=0.0,val unit:String="",val done:Boolean=false,val archived:Boolean=false,
)
@Serializable data class Habit(val title:String,val id:String=UUID.randomUUID().toString(),val days:List<String> = emptyList(),val area:String="personal")
@Serializable data class Vision(
    val area:String, val priority:Boolean=false, val current:String="", val one:String="", val three:String="",
    val five:String="", val reflection:String="", val goalId:String="",
)
@Serializable data class ProjectIdea(
    val name: String, val id: String = UUID.randomUUID().toString(), val reviewAt: Long = 0L,
) {
    fun defer(now: Long) = copy(reviewAt = now + 72L * 60 * 60 * 1000)
}
@Serializable data class Incubator(val limit: Int = 3, val ideas: List<ProjectIdea> = emptyList()) {
    fun pending(projects: List<LifeProject>): List<ProjectIdea> {
        val started = projects.map { it.id }.toSet()
        return ideas.filterNot { it.id in started }.sortedBy { it.reviewAt }
    }
}
@Serializable data class Capsule(
    val title:String,val body:String,val created:String,val on:String="",val goal:String="",val milestone:String="",
    val opened:String="",val id:String=UUID.randomUUID().toString(),
)
@Serializable data class PassportLayout(
    val name:String,val fields:List<String>,val stages:List<String>,val criteria:List<String>,val hidden:List<String>,
    val id:String=UUID.randomUUID().toString(),
)
@Serializable data class Board(
    val items:List<Aim>,val widgets:List<String>,val auto:Boolean,val name:String,val city:String,
    val limit:Long,val sleep:Int,val night:String,val habits:List<Habit>,
    val phoneWidgets:List<String>? = null,
    val rhythm:WeeklyRhythm = WeeklyRhythm(),
    val purchases:List<Purchase> = emptyList(),
    val collections:List<TaskCollection> = emptyList(),
    val visions:List<Vision> = emptyList(),
    val journal:List<JournalEntry> = emptyList(),
    val incubator:Incubator = Incubator(),
    val projectLog:List<ProjectEvent> = emptyList(),
    val dayChoices:List<DayChoice> = emptyList(),
    val measurements:List<Measurement> = emptyList(),
    val meals:List<Meal> = emptyList(),
    val tracks:List<Track> = emptyList(),
    val review:ReviewPrefs = ReviewPrefs(),
    val kitchen:Kitchen = Kitchen(),
    val rules:List<Routine> = emptyList(),
    val layouts:List<PassportLayout> = emptyList(),
    val capsules:List<Capsule> = emptyList(),
    val setup:List<String> = emptyList(),
    val workTime:List<WorkPeriod> = emptyList(),
    val skipped:List<String> = emptyList(),
) {
    fun without(id:String)=copy(items=items.filter { it.id!=id }.map { if(it.parent==id) it.copy(parent="") else it },
        visions=visions.map { if(it.goalId==id) it.copy(goalId="") else it })
    fun upsert(a:Aim)=copy(items=if(items.any { it.id==a.id }) items.map { if(it.id==a.id) a else it } else items+a)
    fun mark(id:String,date:String)=copy(habits=habits.map { h->
        if (h.id!=id) h else h.copy(days=if(date in h.days) h.days-date else (h.days+date).sorted().takeLast(366))
    })
    fun payload(revision:Int)=buildJsonObject {
        put("revision",revision)
        put("body",Json { encodeDefaults=true }.encodeToJsonElement(serializer(),this@Board))
    }
}
@Serializable data class Turnover(val total:Long,val count:Int,val week:List<Long>,val todayCount:Int?=null)
@Serializable data class Purchase(val accountId:String,val categoryId:String,val amount:Long,val quick:Boolean=false)
@Serializable data class TaskCollection(
    val id: String, val name: String, val query: String, val status: String,
    val projectId: String, val readyOnly: Boolean, val important: Boolean,
) {
    fun matches(task:LifeTask, project:String?, available:Set<String>): Boolean =
        (status=="all" || status==task.status) && (projectId.isEmpty() || projectId==task.projectId) &&
            (!important || task.priority==3) && (!readyOnly || task.id in available) &&
            listOf(task.title,task.notes.orEmpty(),project.orEmpty()).joinToString(" ").contains(query.trim(),true)
}
@Serializable data class WeeklyRhythm(
    val shifts: List<String> = emptyList(),
    val sessions: List<String> = emptyList(),
    val blocks: Int = 2,
    val minutes: Int = 30,
) {
    fun changeShift(day:String) = copy(shifts = if (day in shifts) shifts-day else (shifts+day).sorted().takeLast(366))
    fun completed(day:String):Int {
        val date = java.time.LocalDate.parse(day)
        val monday = date.minusDays(date.dayOfWeek.value.toLong()-1).toString()
        return sessions.count { it in monday..day }
    }
    fun addBlock(day:String) = copy(sessions = (sessions+day).sorted().takeLast(1000))
    fun undoBlock(day:String) = copy(sessions = sessions-day)
}
@Serializable data class Weather(val place:String,val degrees:Int,val sky:String)
@Serializable data class SleepDay(val day: String, val minutes: Int? = null)
@Serializable data class AdaptiveDayRequest(val endTime: String, val busyMinutes: Int, val strategicMinutes: Int)
@Serializable data class AdaptiveDay(
    val date: String, val freeMinutes: Int, val strategicMinutes: Int, val conflict: Boolean,
    val scenarios: List<AdaptiveDayScenario>,
)
@Serializable data class AdaptiveDayScenario(val id: String, val label: String, val strategyMinutes: Int, val flexibleMinutes: Int)
@Serializable data class AreaStep(val id:String,val title:String,val due:String,val linked:Boolean)
@Serializable data class AreaLatest(val id:String,val title:String,val day:String)
@Serializable data class AreaOverview(
    val area:String,val priority:Boolean,val queue:List<AreaStep>,val overdue:Int,val today:Int,
    val week:List<Int>,val habitCount:Int,val habitsDone:Int,val summary:String,val latest:AreaLatest?=null,
)
@Serializable data class DayPlan(
    val body:Board,val revision:Int,val date:String,val progress:Map<String,Int>,val completed:Int,
    val available:Long?=null,val shop:Turnover?=null,val weather:Weather?=null,
    val sleepWeek: List<SleepDay> = emptyList(),
    val expenses: Map<String,JournalExpense>? = null,
    val projectCosts: Map<String,ProjectCost>? = null,
    val histories: Map<String,ProjectHistory> = emptyMap(),
    val guide:DayGuide? = null,
    val report:ActivityReport? = null,
    val kitchenPreview:KitchenPreview? = null,
    val work:WorkValue? = null,
    val basicLayouts:List<PassportLayout> = emptyList(),
    val areaOverview:List<AreaOverview> = emptyList(),
)
