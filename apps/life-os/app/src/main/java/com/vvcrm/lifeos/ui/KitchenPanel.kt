package com.vvcrm.lifeos.ui

import android.os.SystemClock
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.data.*
import com.vvcrm.lifeos.util.Money
import kotlinx.coroutines.delay
import java.util.UUID

@Composable
internal fun CookingTimer(recipe:JournalEntry) {
    val c=recipe.cook
    Text(listOfNotNull(c?.equipment?.takeIf { it.isNotBlank() },c?.minutes?.takeIf { it>0 }?.let { "$it хв" },
        recipe.estimate?.let { "≈ "+Money.formatMinor(it) }?:"Ціну не вказано",c?.priced?.takeIf { it.isNotEmpty() }).joinToString(" · "))
    var minutes by remember { mutableStateOf("5") }
    var end by remember { mutableLongStateOf(0L) }
    var left by remember { mutableLongStateOf(0L) }
    LaunchedEffect(end) {
        while(end>0){
            left=((end-SystemClock.elapsedRealtime()+999)/1000).coerceAtLeast(0)
            if(left==0L)break
            delay(500)
        }
    }
    if(end>0){
        Text(if(left==0L)"Час вийшов" else (left/60).toString()+":"+(left%60).toString().padStart(2,'0'),
            style=MaterialTheme.typography.headlineSmall)
        TextButton({end=0}){Text("Скинути")}
    }else{
        NumberField(minutes,"Крок, хв"){minutes=it.filter(Char::isDigit).take(4)}
        OutlinedButton({left=minutes.toLong()*60;end=SystemClock.elapsedRealtime()+left*1000},
            enabled=(minutes.toIntOrNull()?:0) in 1..1440){Text("Запустити таймер")}
    }
    Text("Таймер працює, поки відкритий рецепт.",style=MaterialTheme.typography.bodySmall)
}

@Composable
private fun NumberField(value:String,label:String,change:(String)->Unit) {
    OutlinedTextField(value,change,Modifier.fillMaxWidth(),label={Text(label)},singleLine=true,
        keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Decimal))
}

@Composable
internal fun KitchenPanel(plan:DayPlan,home:Boolean,enabled:Boolean,edit:(JournalEntry)->Unit,
                          show:(String)->Unit,save:(Board)->Unit){
    val b=plan.body
    val k=b.kitchen
    val preview=plan.kitchenPreview
    val recipes=b.journal.filter { it.kind=="recipe" && !it.archived }
    var stock by remember {mutableStateOf(false)}
    var samples by remember {mutableStateOf(false)}
    var filters by remember {mutableStateOf(false)}
    var confirm by remember(plan.revision){mutableStateOf(false)}
    Column(Modifier.fillMaxWidth().padding(vertical=12.dp),verticalArrangement=Arrangement.spacedBy(6.dp)){
        if(!home){
            Text("Меню й закупівля",style=MaterialTheme.typography.titleLarge)
            if(preview!=null){
                TextButton({samples=!samples}){Text("Стартові рецепти · "+preview.samples.size)}
                if(samples)preview.samples.forEach { r->
                    OutlinedButton({edit(r.copy(id=UUID.randomUUID().toString()))},enabled=enabled){
                        Text("+ "+r.title+" · "+r.cook?.minutes+" хв")
                    }
                }
                if(recipes.isNotEmpty()){
                    TextButton({filters=!filters}){Text("Вибрати страву")}
                    if(filters) RecipeSearch(recipes,preview,show)
                }
            }
            val choices=recipes.filter { !it.ingredients.isNullOrEmpty() }.associate { it.id to it.title }
            if(choices.isNotEmpty()){
                var recipe by remember(choices.keys.toList()){mutableStateOf(choices.keys.first())}
                var portions by remember {mutableStateOf("2")}
                var date by remember {mutableStateOf(plan.date)}
                JournalChoice("Рецепт",choices,recipe){recipe=it}
                JournalDate("На коли",date,plan.date){date=it}
                NumberField(portions,"Порцій від 1 до 100"){portions=it.filter(Char::isDigit).take(3)}
                Button({
                    val line=MenuLine(recipe,date,portions.toInt())
                    save(b.copy(kitchen=k.copy(menu=k.menu+line)))
                },enabled=enabled && k.menu.size<180 && (portions.toIntOrNull()?:0) in 1..100){Text("До меню")}
            }
            k.menu.sortedBy { it.day }.forEach { m->
                val title=b.journal.find { it.id==m.recipe }?.title?:"Рецепт видалено"
                Text(m.day.split("-").reversed().joinToString(".")+" · "+title+" · "+m.portions+" порц."+
                    if(m.packed)" · враховано" else "")
                TextButton({save(b.copy(kitchen=k.copy(menu=k.menu-m)))},enabled=enabled){Text("Прибрати з меню")}
            }
        }
        TextButton({stock=!stock}){Text("Підтверджені запаси · "+k.stock.size)}
        if(stock) {
            k.stock.forEach { p->
                Row {
                    Text(Ingredient(p.name,p.qty,p.unit).display(),Modifier.weight(1f))
                    TextButton({save(b.copy(kitchen=k.copy(stock=k.stock-p)))},enabled=enabled){Text("Прибрати")}
                }
            }
            var name by remember(k.stock){mutableStateOf("")}
            var amount by remember(k.stock){mutableStateOf("")}
            var unit by remember {mutableStateOf("г")}
            OutlinedTextField(name,{name=it.take(80)},Modifier.fillMaxWidth(),singleLine=true,label={Text("Продукт або річ")})
            NumberField(amount,"Кількість"){amount=it.take(12)}
            OutlinedTextField(unit,{unit=it.take(12)},Modifier.fillMaxWidth(),singleLine=true,label={Text("Одиниця")})
            val qty=amount.replace(',','.').toDoubleOrNull()?:0.0
            OutlinedButton({
                save(b.copy(kitchen=k.copy(stock=k.stock+StockLine(name.trim(),qty,unit.trim()))))
            },enabled=enabled && k.stock.size<160 && name.isNotBlank() && qty>0 && qty<=1e6){Text("+ Запас")}
        }
        if(!home && k.menu.any { !it.packed }){
            when {
                preview==null -> Text("Для розрахунку потрібне оновлення сервера.")
                preview.missing>0 -> Text("Є недоступний рецепт або страва без інгредієнтів. Віднови рецепт або прибери страву з меню.")
                else -> {
                    Text("Докупити для меню · "+preview.buy.size,style=MaterialTheme.typography.titleMedium)
                    preview.buy.forEach { Text(it.display()) }
                    if(preview.used.isNotEmpty())Text("Із запасів · "+preview.used.joinToString { it.display() })
                    if(confirm){
                        Text("Списати вказані запаси й додати решту до покупок? Наявні покупки не зміняться. Зняття страви з меню не скасує списання.")
                        Button({plan.packMenu()?.let(save)},enabled=enabled){Text("Підтвердити")}
                        TextButton({confirm=false}){Text("Скасувати")}
                    }else OutlinedButton({confirm=true},enabled=enabled){Text("Підготувати покупки")}
                }
            }
        }
    }
}

@Composable
private fun RecipeSearch(recipes:List<JournalEntry>,preview:KitchenPreview,show:(String)->Unit){
    var tool by remember {mutableStateOf("")}
    var budget by remember {mutableStateOf("")}
    var minutes by remember {mutableStateOf("")}
    var ready by remember {mutableStateOf(false)}
    OutlinedTextField(tool,{tool=it},Modifier.fillMaxWidth(),singleLine=true,label={Text("Обладнання")})
    NumberField(budget,"До ₴ за базові порції"){budget=it.take(15)}
    NumberField(minutes,"До хвилин"){minutes=it.filter(Char::isDigit).take(4)}
    FilterChip(ready,{ready=!ready},{Text("Є всі продукти")})
    val matches=recipes.filter { r->
        (!ready || r.id in preview.ready) && (tool.isBlank() || r.cook?.equipment?.contains(tool.trim(),true)==true) &&
        (budget.isBlank() || r.estimate!=null && r.estimate<=(Money.parseToMinor(budget)?:-1L)) &&
        (minutes.isBlank() || (r.cook?.minutes?:0) in 1..(minutes.toIntOrNull()?:0))
    }
    if(matches.isEmpty())Text("Збігів немає")
    matches.forEach { r->TextButton({show(r.id)}){Text(r.title+" · "+(r.estimate?.let { Money.formatMinor(it) }?:"Ціна невідома"))} }
}
