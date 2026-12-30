package com.vvcrm.lifeos.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.LifeUiState
import com.vvcrm.lifeos.LifeViewModel
import com.vvcrm.lifeos.data.*
import com.vvcrm.lifeos.util.Money
import java.time.LocalDate

internal val journalRoutes=mapOf("areas" to "Сфери","inbox" to "Вхідні","notes" to "Нотатки",
    "search" to "Пошук","shopping" to "Покупки","history" to "Мій шлях","compare" to "Аналітика сфер",
    "thought" to "Нова думка","diary" to "Щоденник")

private fun String.displayDay()=split("-").reversed().joinToString(".")
private fun JournalEntry.subtitle()=listOfNotNull(areas[area],journalKinds[kind],day.displayDay(),
    value?.let { it.toString()+" "+journalUnits[kind] },estimate?.let { "≈ "+Money.formatMinor(it) },
    due.takeIf { it.isNotBlank() }?.let { "до "+it.displayDay() }).joinToString(" · ")

@Composable
private fun JournalComparison(rows:List<JournalEntry>,today:String,length:Int,links:Map<String,LifeTask>,zone:String) {
    val end=LocalDate.parse(today)
    val now=journalStats(rows,end,length,links,zone)
    val prev=journalStats(rows,end.minusDays(length.toLong()),length,links,zone)
    Text("Попередні та останні "+length+" днів",style=MaterialTheme.typography.titleMedium)
    Text(end.minusDays(length-1L).toString().displayDay()+" – "+today.displayDay(),style=MaterialTheme.typography.bodySmall)
    listOf("Днів із записами" to (prev.days to now.days),"Тренування, хв" to (prev.training to now.training),
        "Енергія з 5" to (prev.energy to now.energy),"Практика, хв" to (prev.practice to now.practice),
        "Зміни, год" to (prev.hours to now.hours),"Виконано справ" to (prev.actions to now.actions)).forEach { (title,values)->
        Row(Modifier.fillMaxWidth().padding(vertical=6.dp)) {
            Text(title,Modifier.weight(1f))
            Text((values.first?.takeUnless { it==0 }?.toString()?:"—")+"  →  "+(values.second?.takeUnless { it==0 }?.toString()?:"—"))
        }
    }
    Text("Риска означає, що записів немає. Нижче події останнього періоду.",style=MaterialTheme.typography.bodySmall)
}

@Composable
internal fun JournalScreen(state:LifeUiState,vm:LifeViewModel,path:String,scope:String,
    expense:(String)->Unit,back:()->Unit,go:(String)->Unit) {
    val plan=state.plan
    if(state.offline || plan==null){
        Column(Modifier.padding(20.dp)){
            Text("Для журналу потрібен актуальний план і зв’язок.")
            TextButton({vm.refreshData()}){Text("Оновити")}
        }
        return
    }
    val b=plan.body
    val today=plan.date
    val quick=path=="thought" || path=="diary"
    var mode by rememberSaveable { mutableStateOf(path) }
    var area by rememberSaveable { mutableStateOf(scope) }
    var query by remember { mutableStateOf("") }
    var kind by rememberSaveable { mutableStateOf("") }
    var archived by rememberSaveable { mutableStateOf(false) }
    var length by rememberSaveable { mutableIntStateOf(7) }
    var detail by rememberSaveable { mutableStateOf("") }
    var draft by remember { mutableStateOf(if(quick) JournalEntry(area="personal",kind=path,day=today) else null) }
    var initialRevision by remember { mutableIntStateOf(plan.revision) }
    var message by remember { mutableStateOf("") }
    val links=state.tasks.associateBy { it.id }
    val projects=state.bootstrap?.projects.orEmpty().filter { it.archivedAt==null }
    val enabled=!state.saving && !state.loading
    val item=b.journal.find { it.id==detail }
    val scoped=b.journal.filter { (area.isEmpty() || it.area==area) && !it.archived }
    val shopping=b.journal.filter { it.kind=="buy" && it.isPending(links) }
    fun close(){if(quick)back() else draft=null}
    fun edit(row:JournalEntry){initialRevision=plan.revision;draft=row;message=""}
    fun save(next:Board,keep:Boolean=false){
        if(next.journal.size>300){message="Журнал вміщує 300 записів разом з архівом.";return}
        if(draft!=null && plan.revision!=initialRevision){message="План змінився. Закрий форму й відкрий запис знову.";return}
        vm.savePlan(plan.revision,next){
            if(quick)back() else {
                if(!keep)detail=""
                draft=null
                message="Збережено"
            }
        }
    }
    BackHandler(enabled=!quick && (draft!=null || item!=null)){
        if(draft!=null)draft=null else detail=""
    }
    val listState=rememberLazyListState()
    Column(Modifier.fillMaxSize()) {
        if(message.isNotBlank())Text(message,Modifier.padding(horizontal=16.dp,vertical=6.dp),color=MaterialTheme.colorScheme.primary)
        val editing=draft
        if(editing!=null){
            JournalForm(editing,today,enabled,::close){save(b.withEntry(it))}
            return@Column
        }
        if(item!=null){
            val linked=links[item.id]
            var project by remember(item.id){mutableStateOf("")}
            var portions by remember(item.id){mutableStateOf(item.value?.toString().orEmpty())}
            var confirm by remember(item.id){mutableStateOf(false)}
            Column(Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState()).padding(16.dp),
                verticalArrangement=Arrangement.spacedBy(10.dp)){
                TextButton({detail="";message=""}){Text("← До списку")}
                Text(item.title,style=MaterialTheme.typography.headlineSmall)
                Text(item.subtitle(),style=MaterialTheme.typography.bodyMedium)
                if(item.text.isNotBlank())Text(item.text)
                if(linked!=null)TextButton({go("task/"+linked.id)}) {
                    Text("Задача · "+when(linked.status){"done"->"Виконано";"todo"->"В роботі";else->"Скасовано"})
                }
                if(!item.archived){
                    if(item.kind=="recipe" && !item.ingredients.isNullOrEmpty()){
                        OutlinedTextField(portions,{portions=it.filter(Char::isDigit).take(3)},label={Text("Порції від 1 до 100")},singleLine=true)
                        val count=portions.toIntOrNull()?:0
                        item.scaled(count).forEach { (name,qty)->Text(name+" · "+qty) }
                        val ready=shopping.count { it.source==item.id }
                        if(ready>0) TextButton({go("shopping")}) {Text("Уже в покупках · "+ready)}
                        else Button({save(b.copy(journal=item.shopping(count,today)+b.journal),true)},enabled=enabled && count in 1..100){
                            Text("До списку покупок")
                        }
                    }
                    if(item.actionable() && linked==null)Button({
                        save(b.withEntry(item.copy(completed=if(item.completed.isEmpty())today else "")))
                    },enabled=enabled){Text(if(item.completed.isEmpty())"Виконано" else "Повернути в роботу")}
                    if(item.kind in estimateKinds) {
                        val linkedId = item.expenseId()
                        val paid = linkedId?.let { plan.expenses?.get(it) }
                        val queued = state.walletQueue.find { it.id==linkedId }
                        when {
                            paid?.voided==true -> Text("Операцію змінено або скасовано. Перевір історію фінансів.")
                            paid!=null -> Text("Записано витрату · ${Money.formatMinor(paid.amount)} · ${paid.day}")
                            queued!=null -> Text(if (queued.blocked==null) "Витрата в черзі" else "Перевір запис у черзі фінансів")
                            linkedId!=null && plan.expenses==null -> Text("Не вдалося звірити оплату. Онови дані перед записом витрати.")
                            else -> OutlinedButton({expense("entry-"+item.id)},enabled=enabled){ Text("Записати витрату") }
                        }
                    }
                    if(item.kind=="thought") OutlinedButton({save(b.withEntry(item.copy(kind="note")))},enabled=enabled){Text("У нотатки")}
                    if(linked==null && item.completed.isEmpty()){
                        JournalChoice("Проєкт",mapOf("" to "Без проєкту")+projects.associate { it.id to it.name },project){project=it}
                        OutlinedButton({vm.createTask(item.task(project.ifEmpty { null }),item.id){go("task/"+item.id)}},enabled=enabled){
                            Text("Створити задачу")
                        }
                    }
                    TextButton({edit(item)},enabled=enabled){Text("Редагувати")}
                }
                TextButton({save(b.withEntry(item.copy(archived=!item.archived)))},enabled=enabled){
                    Text(if(item.archived)"Відновити" else "В архів")
                }
                if(item.archived){
                    if(confirm)Text("Запис буде видалено назавжди. Задача й операції збережуться окремо.")
                    TextButton({if(confirm)save(b.copy(journal=b.journal-item)) else confirm=true},enabled=enabled){
                        Text(if(confirm)"Підтверджую видалення" else "Видалити")
                    }
                }
            }
            return@Column
        }
        val hub=path in setOf("areas","history","compare","shopping")
        val shoppingView=mode=="shopping"
        val term=query.trim()
        val rows=b.journal.filter { e->
            e.archived==archived && (kind.isEmpty() || kind==e.kind) &&
            (shoppingView || area.isEmpty() || e.area==area) &&
            when(mode){
                "inbox"->e.kind=="thought" && e.id !in links && e.completed.isBlank()
                "notes"->e.kind in setOf("thought","note","diary","win","experiment")
                "shopping"->e.kind=="buy"
                "compare"->e.day in LocalDate.parse(today).minusDays(length-1L).toString()..today
                else->true
            } && (term.isEmpty() || listOf(e.title,e.text,e.subtitle(),e.ingredients.orEmpty().joinToString { it.name }).any { it.contains(term,true) })
        }.sortedByDescending { it.day }.sortedBy { shoppingView && !it.isPending(links) }
        val other=if(path=="search" && term.isNotBlank() && !archived && kind.isEmpty()) buildList {
            state.tasks.forEach { if(it.title.contains(term,true))add(("Задача · "+it.title) to ("task/"+it.id)) }
            projects.forEach { if(it.name.contains(term,true))add(("Проєкт · "+it.name) to "plans") }
            b.items.forEach { if(!it.archived && it.title.contains(term,true))add(((if(it.kind=="dream")"Мрія" else "Ціль")+" · "+it.title) to "plans") }
            b.habits.forEach { if(it.title.contains(term,true))add(("Звичка · "+it.title) to ("focusHabits/"+it.area)) }
            areas.forEach { (a,title)->if(title.contains(term,true))add(("Сфера · "+title) to ("area/"+a)) }
        } else emptyList()
        LazyColumn(Modifier.fillMaxSize().imePadding(),state=listState,contentPadding=PaddingValues(16.dp),
            verticalArrangement=Arrangement.spacedBy(8.dp)){
            item {
                if(hub) {
                    Row(Modifier.horizontalScroll(rememberScrollState()),horizontalArrangement=Arrangement.spacedBy(8.dp)){
                        listOf("areas","shopping","history","compare").forEach { id->
                            FilterChip(mode==id,{mode=id;kind="";archived=false;query=""},{
                                Text(when(id){"areas"->"Огляд";"shopping"->"Покупки · "+shopping.size;"compare"->"Періоди";else->"Мій шлях"})
                            })
                        }
                    }
                    if(!shoppingView)JournalChoice("Сфера",mapOf("" to "Усі сфери")+areas,area){area=it;kind=""}
                    if(area.isNotBlank() && !shoppingView){
                        if(area=="shop") TextButton({go("finance")}){Text("Виплати з CRM у фінансах")}
                        if(area=="money") TextButton({go("recurring")}){Text("Регулярні платежі")}
                        Row {
                            TextButton({go("vision/"+area)}){Text("Пріоритети")}
                            TextButton({go("focusHabits/"+area)}){Text("Звички")}
                        }
                        b.visions.find { it.area==area }?.let {
                            if(it.current.isNotBlank()) Text(it.current)
                            if(it.one.isNotBlank()) Text("За рік · "+it.one)
                        }
                    }
                }
                if(mode=="compare"){
                    Row {listOf(7,30).forEach { n->TextButton({length=n},enabled=length!=n){Text(n.toString()+" днів")} }}
                    JournalComparison(scoped,today,length,links,state.bootstrap?.settings?.timezone?:"Europe/Kyiv")
                }
                if(mode=="areas" && !archived){
                    scoped.filter { it.actionable() && it.isPending(links) }.minByOrNull { it.due.ifBlank { "9999" } }?.let { next->
                        FilledTonalButton({detail=next.id},Modifier.fillMaxWidth()) {Text("Наступна дія · "+next.title)}
                    }
                }
                if(mode!="search"){
                    val target=if(shoppingView)"home" else area.ifBlank { "personal" }
                    val type=when(mode){"inbox"->"thought";"notes"->"note";"shopping"->"buy";else->kindsFor(target).first()}
                    Button({edit(JournalEntry(area=target,kind=type,day=today))},Modifier.fillMaxWidth(),enabled=enabled){
                        Text("+ "+journalKinds[type])
                    }
                }
                OutlinedTextField(query,{query=it},Modifier.fillMaxWidth(),singleLine=true,
                    label={Text(if(path=="search")"Задачі, проєкти, сфери, записи" else "Знайти запис")})
                if(mode!="inbox"){
                    if(!shoppingView)JournalChoice("Тип",mapOf("" to "Усі типи")+journalKinds.filterKeys { k->b.journal.any { it.kind==k } },kind){kind=it}
                    if(mode!="compare")FilterChip(archived,{archived=!archived},{Text("Архів")})
                }
                if(rows.isEmpty() && other.isEmpty())Text(if(term.isEmpty())"Тут ще немає записів" else "Збігів немає")
            }
            items(other){ (name,route)-> TextButton({go(route)}) { Text(name) } }
            items(rows,key={it.id}) { entry->
                val task=links[entry.id]
                val done=if(task!=null)task.status=="done" else entry.completed.isNotEmpty()
                HorizontalDivider()
                Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically) {
                    if(entry.actionable() && task==null && !archived)Checkbox(done,{
                        save(b.withEntry(entry.copy(completed=if(it)today else "")))
                    },enabled=enabled)
                    Column(Modifier.weight(1f).clickable {detail=entry.id;message=""}.padding(vertical=12.dp)){
                        Text((if(done)"✓ " else "")+entry.title,style=MaterialTheme.typography.titleMedium)
                        Text(entry.subtitle()+(if(task!=null)" · Задача" else ""),style=MaterialTheme.typography.bodySmall)
                        if(entry.text.isNotBlank())Text(entry.text,maxLines=2,style=MaterialTheme.typography.bodyMedium)
                    }
                }
            }
        }
    }
}
