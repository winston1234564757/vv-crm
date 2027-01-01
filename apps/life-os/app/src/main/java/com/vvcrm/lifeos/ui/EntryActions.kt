package com.vvcrm.lifeos.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.data.*
import org.json.JSONObject

internal data class EntryForm(val action:String,val title:String,val note:String,val due:String,val fields:Map<String,String>)

private var cachedForms:Map<String,EntryForm>?=null

@Composable
internal fun entryForms():Map<String,EntryForm> {
    val context=LocalContext.current
    return remember {
        cachedForms ?: context.assets.open("entry-forms.json").bufferedReader().use { stream ->
            val data=JSONObject(stream.readText())
            data.keys().asSequence().associateWith { kind ->
                val form=data.getJSONObject(kind)
                val fields=form.getJSONObject("fields")
                EntryForm(form.getString("action"),form.getString("title"),form.getString("note"),
                    form.getString("due"),fields.keys().asSequence().associateWith { fields.getString(it) })
            }
        }.also { cachedForms=it }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun FactFields(e:JournalEntry, form:EntryForm, today:String, change:(JournalEntry)->Unit) {
    form.fields.forEach { (key,spec) ->
        val parts=spec.split('|')
        val label=parts.first()
        val value=e.facts?.get(key).orEmpty()
        fun set(text:String) {
            val updated=e.facts.orEmpty().toMutableMap()
            if(text.isEmpty())updated.remove(key) else updated[key]=text.take(180)
            change(e.copy(facts=updated))
        }
        when {
            parts.size>1 -> {
                Text(label,style=MaterialTheme.typography.labelLarge)
                FlowRow(horizontalArrangement=Arrangement.spacedBy(6.dp)) {
                    parts.drop(1).forEach { choice ->
                        FilterChip(choice==value,{set(if(value==choice)"" else choice)},{Text(choice)})
                    }
                }
            }
            key=="birthday" || key=="remind" -> Row {
                JournalDate(label,value,today){set(it)}
                if(value.isNotEmpty())TextButton({set("")}){Text("Прибрати")}
            }
            else -> OutlinedTextField(value,::set,Modifier.fillMaxWidth(),singleLine=true,label={Text(label)},
                keyboardOptions=KeyboardOptions(keyboardType=when(key){
                    "phone" -> KeyboardType.Phone
                    "email" -> KeyboardType.Email
                    "odometer","nextKm","year" -> KeyboardType.Number
                    "quantity","volume","size" -> KeyboardType.Decimal
                    else -> KeyboardType.Text
                }))
        }
    }
}

@Composable
internal fun EntryFacts(e:JournalEntry) {
    val uri=LocalUriHandler.current
    val form=entryForms()[e.kind] ?: return
    var failed by remember(e.id){ mutableStateOf(false) }
    e.facts.orEmpty().forEach { (key,value) ->
        val label=form.fields[key]?.substringBefore('|') ?: return@forEach
        if(value.isNotBlank()) {
            val target=when {
                key=="phone" && value.matches(Regex("[+0-9() -]{5,32}")) -> "tel:"+value.filter { it.isDigit() || it=='+' }
                key=="email" && value.matches(Regex("[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+")) -> "mailto:$value"
                key=="messenger" && value.startsWith("https://") -> value
                else -> null
            }
            if(target!=null) FilledTonalButton({runCatching { uri.openUri(target) }.onFailure { failed=true }}){Text("$label · $value")}
            else Text(label+" · "+if(key=="birthday"||key=="remind")value.split("-").reversed().joinToString(".") else value)
        }
    }
    if(failed)Text("Немає застосунку для відкриття контакту.")
}

@Composable
internal fun ActionTiles(kinds:List<String>,enabled:Boolean=true,create:(String)->Unit){
    val forms=entryForms()
    Column(verticalArrangement=Arrangement.spacedBy(6.dp)){
        kinds.chunked(2).forEach { pair ->
            Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(8.dp)){
                pair.forEach { k ->
                    FilledTonalButton({create(k)},Modifier.weight(1f).heightIn(min=48.dp),
                        enabled=enabled,shape=MaterialTheme.shapes.medium,contentPadding=PaddingValues(10.dp)){
                        Text(forms[k]?.action ?: journalKinds[k].orEmpty())
                    }
                }
            }
        }
    }
}

internal fun profileNotice(e:JournalEntry, date:String):String? {
    if(e.archived||e.kind!="person")return null
    val birthday=e.facts?.get("birthday")
    if(!birthday.isNullOrEmpty() && birthday.takeLast(5)==date.takeLast(5))return "День народження · "+e.title
    return if(e.facts?.get("remind")==date)"Зв’язатися · "+e.title else null
}

@Composable
internal fun DayCommitments(plan:DayPlan,area:String,enabled:Boolean,go:(String)->Unit,save:(Board)->Unit) {
    val rows=plan.areaOverview.filter { area.isEmpty() || it.area==area }
        .flatMap { scope -> scope.queue.filter { it.due==plan.date }.map { scope.area to it } }
    val notices=if(area.isEmpty() || area=="people")plan.body.journal.mapNotNull { e ->
        profileNotice(e,plan.date)?.let { e.id to it }
    } else emptyList()
    if(rows.isEmpty() && notices.isEmpty())return
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(12.dp),verticalArrangement=Arrangement.spacedBy(6.dp)){
            Text("Домовленості на сьогодні",style=MaterialTheme.typography.titleMedium)
            notices.forEach { (id,title)-> FilledTonalButton({go("area/people/"+id)}){Text(title)} }
            rows.forEach { (scope,step) ->
                Row(verticalAlignment=androidx.compose.ui.Alignment.CenterVertically){
                    if(!step.linked)Checkbox(false,{
                        val entry=plan.body.journal.find { it.id==step.id }
                        if(entry!=null)save(plan.body.withEntry(entry.copy(completed=plan.date)))
                    },enabled=enabled)
                    OutlinedButton({go(if(step.linked)"task/"+step.id else "area/"+scope+"/"+step.id)},Modifier.weight(1f)){
                        Text(step.title)
                    }
                }
            }
        }
    }
}
