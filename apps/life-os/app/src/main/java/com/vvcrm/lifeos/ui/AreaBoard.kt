package com.vvcrm.lifeos.ui

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.data.*

private fun deadline(step:AreaStep,today:String) = when {
    step.due.isBlank() -> "Без дати"
    step.due==today -> "Сьогодні"
    else -> (if(step.due<today)"Прострочено · " else "До ")+step.due.split("-").reversed().joinToString(".")
}

@Composable
internal fun AreaBoard(plan:DayPlan,go:(String)->Unit,home:Boolean=false,scope:String="",
                       open:(String)->Unit={},create:((String,String)->Unit)?=null){
    if(plan.areaOverview.isEmpty())return
    val today=plan.date
    val quiet=today in plan.body.rhythm.shifts || plan.guide?.focusId=="rest"
    var filter by rememberSaveable(scope,today){mutableStateOf("all")}
    val rows=plan.areaOverview.filter { (scope.isBlank()||it.area==scope) && areas.containsKey(it.area) }
    val due=rows.sumOf {it.overdue+it.today}
    val list=when(filter){
        "due"->rows.filter {it.today+it.overdue>0}
        "priority"->rows.filter {it.priority}
        else->rows
    }
    var more by rememberSaveable(scope,today,quiet){mutableStateOf(false)}
    val featured=rows.filter {it.priority || it.queue.isNotEmpty() || it.habitCount>0}
    Column(Modifier.fillMaxWidth(),verticalArrangement=Arrangement.spacedBy(6.dp)){
        if(scope.isBlank()){
            Row(Modifier.fillMaxWidth(),verticalAlignment=androidx.compose.ui.Alignment.CenterVertically){
                Text(if(home)"Мої сфери" else "Огляд сфер",Modifier.weight(1f),style=MaterialTheme.typography.titleMedium)
                if(home)FilledTonalButton({go("areas")}){Text("Усі сфери")}
            }
            if(home && quiet && !more){
                TextButton({more=true}){Text("Показати справи за бажанням")}
                return@Column
            }
            if(!home)Row(Modifier.horizontalScroll(rememberScrollState()),horizontalArrangement=Arrangement.spacedBy(8.dp)){
                listOf("all" to "Усі","due" to "До сьогодні · $due","priority" to "Пріоритети").forEach { (key,label)->
                    FilterChip(filter==key,{filter=key},{Text(label)})
                }
            }
            if(list.isEmpty())Text(if(filter=="priority")"Познач пріоритет у профілі сфери." else "На сьогодні все розібрано.")
        }
        val visible=if(home && !more)featured.ifEmpty { rows }.take(3) else list
        visible.forEach { s->
            val next=s.queue.firstOrNull()
            val title=areas[s.area].orEmpty()
            OutlinedCard(Modifier.fillMaxWidth()){
                Column(Modifier.padding(horizontal=12.dp,vertical=6.dp)){
                    Row(Modifier.fillMaxWidth(),verticalAlignment=androidx.compose.ui.Alignment.CenterVertically){
                        if(scope.isEmpty())FilledTonalButton({go("area/"+s.area)},Modifier.weight(1f)){
                            Text(title+if(s.priority)" ★" else "",Modifier.fillMaxWidth(),style=MaterialTheme.typography.titleMedium)
                        } else Text(if(s.priority)"У пріоритеті" else "Стан сфери",Modifier.weight(1f),style=MaterialTheme.typography.titleMedium)
                        Text(if(s.overdue>0)"Прострочено · "+s.overdue else "Відкрито · "+s.queue.size,
                            color=if(s.overdue>0)MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
                            style=MaterialTheme.typography.labelMedium)
                    }
                    Text(s.summary,style=MaterialTheme.typography.bodyMedium)
                    if(next!=null){
                        OutlinedButton({
                            when {
                                next.linked -> go("task/"+next.id)
                                home -> go("area/"+s.area+"/"+next.id)
                                else -> open(next.id)
                            }
                        },Modifier.fillMaxWidth()){
                            Column(Modifier.fillMaxWidth()){
                                Text(deadline(next,today),style=MaterialTheme.typography.labelSmall)
                                Text(next.title,maxLines=2,overflow=TextOverflow.Ellipsis)
                            }
                        }
                    } else if(s.latest!=null)OutlinedButton({
                        if(home)go("area/"+s.area+"/"+s.latest.id) else open(s.latest.id)
                    }){Text("Останнє · "+s.latest.title,maxLines=2,overflow=TextOverflow.Ellipsis)}
                    if(!home){
                        Text("Записів за 7 днів · "+s.week.sum()+
                            if(s.habitCount>0)"   ·   Звички сьогодні "+s.habitsDone+"/"+s.habitCount else "",
                            style=MaterialTheme.typography.bodySmall)
                        if(create!=null){
                            val kinds=kindsFor(s.area)
                            val actions=when {
                                scope.isBlank() -> listOf(when(s.area){"people"->"person";"home"->"household";else->kinds.first()})
                                scope in setOf("car","home","people") -> listOf("note","thought")
                                else -> kinds.filter { it !in setOf("note","thought","diary","win","experiment") ||
                                    (s.area=="personal" && it !in setOf("note","thought")) || (s.area=="growth" && it=="experiment") }
                            }
                            ActionTiles(actions){create(s.area,it)}
                        }
                    }
                }
            }
        }
        if(home && (more||rows.size>visible.size))TextButton({more=!more}){
            Text(if(more)"Згорнути" else "Ще "+(rows.size-visible.size)+" сфер")
        }
    }
}
