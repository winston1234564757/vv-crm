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
import com.vvcrm.lifeos.util.DateTimeUtils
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
internal fun Morning(state:LifeUiState,vm:LifeViewModel,now:Instant,zone:ZoneId,archived:Set<String>,go:(String)->Unit,onOpenTask:(String)->Unit,returning:Boolean,focus:@Composable ()->Unit){
    val day=state.plan
    val date=now.atZone(zone).toLocalDate().toString()
    val heavy = day?.date == date && day.body.rhythm.shifts.contains(date)
    val label=now.atZone(zone).format(DateTimeFormatter.ofPattern("EEEE, d MMMM",Locale.forLanguageTag("uk-UA"))).replaceFirstChar { it.titlecase() }
    val prefs=LocalContext.current.getSharedPreferences("morning",0)
    val key="brief-"+state.email.hashCode()
    var show by rememberSaveable(date){ mutableStateOf(false) }
    var config by remember { mutableStateOf(false) }
    LaunchedEffect(day?.date,date,day?.body?.auto,state.offline,returning){
        if(day?.date==date && day.body.auto && prefs.getString(key,null)!=date && !state.offline && !returning){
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
        val current=day?.takeIf { it.date==date && !state.planError }
        Surface(shape=MaterialTheme.shapes.large,color=MaterialTheme.colorScheme.surface){
            Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min),verticalAlignment=Alignment.CenterVertically){
                Column(Modifier.weight(1f).padding(12.dp),verticalArrangement=Arrangement.spacedBy(4.dp)){
                    Text(label,style=MaterialTheme.typography.titleMedium,fontWeight=FontWeight.Bold)
                    current?.conditions()?.takeIf(String::isNotBlank)?.let { Text(it,style=MaterialTheme.typography.bodySmall) }
                    if(current!=null && state.today?.date==date)Text("На сьогодні · $count    Виконано · "+current.completed,style=MaterialTheme.typography.labelMedium)
                }
                Town(Modifier.fillMaxHeight().width(96.dp),cloudy)
            }
        }
        WalletPanel(state,vm,"today",navigate=go)
        val fixed=nextFixedBlock(state.today?.takeIf { it.date==date }?.timeBlocks.orEmpty(),now)
        if(fixed!=null)Surface(onClick={onOpenTask(fixed.id)},modifier=Modifier.fillMaxWidth(),
            shape=MaterialTheme.shapes.medium,color=MaterialTheme.colorScheme.secondaryContainer){
            Row(Modifier.padding(12.dp),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(10.dp)){
                Icon(Icons.Outlined.Schedule,null,Modifier.size(20.dp))
                Column(Modifier.weight(1f)){
                    Text("За розкладом · "+DateTimeUtils.formatTime(fixed.scheduledStart,zone)+"–"+
                        DateTimeUtils.formatTime(fixed.scheduledEnd,zone),style=MaterialTheme.typography.labelMedium)
                    Text(fixed.title,maxLines=2,overflow=TextOverflow.Ellipsis,fontWeight=FontWeight.SemiBold)
                }
                Icon(Icons.Outlined.ChevronRight,null)
            }
        }
        val rest=heavy || (day?.date==date && day.guide?.focusId=="rest")
        var reveal by rememberSaveable(date,rest){mutableStateOf(false)}
        if(rest && !returning)TextButton({reveal=!reveal}){Text(if(reveal)"Згорнути справи" else "Переглянути справи за бажанням")}
        if (!rest || reveal || returning) focus()
        if (current!=null) {
            WeeklyControls(current,!state.saving && !state.loading && !state.offline) { rhythm ->
                vm.savePlan(current.revision,current.body.copy(rhythm=rhythm))
            }
            DayTiles(state,vm,go,featured=false)
        }
        Row(Modifier.horizontalScroll(rememberScrollState())) {
            TextButton({go("areas")}){Text("Сфери")}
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
                    day?.shop?.let { Text("Продажі за 7 днів · ${amount(it.total)}") }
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

internal fun nextFixedBlock(tasks:List<LifeTask>,now:Instant):LifeTask? =
    tasks.mapNotNull { task->
        val start=DateTimeUtils.parseIsoInstantOrNull(task.scheduledStart)?:return@mapNotNull null
        val end=DateTimeUtils.parseIsoInstantOrNull(task.scheduledEnd)?:return@mapNotNull null
        if(task.status!="todo" || end<=now || end<=start)null else start to task
    }.minByOrNull { it.first }?.second

internal fun dashboardRows(order:List<String>,featured:Boolean):List<List<String>> {
    val visible=order.distinct().filter { it in widgetNames }
    return (if(featured)visible.take(2) else visible.drop(2)).chunked(2)
}

@Composable
internal fun QuickDashboardActions(go:(String)->Unit,pick:(String)->Unit,canRecord:Boolean,hasAccounts:Boolean,canEdit:Boolean){
    val labels=if(hasAccounts)listOf("Витрата","Дохід","Задача","Думка") else listOf("Рахунок","Фінанси","Задача","Думка")
    val icons=listOf(if(hasAccounts) Icons.Outlined.Remove else Icons.Outlined.Add,
        if(hasAccounts) Icons.Outlined.Add else Icons.Outlined.AccountBalanceWallet,
        Icons.Outlined.CheckCircle,Icons.Outlined.Edit)
    Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(5.dp)){
        labels.forEachIndexed { i,label->
            Surface(onClick={when(i){
                0->pick(if(hasAccounts)"expense" else "account")
                1->if(hasAccounts)pick("income") else go("finance")
                2->go("task/new")
                else->go("thought")
            }},enabled=when(i){0->if(hasAccounts)canRecord else canEdit;1->!hasAccounts||canRecord;else->true},
                modifier=Modifier.weight(1f),shape=MaterialTheme.shapes.medium,
                color=if(i==0)MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surface){
                Column(Modifier.padding(vertical=9.dp),horizontalAlignment=Alignment.CenterHorizontally){
                    Icon(icons[i],null,Modifier.size(19.dp))
                    Text(label,fontWeight=FontWeight.SemiBold,fontSize=12.sp,lineHeight=18.sp)
                }
            }
        }
    }
}

@Composable
internal fun DayTiles(state:LifeUiState,vm:LifeViewModel,go:(String)->Unit,featured:Boolean){
    val w=state.wallet?.takeIf { state.walletError==null && it.date==state.plan?.date }
    val day=state.plan
    if(day==null || state.planError){
        if(state.planError)TextButton({vm.refreshPlan()}){Text("Плани не завантажились · Повторити")}
        else LinearProgressIndicator(Modifier.fillMaxWidth())
        return
    }
    val b=day.body
    if(state.today!=null && day.date!=state.today.date)return
    val keys=dashboardRows(b.phoneWidgets?:b.widgets,featured)
    if(keys.isEmpty())return
    Column(verticalArrangement=Arrangement.spacedBy(10.dp)){
        keys.forEach { pair->
            Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min),horizontalArrangement=Arrangement.spacedBy(10.dp)){
                pair.forEach { key->
                    val blueTile=key=="money"
                    val action:()->Unit=when(key){
                        "money" -> {{go("finance")}}
                        "debts" -> {{go("debts")}}
                        "goals" -> {{go("plans")}}
                        "habits" -> {{go("habits")}}
                        "discipline" -> {{go("tasks")}}
                        else -> {{go("area/shop")}}
                    }
                    Surface(onClick=action,modifier=Modifier.weight(1f).fillMaxHeight(),shape=shape,
                        color=if(blueTile)ink else if(key=="shop")Color(0xfffce9cc) else MaterialTheme.colorScheme.surface,
                        contentColor=if(blueTile)Color.White else if(key=="shop")ink else MaterialTheme.colorScheme.onSurface){
                        Column(Modifier.padding(13.dp),verticalArrangement=Arrangement.spacedBy(7.dp)){
                            val budget=day.guide?.payment?.takeUnless { state.offline }
                            Text(when(key){
                                "money"->if(budget!=null)if(budget.free<0)"Дефіцит" else "Вільні гроші" else if(day.available!=null)"Ліміт на день" else "На рахунках"
                                "shop"->"МобіМаркет"
                                "discipline"->"Тижневий мінімум"
                                else->widgetNames[key].orEmpty()
                            },fontSize=14.sp,fontWeight=FontWeight.Bold)
                            when(key){
                                "money"->{
                                    val value=budget?.free?:day.available?:w?.balance
                                    Text(value?.let(::amount)?:"—",fontWeight=FontWeight.ExtraBold,fontSize=21.sp,lineHeight=25.sp)
                                    Text(budget?.day?.let { "Платіж · "+it.split("-").reversed().joinToString(".") }
                                        ?:if(budget!=null)"З урахуванням резервів" else if(day.available!=null)"З "+amount(b.limit) else "Бюджет не розраховано",fontSize=12.sp)
                                    if(w!=null){
                                        Spark(w.week,Color(0xff65ffed))
                                        Text("Витрати · 7 днів",fontSize=12.sp)
                                    }
                                }
                                "shop"->{
                                    Text(day.shop?.let {amount(it.total)}?:"—",fontWeight=FontWeight.ExtraBold,fontSize=21.sp,lineHeight=25.sp)
                                    Text(if(day.shop!=null)"Продажі · 7 днів" else "CRM недоступна",fontSize=12.sp)
                                    day.shop?.let {
                                        Spark(it.week,Color(0xffb95412))
                                        Text(it.todayCount?.let { n->"Чеків сьогодні · $n" }?:"Чеків за тиждень · "+it.count,fontSize=12.sp)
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
                                    if(b.habits.isNotEmpty())Text("Сьогодні · "+b.habits.count { day.date in it.days }+"/"+b.habits.size)
                                    b.habits.take(2).forEach { h->
                                        Row(verticalAlignment=Alignment.CenterVertically){
                                            Checkbox(day.date in h.days,{vm.savePlan(day.revision,b.mark(h.id,day.date))},enabled=!state.saving&&!state.offline&&!state.loading)
                                            Text(h.title,fontSize=13.sp,maxLines=2,overflow=TextOverflow.Ellipsis)
                                        }
                                    }
                                }
                                "discipline"->{
                                    val total=b.rhythm.completed(day.date)
                                    Text("$total / "+b.rhythm.blocks,fontSize=22.sp,fontWeight=FontWeight.Bold)
                                    LinearProgressIndicator({(total.toFloat()/b.rhythm.blocks).coerceIn(0f,1f)},Modifier.fillMaxWidth())
                                    Text("Блоки по "+b.rhythm.minutes+" хв",fontSize=12.sp)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun Spark(values:List<Long>,color:Color){
    if(values.size<2)return
    Canvas(Modifier.fillMaxWidth().height(32.dp).padding(3.dp)){
        val peak=values.max().coerceAtLeast(1L)
        val points=values.mapIndexed { i,v->Offset(size.width*i/(values.size-1),size.height*(1f-v.toFloat()/peak)) }
        points.zipWithNext().forEach { (a,b)->drawLine(color,a,b,2.dp.toPx()) }
        points.forEach { drawCircle(color,2.7.dp.toPx(),it) }
    }
}
