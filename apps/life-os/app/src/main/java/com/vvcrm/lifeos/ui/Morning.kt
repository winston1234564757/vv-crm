package com.vvcrm.lifeos.ui

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vvcrm.lifeos.LifeUiState
import com.vvcrm.lifeos.LifeViewModel
import com.vvcrm.lifeos.data.*
import com.vvcrm.lifeos.util.Money
import java.time.LocalDate

import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.vvcrm.lifeos.R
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
private fun Town(modifier:Modifier,moving:Boolean=false,cloudy:Boolean=false){
    val scale=remember { Animatable(if(moving)1.09f else 1f) }
    LaunchedEffect(moving){if(moving)scale.animateTo(1f,tween(2700))}
    Box(modifier.background(Color(0xffabebff))){
        Image(painterResource(R.drawable.life_town),null,Modifier.matchParentSize().graphicsLayer {scaleX=scale.value;scaleY=scale.value},
            contentScale=ContentScale.Crop,alignment=Alignment.CenterEnd)
        Box(Modifier.matchParentSize().background(Brush.verticalGradient(listOf(
            if(cloudy)Color(0xB7B3CEE8) else Color(0x669CE9FF),Color(0x44FAFFFF),Color.Transparent))))
    }
}

@Composable
internal fun Morning(state:LifeUiState,vm:LifeViewModel,now:Instant,zone:ZoneId,archived:Set<String>,go:(String)->Unit,onNew:()->Unit,focus:@Composable ()->Unit){
    val day=state.plan
    val date=now.atZone(zone).toLocalDate().toString()
    val label=now.atZone(zone).format(DateTimeFormatter.ofPattern("EEEE, d MMMM",Locale.forLanguageTag("uk-UA"))).replaceFirstChar { it.titlecase() }
    val prefs=LocalContext.current.getSharedPreferences("morning",0)
    val key="brief-"+state.email.hashCode()
    var show by rememberSaveable(date){ mutableStateOf(false) }
    var config by remember { mutableStateOf(false) }
    LaunchedEffect(day?.date,date){
        if(day?.date==date && day.body.auto && prefs.getString(key,null)!=date && !state.offline){
            show=true
            prefs.edit().putString(key,date).apply()
        }
    }
    val name=day?.body?.name.orEmpty().takeIf { it.isNotBlank() }?.let { ", "+it }.orEmpty()
    val count=state.today?.tasksDue.orEmpty().size
    val first=remember(state.tasks,archived,now,zone){nextActions(state.tasks,archived,now,zone).ready.firstOrNull()?.task}
    val cloudy=day?.weather?.sky?.let {it!="Сонячно"}?:false
    Box(Modifier.fillMaxWidth()) {
        Town(Modifier.fillMaxWidth().height(251.dp),cloudy=cloudy)
        Column(Modifier.fillMaxWidth().padding(horizontal=12.dp)){
            Row(Modifier.fillMaxWidth().padding(top=5.dp),verticalAlignment=Alignment.CenterVertically){
                Icon(Icons.Outlined.WbSunny,null,tint=azure)
                Text(" Life OS",fontWeight=FontWeight.ExtraBold,fontSize=20.sp,color=ink,modifier=Modifier.weight(1f))
                TextButton({show=true},colors=ButtonDefaults.textButtonColors(containerColor=Color.White.copy(alpha=.75f),contentColor=ink)){
                    Icon(Icons.Outlined.PlayArrow,null); Text("Ранок")
                }
                IconButton({if(day!=null&&!state.offline)config=true else vm.refreshData()}){Icon(Icons.Outlined.Tune,"Налаштувати день",tint=ink)}
                IconButton({go("settings")}){Icon(Icons.Outlined.Settings,"Налаштування",tint=ink)}
            }
            Column(Modifier.heightIn(min=158.dp).padding(start=6.dp,top=10.dp,end=6.dp)){
                Text(label,color=ink,fontWeight=FontWeight.Medium,fontSize=14.sp)
                Text("Твій день"+name,fontSize=27.sp,lineHeight=32.sp,letterSpacing=(-1).sp,fontWeight=FontWeight.ExtraBold,color=ink,maxLines=2,overflow=TextOverflow.Ellipsis)
                Spacer(Modifier.height(10.dp))
                Surface(shape=shape,color=Color.White.copy(alpha=.86f)){
                    Text(listOfNotNull(day?.conditions()?.ifBlank { null },"На сьогодні  "+count).joinToString("   ·   "),Modifier.padding(horizontal=10.dp,vertical=6.dp),fontSize=12.sp,lineHeight=16.sp,color=ink,fontWeight=FontWeight.SemiBold)
                }
                Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.End){
                    FilledIconButton(onNew,enabled=!state.offline){Icon(Icons.Outlined.Add,"Нова задача")}
                }
            }
            focus()
        }
    }
    if(config&&day!=null)BoardEditor(day,vm,!state.saving){config=false}
    if(show) {
        val goals=day?.body?.items.orEmpty().filter { !it.archived&&!it.done }
        val wallet=state.wallet
        val scenes=listOf(
            Triple(label,"Доброго ранку"+name, listOfNotNull(day?.conditions()?.ifBlank { null },"Справ на сьогодні  "+count,
                state.today?.tasksOverdue?.size?.takeIf { it>0 }?.let { "Прострочено  "+it }).joinToString("\n")),
            Triple("Твої орієнтири",goals.firstOrNull()?.title?:"Фінанси й цілі",listOfNotNull(
                wallet?.takeIf { !state.offline&&it.principal>0 }?.let { "Залишок боргів  "+amount(it.owed) },
                day?.available?.let { "З ліміту на день  "+amount(it) },
                goals.take(3).joinToString("\n"){it.title+"  ·  "+(day?.progress?.get(it.id)?:0)+"%"}.ifEmpty { "Додай орієнтир у «Планах»" }
            ).joinToString("\n")),
            Triple("Перший крок",first?.title?:"Обери справу на сьогодні",first?.notes?.take(180)?.ifBlank { null }?:"Почни з однієї дії. Решту плану побачиш на головній.")
        )
        var step by rememberSaveable {mutableIntStateOf(0)}
        Dialog({show=false},DialogProperties(usePlatformDefaultWidth=false)){
            Box(Modifier.fillMaxSize().background(Color(0xffeef7ff))){
                Town(Modifier.fillMaxWidth().fillMaxHeight(.58f),true,cloudy)
                TextButton({show=false},Modifier.align(Alignment.TopEnd).padding(14.dp),colors=ButtonDefaults.textButtonColors(containerColor=Color.White,contentColor=ink)){Text("Пропустити")}
                Surface(Modifier.align(Alignment.BottomCenter).fillMaxWidth().padding(12.dp).heightIn(min=320.dp).fillMaxHeight(.52f),color=Color.White,shape=RoundedCornerShape(32.dp)){
                    Column(Modifier.padding(22.dp),verticalArrangement=Arrangement.spacedBy(14.dp)){
                        LinearProgressIndicator({(step+1)/3f},Modifier.fillMaxWidth(),color=azure)
                        AnimatedContent(step,modifier=Modifier.weight(1f),label="Ранок"){i->
                            Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(12.dp)){
                                Text(scenes[i].first,color=azure,fontWeight=FontWeight.Bold)
                                Text(scenes[i].second,color=ink,fontSize=30.sp,lineHeight=34.sp,fontWeight=FontWeight.ExtraBold)
                                Text(scenes[i].third,color=ink,lineHeight=25.sp)
                                if(day?.weather!=null&&i==0)Text("Погода від Open-Meteo",fontSize=12.sp,color=ink)
                            }
                        }
                        Row(verticalAlignment=Alignment.CenterVertically){
                            if(step>0) TextButton({step--}){Text("Назад",color=azure)}
                            Button({if(step<2)step++ else show=false},Modifier.weight(1f).height(52.dp),colors=ButtonDefaults.buttonColors(containerColor=azure,contentColor=Color.White)){Text(if(step==2)"Почати день" else "Далі")}
                        }
                    }
                }
            }
        }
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
        b.widgets.chunked(2).forEach { pair->
            Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min),horizontalArrangement=Arrangement.spacedBy(10.dp)){
                pair.forEach { key->
                    val blueTile=key=="money"
                    val action:()->Unit=when(key){
                        "money" -> {{go("finance")}}
                        "debts" -> {{go("debts")}}
                        "goals" -> {{go("plans")}}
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
                                    Text("Прострочено  "+state.today?.tasksOverdue.orEmpty().size,fontSize=13.sp)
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
