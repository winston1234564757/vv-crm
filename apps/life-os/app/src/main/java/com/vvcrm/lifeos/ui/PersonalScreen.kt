package com.vvcrm.lifeos.ui

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.LifeUiState
import com.vvcrm.lifeos.LifeViewModel
import com.vvcrm.lifeos.data.*

internal val areas = linkedMapOf(
    "personal" to "Особисте", "money" to "Фінанси", "shop" to "Магазин", "health" to "Здоров’я",
    "kitchen" to "Кухня", "car" to "Авто", "home" to "Дім", "people" to "Люди", "growth" to "Розвиток"
)

@Composable
internal fun PersonalScreen(state:LifeUiState, vm:LifeViewModel, habits:Boolean, initial:String?=null, go:(String)->Unit) {
    val day=state.plan
    if(day==null || state.offline) {
        Text("Для перегляду потрібен актуальний план. Онови дані.",Modifier.padding(20.dp))
        return
    }
    val b=day.body
    val enabled=!state.saving && !state.loading
    var area by remember { mutableStateOf(initial?.takeIf { it in areas } ?: if(habits) "" else "personal") }
    val stored=b.visions.find { it.area==area }
    var vision by remember(area,stored) { mutableStateOf(stored?:Vision(area)) }
    var title by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement=Arrangement.spacedBy(12.dp)) {
        val visible = b.habits.filter { area.isEmpty() || it.area == area }
        val done = visible.count { day.date in it.days }
        SectionBoard(com.vvcrm.lifeos.ui.theme.RhythmSection.Health, "Журнал · " + (areas[area] ?: "Усі сфери"),
            if (habits) "Сьогодні $done із " + visible.size else vision.one.ifBlank { "Мій орієнтир на рік" },
            if (habits) SectionStat("За тиждень", visible.sumOf { b.rhythm.copy(sessions = it.days).completed(day.date) }.toString())
            else SectionStat("Пріоритетні сфери", b.visions.count { it.priority }.toString()),
            if (habits) SectionStat("Ще сьогодні", (visible.size - done).toString())
            else SectionStat("Звички", visible.size.toString()) { go("focusHabits/" + area) }
        ) { go(if (area.isBlank()) "areas" else "area/" + area) }
        Row(Modifier.horizontalScroll(rememberScrollState()),horizontalArrangement=Arrangement.spacedBy(6.dp)) {
            if(habits) FilterChip(area=="",{area=""},{Text("Усі")})
            areas.forEach { (id,label) ->
                FilterChip(area==id,{area=id},{Text(if(b.visions.any{it.area==id && it.priority})"★ $label" else label)})
            }
        }
        if(habits) {
            GrowthPanel(day,vm,enabled,false,area)
            b.habits.filter { area.isEmpty() || it.area==area }.forEach { habit ->
                Column {
                    Row(verticalAlignment=androidx.compose.ui.Alignment.CenterVertically) {
                        Checkbox(day.date in habit.days,{vm.savePlan(day.revision,b.mark(habit.id,day.date))},enabled=enabled)
                        Text(habit.title,Modifier.weight(1f))
                        Text("Днів · "+b.rhythm.copy(sessions=habit.days).completed(day.date))
                    }
                    var edit by remember(habit.id) { mutableStateOf(false) }
                    TextButton({edit=!edit}) { Text((areas[habit.area]?:"Особисте")+" · змінити сферу") }
                    if(edit) areas.forEach { (id,label) ->
                        TextButton({
                            vm.savePlan(day.revision,b.copy(habits=b.habits.map { if(it.id==habit.id) it.copy(area=id) else it })){edit=false}
                        },enabled=enabled){Text(label)}
                    }
                }
            }
            OutlinedTextField(title,{title=it.take(150)},Modifier.fillMaxWidth(),label={Text("Нова звичка")},singleLine=true)
            Button({
                val habit=Habit(title.trim(),area=area.ifEmpty{"personal"})
                vm.savePlan(day.revision,b.copy(habits=b.habits+habit)){title=""}
            },enabled=enabled && title.isNotBlank() && b.habits.size<20) { Text("Додати · "+(areas[area]?:"Особисте")) }
            TextButton({go("me")}) { Text("Пріоритети та бачення") }
        } else {
            FilterChip(vision.priority,{vision=vision.copy(priority=!vision.priority)},{Text("Пріоритет зараз")})
            listOf("Зараз" to vision.current,"Через рік" to vision.one,"Через 3 роки" to vision.three,
                "Через 5 років" to vision.five).forEachIndexed { index,(label,value) ->
                OutlinedTextField(value,{s->
                    val text=s.take(500)
                    vision=when(index){
                        0->vision.copy(current=text)
                        1->vision.copy(one=text)
                        2->vision.copy(three=text)
                        else->vision.copy(five=text)
                    }
                },Modifier.fillMaxWidth(),label={Text(label)})
            }
            Text("Пов’язана ціль",style=MaterialTheme.typography.titleMedium)
            b.items.filter { it.kind=="goal" && !it.archived }.forEach { goal ->
                FilterChip(vision.goalId==goal.id,{vision=vision.copy(goalId=if(vision.goalId==goal.id)"" else goal.id)},{Text(goal.title)})
            }
            val count=b.habits.filter { it.area==area }.sumOf { b.rhythm.copy(sessions=it.days).completed(day.date) }
            if(vision.priority && count==0) Text("У пріоритетній сфері немає відміток звичок за тиждень. Перевір, чи всі дії записані.")
            else Text("Відміток звичок цього тижня · $count")
            OutlinedTextField(vision.reflection,{vision=vision.copy(reflection=it.take(500))},Modifier.fillMaxWidth(),label={Text("Що вплинуло на результат")})
            Button({vm.savePlan(day.revision,b.copy(visions=b.visions.filterNot{it.area==area}+vision))},
                enabled=enabled && vision!=stored) { Text("Зберегти бачення") }
            TextButton({go("plans")}) { Text("Мрії, цілі й проєкти") }
            TextButton({go("habits")}) { Text("Мої звички") }
        }
        state.error?.let {Text(it,color=MaterialTheme.colorScheme.error)}
    }
}
