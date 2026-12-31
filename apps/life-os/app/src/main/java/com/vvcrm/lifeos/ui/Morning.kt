package com.vvcrm.lifeos.ui

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vvcrm.lifeos.LifeUiState
import com.vvcrm.lifeos.LifeViewModel
import com.vvcrm.lifeos.data.*
import com.vvcrm.lifeos.util.Money
import java.time.LocalDate

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextOverflow
import com.vvcrm.lifeos.R
import com.vvcrm.lifeos.ui.theme.Rhythm
import com.vvcrm.lifeos.ui.theme.RhythmSection
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

private val ink=Color(0xff102543)
private val azure=Color(0xff075df2)
private val shape=RoundedCornerShape(22.dp)
private fun amount(cents:Long)=Money.formatMinor(cents).replace(",00 ₴"," ₴")
private fun DayPlan.conditions():String=listOfNotNull(
    weather?.let { it.place+"  "+it.degrees+"°  "+it.sky },
    if(body.night==date && body.sleep>0) "Сон "+body.sleep/60+" год "+body.sleep%60+" хв" else null
).joinToString("   ·   ")

@Composable
private fun Town(modifier:Modifier,cloudy:Boolean=false){
    Box(modifier.background(Color(0xffabebff))){
        Image(painterResource(R.drawable.life_town),null,Modifier.matchParentSize(),
            contentScale=ContentScale.Crop,alignment=Alignment.CenterEnd)
        Box(Modifier.matchParentSize().background(Brush.verticalGradient(listOf(
            if(cloudy)Color(0xB7B3CEE8) else Color(0x669CE9FF),Color(0x44FAFFFF),Color.Transparent))))
    }
}

@Composable
internal fun Morning(state:LifeUiState,vm:LifeViewModel,now:Instant,zone:ZoneId,archived:Set<String>,go:(String)->Unit,onOpenTask:(String)->Unit,focus:@Composable ()->Unit){
    val day=state.plan
    val date=now.atZone(zone).toLocalDate().toString()
    val heavy = day?.date == date && day.body.rhythm.shifts.contains(date)
    val label=now.atZone(zone).format(DateTimeFormatter.ofPattern("EEEE, d MMMM",Locale.forLanguageTag("uk-UA"))).replaceFirstChar { it.titlecase() }
    val prefs=LocalContext.current.getSharedPreferences("morning",0)
    val key="brief-"+state.email.hashCode()
    var show by rememberSaveable(date){ mutableStateOf(false) }
    var config by remember { mutableStateOf(false) }
    LaunchedEffect(day?.date,date,day?.body?.auto,state.offline){
        if(day?.date==date && day.body.auto && prefs.getString(key,null)!=date && !state.offline){
            show=true
            prefs.edit().putString(key,date).apply()
        }
    }
    val name=day?.body?.name.orEmpty().takeIf { it.isNotBlank() }?.let { ", "+it }.orEmpty()
    val count=state.today?.tasksDue.orEmpty().size
    val first=remember(state.tasks,archived,now,zone){nextActions(state.tasks,archived,now,zone).ready.firstOrNull()?.task}
    val cloudy=day?.weather?.sky?.let {it!="Сонячно"}?:false
    Column(Modifier.fillMaxWidth().padding(horizontal = Rhythm.spaceLg), verticalArrangement = Arrangement.spacedBy(Rhythm.spaceSm)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text("Сьогодні", Modifier.weight(1f), style = MaterialTheme.typography.headlineMedium)
            IconButton({show=true}) { Icon(Icons.Outlined.PlayArrow, "Відкрити ранковий брифінг") }
            IconButton({if(day!=null)config=true}, enabled = day != null && !state.offline) {
                Icon(Icons.Outlined.Tune, "Налаштувати день")
            }
            IconButton({go("settings")}) { Icon(Icons.Outlined.Settings, "Налаштування") }
        }
        Text(label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        if (day != null && day.date == date) {
            WeeklyControls(day, !state.saving && !state.offline) { rhythm ->
                vm.savePlan(day.revision, day.body.copy(rhythm=rhythm))
            }
        }
        val rest=heavy || (day?.date==date && day.guide?.focusId=="rest")
        var reveal by rememberSaveable(date,rest){mutableStateOf(false)}
        if(rest)TextButton({reveal=!reveal}){Text(if(reveal)"Згорнути справи" else "Переглянути справи за бажанням")}
        if (!rest || reveal) focus()
        Row(Modifier.horizontalScroll(rememberScrollState())) {
            TextButton({go("thought")}){Text("+ Думка")}
            TextButton({go("shopping")}){Text("Покупки")}
            TextButton({go("history")}){Text("Мій шлях")}
        }
    }
    if(config&&day!=null)BoardEditor(day,vm,!state.saving){config=false}
    if(show) {
        val wallet=state.wallet
        AlertDialog(
            onDismissRequest = { show = false },
            title = { Text("Доброго ранку$name", style = MaterialTheme.typography.headlineSmall) },
            text = {
                Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(Rhythm.spaceSm)) {
                    Town(Modifier.fillMaxWidth().height(112.dp).clip(MaterialTheme.shapes.medium), cloudy = cloudy)
                    Text(label, style = MaterialTheme.typography.bodySmall)
                    Text("Наступна дія", style = MaterialTheme.typography.labelLarge)
                    Text(if (heavy) "Мінімум виконано. Залиш вечір вільним." else if(day?.guide?.focusId=="rest")"Відпочинок" else first?.title ?: "Відкрий план дня", style = MaterialTheme.typography.titleMedium)
                    Text("Справ на сьогодні: $count", style = MaterialTheme.typography.bodyMedium)
                    day?.conditions()?.takeIf { it.isNotBlank() }?.let { Text(it) }
                    wallet?.takeUnless { state.offline || state.walletError != null }?.let {
                        Text("На рахунках: ${Money.formatMinor(it.balance)}")
                    }
                    day?.shop?.let { Text("МобіМаркет: ${amount(it.total)}") }
                }
            },
            confirmButton = {
                val relax=heavy || day?.guide?.focusId=="rest"
                RhythmAction(if (relax) "Готово" else "До справи", { show = false; if (!relax) first?.let { onOpenTask(it.id) } }, section = RhythmSection.Tasks)
            },
            dismissButton = { TextButton({show=false}) { Text("Пропустити") } },
        )
    }
}

@Composable
internal fun DayTiles(state:LifeUiState,vm:LifeViewModel,go:(String)->Unit,pick:(String)->Unit){
    val w=state.wallet
    val day=state.plan
    var config by remember { mutableStateOf(false) }
    if(day==null){
        if(state.planError)TextButton({vm.refreshPlan()}){Text("Плани не завантажились · Повторити")}
        else LinearProgressIndicator(Modifier.fillMaxWidth())
        return
    }
    val b=day.body
    if(config)BoardEditor(day,vm,!state.saving){config=false}
    Column(verticalArrangement=Arrangement.spacedBy(10.dp)){
        (b.phoneWidgets ?: b.widgets).chunked(2).forEach { pair->
            Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min),horizontalArrangement=Arrangement.spacedBy(10.dp)){
                pair.forEach { key->
                    val blueTile=key=="money"
                    val action:()->Unit=when(key){
                        "money" -> {{go("finance")}}
                        "debts" -> {{go("debts")}}
                        "goals" -> {{go("plans")}}
                        "habits" -> {{go("habits")}}
                        "discipline" -> {{go("tasks")}}
                        else -> {{config=true}}
                    }
                    Surface(onClick=action,modifier=Modifier.weight(1f).fillMaxHeight(),shape=shape,
                        color=if(blueTile)azure else MaterialTheme.colorScheme.surface,
                        contentColor=if(blueTile)Color.White else MaterialTheme.colorScheme.onSurface){
                        Column(Modifier.padding(13.dp),verticalArrangement=Arrangement.spacedBy(7.dp)){
                            Text(if(blueTile&&day.available!=null)"Ліміт на день" else widgetNames[key].orEmpty(),fontSize=14.sp,fontWeight=FontWeight.Bold)
                            when(key){
                                "money"->{
                                    Text(amount(day.available?:w?.balance?:0L),fontWeight=FontWeight.ExtraBold,fontSize=22.sp,lineHeight=26.sp)
                                    Text(if(day.available!=null)"Залишок із "+amount(b.limit) else "На рахунках",fontSize=12.sp)
                                    Spark(w?.week.orEmpty(),Color(0xff65ffed))
                                    if(w?.accounts.isNullOrEmpty())TextButton({pick("account")}){Text("+ Рахунок",color=Color.White)}
                                    else Row{
                                        listOf("expense" to "Витрата","income" to "Дохід").forEach { (k,label)->
                                            TextButton({pick(k)},modifier=Modifier.weight(1f),contentPadding=PaddingValues(0.dp)){Text(label,fontSize=12.sp,color=Color.White)}
                                        }
                                    }
                                }
                                "shop"->{
                                    Text("Мої продажі · 7 днів",fontSize=12.sp)
                                    Text(day.shop?.let {amount(it.total)}?:"Немає даних",fontWeight=FontWeight.ExtraBold,fontSize=21.sp,lineHeight=26.sp)
                                    day.shop?.let {
                                        Text("Чеків  "+it.count,fontSize=13.sp)
                                        Spark(it.week,Color(0xffff7624))
                                    }
                                }
                                "goals"->{
                                    val a=b.items.firstOrNull { !it.archived&&!it.done }
                                    Text(a?.title?:"+ Додати ціль",fontWeight=FontWeight.Bold,maxLines=3,overflow=TextOverflow.Ellipsis)
                                    if(a!=null){
                                        val score=day.progress[a.id]?:0
                                        LinearProgressIndicator({score/100f},Modifier.fillMaxWidth())
                                        Text("$score%")
                                    }
                                }
                                "debts"->{
                                    Text(if(w==null)"—" else if(w.debts.isEmpty())"+ Додати борг" else amount(w.owed),fontWeight=FontWeight.Bold,fontSize=19.sp)
                                    if(w!=null&&w.principal>0)LinearProgressIndicator({1-w.owed.toFloat()/w.principal},Modifier.fillMaxWidth(),color=Color(0xff8057ef))
                                    Text("Залишок тіла",fontSize=12.sp)
                                    w?.debts?.nextObligation()?.let { next ->
                                        next.deadline?.let { Text(it.formattedDate() + " · " + next.name, fontSize=12.sp) }
                                    }
                                }
                                "habits"->{
                                    if(b.habits.isEmpty())Text("+ Налаштувати")
                                    b.habits.forEach { h->
                                        Row(verticalAlignment=Alignment.CenterVertically){
                                            Checkbox(day.date in h.days,{vm.savePlan(day.revision,b.mark(h.id,day.date))},enabled=!state.saving)
                                            Text(h.title,fontSize=13.sp)
                                        }
                                    }
                                }
                                "discipline"->{
                                    Text("Виконано  "+day.completed,fontWeight=FontWeight.Bold)
                                }
                            }
                        }
                    }
                }
            }
        }
        Row(verticalAlignment=Alignment.CenterVertically){
            Text("План дня",Modifier.weight(1f),fontWeight=FontWeight.Bold,fontSize=20.sp)
            TextButton({go("tasks")}){Text("Усі задачі")}
        }
    }
}

@Composable
private fun Spark(values:List<Long>,color:Color){
    if(values.size<2)return
    Canvas(Modifier.fillMaxWidth().height(40.dp).padding(3.dp)){
        val peak=values.max().coerceAtLeast(1L)
        val points=values.mapIndexed { i,v->Offset(size.width*i/(values.size-1),size.height*(1f-v.toFloat()/peak)) }
        points.zipWithNext().forEach { (a,b)->drawLine(color,a,b,2.dp.toPx()) }
        points.forEach { drawCircle(color,2.7.dp.toPx(),it) }
    }
}
