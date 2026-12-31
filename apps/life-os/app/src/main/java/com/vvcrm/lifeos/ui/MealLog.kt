package com.vvcrm.lifeos.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.LifeViewModel
import com.vvcrm.lifeos.data.*

@Composable
internal fun MealLog(day:DayPlan,vm:LifeViewModel,enabled:Boolean,recipe:JournalEntry?=null){
    val all=day.body.meals
    var date by remember(day.date){mutableStateOf(day.date)}
    var open by remember{mutableStateOf(false)}
    val list=all.filter{it.day==date}
    val last=recipe?.let { r->all.find { it.recipe==r.id } }
    var title by remember(recipe){mutableStateOf(recipe?.title.orEmpty())}
    var portions by remember{mutableStateOf("1")}
    var kcal by remember(last){mutableStateOf(last?.kcal?.toString().orEmpty())}
    var protein by remember(last){mutableStateOf(last?.protein?.toString().orEmpty())}
    var remove by remember(date){mutableStateOf("")}
    fun total(read:(Meal)->Int?):String{
        val known=list.mapNotNull { item->read(item)?.let { it.toLong()*item.tenths } }
        if(known.isEmpty())return "—"
        return (known.sum()/10.0).toString()+(if(known.size!=list.size)" (частково)" else "")
    }
    TextButton({open=!open}){
        Text(if(recipe!=null)"Записати з’їдену порцію" else "Харчування · "+list.size)
    }
    if(!open)return
    val decimal=KeyboardOptions(keyboardType=KeyboardType.Decimal)
    Column(verticalArrangement=Arrangement.spacedBy(6.dp)){
        JournalDate("День",date,day.date){date=it}
        Text("Енергія · "+total{it.kcal}+" ккал · Білок · "+total{it.protein}+" г")
        if(recipe==null)OutlinedTextField(title,{title=it.take(140)},Modifier.fillMaxWidth(),label={Text("Страва")})
        OutlinedTextField(portions,{portions=it.take(5)},Modifier.fillMaxWidth(),keyboardOptions=decimal,label={Text("З’їдено порцій")})
        OutlinedTextField(kcal,{kcal=it.filter(Char::isDigit).take(5)},Modifier.fillMaxWidth(),keyboardOptions=decimal,label={Text("ккал на порцію")})
        OutlinedTextField(protein,{protein=it.filter(Char::isDigit).take(4)},Modifier.fillMaxWidth(),keyboardOptions=decimal,label={Text("Білок, г на порцію")})
        val tenths=runCatching { portions.replace(',','.').toBigDecimal().movePointRight(1).intValueExact() }.getOrNull()?:0
        val valid=title.isNotBlank()&&tenths in 1..1000&&(kcal.toIntOrNull()?:0)<=50000&&(protein.toIntOrNull()?:0)<=5000
        Button({
            val meal=Meal(date,recipe?.id.orEmpty(),title.trim(),tenths,kcal.toIntOrNull(),protein.toIntOrNull())
            vm.savePlan(day.revision,day.body.copy(meals=listOf(meal)+all)){
                portions="1"
                if(recipe==null){title="";kcal="";protein=""}
            }
        },enabled=enabled&&valid&&all.size<1000){Text("Додати прийом їжі")}
        list.forEach { meal->
            Text(meal.title+" · "+meal.tenths/10.0+" порц.")
            TextButton({
                if(remove==meal.id)vm.savePlan(day.revision,day.body.copy(meals=all-meal)){remove=""}
                else remove=meal.id
            },enabled=enabled){Text(if(remove==meal.id)"Підтверджую видалення" else "Прибрати")}
        }
    }
}
