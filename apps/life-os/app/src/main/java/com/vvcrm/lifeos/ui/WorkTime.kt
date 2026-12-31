package com.vvcrm.lifeos.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.data.*
import com.vvcrm.lifeos.util.Money

internal fun workLabel(n:Long)=if(n==0L)"менше хвилини" else listOfNotNull(
    if(n>=60)(n/60).toString()+" год" else null,if(n%60!=0L)(n%60).toString()+" хв" else null
).joinToString(" ")

@Composable
internal fun WorkTime(day:DayPlan,enabled:Boolean,save:(Board)->Unit){
    val w=day.work
    if(w==null){Text("Немає даних для порівняння. Онови план.");return}
    val b=day.body
    val previous=b.workTime.find { it.month==w.month }
    var open by remember(previous){mutableStateOf(false)}
    var hours by remember(previous){mutableStateOf((w.minutes/60).toString())}
    var minutes by remember(previous){mutableStateOf((w.minutes%60).toString())}
    var included by remember(previous){mutableStateOf(previous?.included.orEmpty())}
    Column(verticalArrangement=Arrangement.spacedBy(6.dp)){
        Text("Ціна в годинах роботи",style=MaterialTheme.typography.titleMedium)
        Text("З початку місяця до "+w.through+" · "+Money.formatMinor(w.income)+" · "+
            if(w.minutes>0)workLabel(w.minutes.toLong()) else "Час не вказано")
        Text("Беремо отримані виплати CRM та вибрані доходи один раз. У картці покупки порівнюємо оплату або попередню оцінку з вартістю твого часу.")
        if(w.minutes==0 || w.income==0L)Text("Для порівняння потрібні дохід і час за один період.")
        TextButton({open=!open}){Text("Робочий час і джерела")}
        if(open){
            Text("Уся фактична робота від 1 числа до "+day.date+", без перерв. Оновлюй підсумок вручну.")
            Row(horizontalArrangement=Arrangement.spacedBy(6.dp)){
                OutlinedTextField(hours,{hours=it.filter(Char::isDigit).take(3)},Modifier.weight(1f),singleLine=true,
                    label={Text("Годин")},keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Number))
                OutlinedTextField(minutes,{minutes=it.filter(Char::isDigit).take(2)},Modifier.weight(1f),singleLine=true,
                    label={Text("Хвилин")},keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Number))
            }
            w.choices.forEach { c->
                Row(verticalAlignment=Alignment.CenterVertically){
                    Checkbox(c.id in included,{included=if(it)included+c.id else included-c.id})
                    Text(c.name)
                }
            }
            Text("Додай лише заробіток. Не включай позики та повернення коштів.")
            val h=hours.toIntOrNull()?:-1
            val m=minutes.toIntOrNull()?:-1
            Button({
                val row=WorkPeriod(w.month,day.date,h*60+m,included)
                save(b.copy(workTime=(listOf(row)+b.workTime.filterNot { it.month==w.month }).take(120)))
            },enabled=enabled && h in 0 until (day.date.takeLast(2).toInt()*24) && m in 0..59){
                Text("Оновити за поточний місяць")
            }
        }
    }
}
