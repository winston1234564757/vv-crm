package com.vvcrm.lifeos.ui

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import com.vvcrm.lifeos.LifeViewModel
import com.vvcrm.lifeos.data.*

private fun ProjectPassport.mergeLayout(row:PassportLayout):ProjectPassport? {
    fun merge(items:List<ProjectCheckpoint>,labels:List<String>)=
        items+labels.distinct().filterNot { name->items.any { it.title.trim()==name } }.map { ProjectCheckpoint(it) }
    val updated=copy(
        hidden=row.hidden,
        fields=fields+row.fields.distinct().filterNot { label->fields.any { it.label.trim()==label } }.map { ProjectField(it) },
        stages=merge(stages,row.stages),criteria=merge(criteria,row.criteria),
    )
    return updated.takeIf { it.fields.size<=12 && it.stages.size<=50 && it.criteria.size<=50 }
}

@Composable
internal fun PassportTemplates(day:DayPlan,data:ProjectPassport,enabled:Boolean,vm:LifeViewModel,change:(ProjectPassport)->Unit){
    var expanded by remember {mutableStateOf(false)}
    var title by remember {mutableStateOf("")}
    var removing by remember {mutableStateOf("")}
    var message by remember {mutableStateOf("")}
    val layouts=day.body.layouts
    TextButton({expanded=!expanded}){Text(if(expanded)"Згорнути шаблони" else "Шаблони паспорта")}
    if(!expanded)return
    Text("Шаблон задає видимі блоки й додає відсутні поля, етапи та критерії. Зберігає поточні значення й позначки.")
    (day.basicLayouts+layouts).forEach { row->
        OutlinedButton({
            val next=data.mergeLayout(row)
            if(next==null)message="Забагато полів або пунктів. Паспорт не змінено."
            else {
                change(next)
                message="Шаблон додано до чернетки. Переглянь і збережи паспорт."
            }
        },Modifier.fillMaxWidth(),enabled=enabled){Text("+ "+row.name)}
        if(row in layouts){
            if(removing==row.id)Row{
                TextButton({vm.savePlan(day.revision,day.body.copy(layouts=layouts-row)){removing=""}},enabled=enabled){Text("Видалити шаблон")}
                TextButton({removing=""}){Text("Скасувати")}
            }else TextButton({removing=row.id}){Text("Прибрати")}
        }
    }
    if(layouts.size<20){
        OutlinedTextField(title,{title=it.take(60)},Modifier.fillMaxWidth(),singleLine=true,label={Text("Назва шаблону")})
        TextButton({
            val template=PassportLayout(title.trim(),data.fields.map { it.label.trim() },data.stages.map { it.title.trim() },
                data.criteria.map { it.title.trim() },data.hidden)
            if((template.fields+template.criteria+template.stages).any { it.isBlank() })
                message="Заповни назви всіх полів і пунктів."
            else vm.savePlan(day.revision,day.body.copy(layouts=layouts+template)){
                title=""
                message="Шаблон збережено"
            }
        },enabled=enabled&&title.isNotBlank()){Text("Зберегти структуру без значень")}
    }
    if(message.isNotBlank())Text(message)
}
