package com.vvcrm.lifeos.ui

import android.content.Intent
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.*
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.vvcrm.lifeos.HealthNoticeActivity
import com.vvcrm.lifeos.LifeViewModel
import com.vvcrm.lifeos.data.*
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.ZoneId
import kotlin.math.roundToInt

private val permissions=mapOf(
    HealthPermission.getReadPermission(StepsRecord::class) to "Кроки",
    HealthPermission.getReadPermission(SleepSessionRecord::class) to "Сон",
    HealthPermission.getReadPermission(WeightRecord::class) to "Вага",
    HealthPermission.getReadPermission(ExerciseSessionRecord::class) to "Тренування",
)
private suspend fun readDay(client:HealthConnectClient,day:String,zone:String,granted:Set<String>):Measurement{
    val date=LocalDate.parse(day)
    val start=date.atStartOfDay(ZoneId.of(zone))
    val range=TimeRangeFilter.between(start.toInstant(),start.plusDays(1).toInstant())
    val steps=if(HealthPermission.getReadPermission(StepsRecord::class) in granted){
        val metric=StepsRecord.COUNT_TOTAL
        client.aggregate(AggregateRequest(setOf(metric),range))[metric]?.toInt()
    } else null
    val sleep=if(HealthPermission.getReadPermission(SleepSessionRecord::class) in granted){
        val metric=SleepSessionRecord.SLEEP_DURATION_TOTAL
        client.aggregate(AggregateRequest(setOf(metric),range))[metric]?.toMinutes()?.toInt()
    } else null
    val training=if(HealthPermission.getReadPermission(ExerciseSessionRecord::class) in granted){
        val metric=ExerciseSessionRecord.EXERCISE_DURATION_TOTAL
        client.aggregate(AggregateRequest(setOf(metric),range))[metric]?.toMinutes()?.toInt()
    } else null
    val grams=if(HealthPermission.getReadPermission(WeightRecord::class) in granted)
        client.readRecords(ReadRecordsRequest(WeightRecord::class,range,ascendingOrder=false,pageSize=1))
            .records.firstOrNull()?.weight?.inGrams?.roundToInt()
        else null
    return Measurement(day,grams=grams,steps=steps,sleep=sleep,training=training)
}

@Composable
private fun NumberField(label:String,value:String,edit:(String)->Unit){
    OutlinedTextField(value,edit,Modifier.fillMaxWidth(),singleLine=true,label={Text(label)},
        keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Decimal))
}

@Composable
internal fun MeasurementsCard(day:DayPlan,zone:String,enabled:Boolean,vm:LifeViewModel){
    val context=LocalContext.current
    val scope=rememberCoroutineScope()
    val all=day.body.measurements
    var date by remember(day.date){mutableStateOf(day.date)}
    val row=all.find { it.day==date }
    var open by remember { mutableStateOf(false) }
    var history by remember { mutableStateOf(false) }
    val weights=all.filter { it.grams!=null }.sortedByDescending { it.day }
    TextButton({open=!open}){Text(if(open)"Згорнути показники" else "Самопочуття, вага й Health Connect")}
    if(!open)return
    if(weights.isNotEmpty()){
        val latest=weights.first().grams!!
        val change=weights.getOrNull(1)?.grams?.let { (latest-it)/1000.0 }
        Text("Вага · ${latest/1000.0} кг"+if(change==null)"" else " · зміна $change кг")
    }
    var grams by remember(row,date){mutableStateOf(row?.grams?.let { (it/1000.0).toString() }.orEmpty())}
    var steps by remember(row,date){mutableStateOf(row?.steps?.toString().orEmpty())}
    var sleep by remember(row,date){mutableStateOf((row?.sleep?:day.sleepWeek.find{it.day==date}?.minutes)?.toString().orEmpty())}
    var training by remember(row,date){mutableStateOf(row?.training?.toString().orEmpty())}
    var energy by remember(row,date){mutableStateOf(row?.energy?.toString().orEmpty())}
    var note by remember(row,date){mutableStateOf(row?.note.orEmpty())}
    var ask by remember(date){mutableStateOf(false)}
    var selected by remember{mutableStateOf(emptySet<String>())}
    var message by remember(date){mutableStateOf("")}
    var loading by remember{mutableStateOf(false)}
    var requestedDate by remember{mutableStateOf("")}
    val currentDate by rememberUpdatedState(date)
    fun fetch(granted:Set<String>){
        if(granted.isEmpty()){message="Дозволу немає. Можна заповнити вручну.";return}
        val requested=requestedDate
        loading=true
        scope.launch {
            try {
                val imported=readDay(HealthConnectClient.getOrCreate(context),requested,zone,granted)
                if(requested!=currentDate)return@launch
                imported.grams?.let { grams=(it/1000.0).toString() }
                imported.steps?.let { steps=it.toString() }
                imported.sleep?.let { sleep=it.toString() }
                imported.training?.let { training=it.toString() }
                message=if(imported==Measurement(requested))"Даних за цей день немає."
                    else "Показники в чернетці. Переглянь їх перед збереженням."
            }catch(e:Exception){message="Не вдалося прочитати дані. Введи показники вручну."}
            finally{loading=false}
        }
    }
    val launcher=rememberLauncherForActivityResult(PermissionController.createRequestPermissionResultContract()){
        if(requestedDate==date)scope.launch {
            runCatching { HealthConnectClient.getOrCreate(context).permissionController.getGrantedPermissions() }
                .onSuccess { fetch(it.intersect(selected)) }.onFailure { message="Доступ не отримано." }
        }
    }
    Column(verticalArrangement=Arrangement.spacedBy(8.dp)){
        JournalDate("Дата",date,day.date){if(!loading)date=it}
        val status=HealthConnectClient.getSdkStatus(context)
        if(status==HealthConnectClient.SDK_AVAILABLE){
            Text("Health Connect заповнить форму за вибраний день. Лише після збереження показники будуть доступні на вебі.")
            TextButton({context.startActivity(Intent(context,HealthNoticeActivity::class.java))}){Text("Як використовуються дані")}
            permissions.forEach { (permission,name)->
                Row(verticalAlignment=androidx.compose.ui.Alignment.CenterVertically){
                    Checkbox(permission in selected,{selected=if(it)selected+permission else selected-permission},enabled=!loading)
                    Text(name)
                }
            }
            OutlinedButton({
                requestedDate=date
                scope.launch {
                    runCatching {
                        val current=HealthConnectClient.getOrCreate(context).permissionController.getGrantedPermissions()
                        val needed=selected-current
                        if(needed.isNotEmpty())launcher.launch(needed) else fetch(selected)
                    }.onFailure { message="Доступ до Health Connect недоступний." }
                }
            },enabled=enabled&&!loading&&selected.isNotEmpty()){Text("Заповнити з Health Connect")}
        }else if(status==HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED){
            TextButton({runCatching{context.startActivity(Intent(Intent.ACTION_VIEW,Uri.parse("https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata")))}}){Text("Оновити Health Connect")}
        }else Text("Health Connect недоступний. Можна додати показники вручну.")
        if(message.isNotEmpty())Text(message)
        NumberField("Вага, кг",grams){grams=it.take(8)}
        NumberField("Кроки",steps){steps=it.take(6)}
        NumberField("Сон, хв",sleep){sleep=it.take(4)}
        NumberField("Тренування, хв",training){training=it.take(4)}
        JournalChoice("Енергія",mapOf("" to "Без оцінки")+(1..5).associate { it.toString() to "$it із 5" },energy){energy=it}
        OutlinedTextField(note,{note=it.take(240)},Modifier.fillMaxWidth(),label={Text("Що вплинуло на стан")})
        val weight=grams.replace(',','.').toBigDecimalOrNull()?.movePointRight(3)?.let { runCatching { it.intValueExact() }.getOrNull() }
        val value=Measurement(date,weight,steps.toIntOrNull(),energy.toIntOrNull(),training.toIntOrNull(),sleep.toIntOrNull(),note.trim())
        val valid=(grams.isBlank()||(weight?:0) in 1..1000000)&&(steps.isBlank()||(value.steps?:-1) in 0..500000)&&
            (training.isBlank()||(value.training?:-1) in 0..1440)&&(sleep.isBlank()||(value.sleep?:0) in 1..1440)
        Button({vm.savePlan(day.revision,day.body.withMeasurement(value)){message="Збережено"}},
            enabled=enabled&&!loading&&valid&&value!=Measurement(date)&&(row!=null||all.size<730)){Text("Зберегти день")}
        if(row!=null)TextButton({
            if(ask)vm.savePlan(day.revision,day.body.copy(measurements=all-row)){ask=false} else ask=true
        },enabled=enabled){Text(if(ask)"Видалити показники й залишити історію сну?" else "Видалити показники")}
        TextButton({history=!history}){Text("Історія · "+all.size)}
        if(history)all.forEach { entry->
            TextButton({date=entry.day;history=false},enabled=!loading){Text(listOfNotNull(entry.day,
                entry.grams?.let{"${it/1000.0} кг"},entry.steps?.let{"$it кроків"},entry.training?.let{"$it хв тренувань"},
                entry.sleep?.let{"$it хв сну"},entry.energy?.let{"Енергія $it/5"},entry.note).joinToString(" · "))}
        }
    }
}
