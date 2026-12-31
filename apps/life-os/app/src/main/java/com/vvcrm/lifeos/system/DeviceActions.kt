package com.vvcrm.lifeos.system

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.ui.JournalChoice
import java.time.LocalTime

internal object DeviceActions {
    private fun prefs(c:Context)=c.getSharedPreferences("life_os_device_actions",Context.MODE_PRIVATE)
    private val defaults=listOf(LifeDestination.Today,LifeDestination.Expense,LifeDestination.Task)
    fun buttons(c:Context)=defaults.mapIndexed { index,fallback->
        val key=prefs(c).getString("button$index",fallback.name)
        val destination=LifeDestination.entries.find{it.name==key}?:fallback
        WidgetAction(destination.title,destination)
    }
    fun update(c:Context,index:Int,dest:LifeDestination){
        val old=buttons(c)
        val other=old.indexOfFirst { it.destination==dest }
        prefs(c).edit().apply {
            if(other>=0)putString("button$other",old[index].destination.name)
            putString("button$index",dest.name)
        }.apply()
        val manager=AppWidgetManager.getInstance(c)
        UniversalWidget().onUpdate(c,manager,manager.getAppWidgetIds(ComponentName(c,UniversalWidget::class.java)))
    }
    fun enabled(c:Context)=prefs(c).getBoolean("quiet",false)
    fun hours(c:Context)=prefs(c).getInt("start",22) to prefs(c).getInt("end",8)
    fun set(c:Context,enabled:Boolean,from:Int,to:Int){
        prefs(c).edit().putBoolean("quiet",enabled).putInt("start",from).putInt("end",to).apply()
    }
    fun silent(c:Context):Boolean{
        if(!enabled(c))return false
        val (start,end)=hours(c)
        val now=LocalTime.now().hour
        return if(start<end)now in start until end else now>=start||now<end
    }
}

@Composable
internal fun DeviceActionsCard(){
    val context=LocalContext.current
    var actions by remember { mutableStateOf(DeviceActions.buttons(context)) }
    var quiet by remember { mutableStateOf(DeviceActions.enabled(context)) }
    var hours by remember { mutableStateOf(DeviceActions.hours(context)) }
    var expand by remember { mutableStateOf(false) }
    Card(Modifier.fillMaxWidth()){
        Column(Modifier.padding(16.dp),verticalArrangement=Arrangement.spacedBy(6.dp)){
            Text("Віджет і нагадування",style=MaterialTheme.typography.titleMedium)
            TextButton({expand=!expand}){Text("Універсальний віджет · "+actions.joinToString(" / "){it.label})}
            if(expand){
                Text("На вузькому віджеті видно лише першу дію. Вибір зайнятої кнопки міняє дії місцями.")
                actions.forEachIndexed { i,action->
                    JournalChoice("Кнопка "+(i+1),LifeDestination.entries.associate{it.name to it.title},action.destination.name){
                        DeviceActions.update(context,i,LifeDestination.valueOf(it))
                        actions=DeviceActions.buttons(context)
                    }
                }
            }
            Row(verticalAlignment=Alignment.CenterVertically){
                Text("Тихі години",Modifier.weight(1f))
                Switch(quiet,{quiet=it;DeviceActions.set(context,it,hours.first,hours.second)})
            }
            if(quiet){
                val options=(0..23).associate { it.toString() to it.toString().padStart(2,'0')+":00" }
                JournalChoice("Від",options,hours.first.toString()){
                    hours=it.toInt() to hours.second;DeviceActions.set(context,true,hours.first,hours.second)
                }
                JournalChoice("До",options,hours.second.toString()){
                    hours=hours.first to it.toInt();DeviceActions.set(context,true,hours.first,hours.second)
                }
                Text(if(hours.first==hours.second)"Без звуку цілу добу." else "За часом пристрою. Нагадування залишаються в панелі без звуку.")
            }
        }
    }
}
