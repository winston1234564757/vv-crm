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
    expense:(String)->Unit,back:()->Unit,initialEntry:String="",go:(String)->Unit) {
    val plan=state.plan
    if(state.offline || plan==null){
        Column(Modifier.padding(20.dp)){
            Text("Для журналу потрібен актуальний план і зв’язок.")
            if(state.offline) OfflineThoughts(state,vm)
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
    var detail by rememberSaveable { mutableStateOf(initialEntry) }
    var onlyOpen by rememberSaveable(mode,area,archived){mutableStateOf(false)}
    var period by rememberSaveable { mutableStateOf("all") }
    var anchor by rememberSaveable { mutableStateOf(today) }
    var skip by rememberSaveable { mutableStateOf(false) }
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
        if(path=="inbox"&&detail.isEmpty()&&draft==null) OfflineThoughts(state,vm)
        val editing=draft
        if(editing!=null){
            JournalForm(editing,today,enabled,::close,projects.associate { it.id to it.name },b.journal,b.items){
                val parent=it.detail?.card.orEmpty()
                if(it.kind in cardKinds || parent.isNotBlank()){
                    detail=if(it.kind in cardKinds)it.id else parent
                    save(b.withEntry(it),true)
                }else save(b.withEntry(it))
            }
            return@Column
        }
        if(item!=null){
            val linked=links[item.id]
            val related=b.journal.filter { it.detail?.card==item.id }.sortedByDescending { it.day }
            var project by remember(item.id){mutableStateOf(item.detail?.project.orEmpty().takeIf { id->projects.any { it.id==id } }.orEmpty())}
            var portions by remember(item.id){mutableStateOf(item.value?.toString().orEmpty())}
            var confirm by remember(item.id){mutableStateOf(false)}
            Column(Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState()).padding(16.dp),
                verticalArrangement=Arrangement.spacedBy(10.dp)){
                TextButton({detail="";message=""}){Text("← До списку")}
                SectionLead(com.vvcrm.lifeos.ui.theme.RhythmSection.Settings, journalKinds[item.kind] ?: "Запис", item.title)
                val duration=plan.work?.cost?.get(item.id)
                if(duration!=null || item.kind=="wish")TextButton({go("area/money")}){
                    Text(if(duration!=null)"≈ "+workLabel(duration)+" роботи за ставкою цього місяця" else "Ціна в годинах · налаштувати")
                }
                Text(if(linked==null)item.subtitle() else item.copy(due=linked.dueDate.orEmpty()).subtitle(),style=MaterialTheme.typography.bodyMedium)
                EntryFacts(item)
                if(item.text.isNotBlank())Text(item.text)
                if(item.kind=="diary") b.journal.filter { it.id==item.source || it.kind=="diary" && it.source==item.id }.forEach { e->
                    TextButton({detail=e.id}){Text(e.day.displayDay()+" · "+e.title)}
                }
                item.detail?.let { d->
                    b.journal.find { it.id==d.card }?.let { card->TextButton({detail=card.id}){Text("← "+card.title)} }
                    if(d.phase!="plan" || d.outcome.isNotBlank() || d.result.isNotBlank())Text(phases[d.phase].orEmpty())
                    if(d.details.isNotBlank())Text(d.details)
                    if(d.outcome.isNotBlank())Text("Очікування · "+d.outcome)
                    if(d.result.isNotBlank())Text("Результат · "+d.result)
                    val handler=androidx.compose.ui.platform.LocalUriHandler.current
                    if(d.link.startsWith("https://",true)) TextButton({runCatching{handler.openUri(d.link)}.onFailure{message="Посилання не відкривається"}}){Text(d.link)}
                    b.items.find { it.id==d.goal }?.let { aim->TextButton({go("plans")}){Text("Ціль · "+aim.title)} }
                    projects.find { it.id==d.project }?.let { p->TextButton({go("plans")}){Text("Проєкт · "+p.name)} }
                    if(d.reserve && !item.archived && plan.expenses!=null && plan.expenses[item.id]?.voided!=false)
                        TextButton({go("finance")}){Text("Заплановано в бюджеті")}
                }
                if(item.kind in cardKinds){
                    if(!item.archived)ActionTiles(kindsFor(item.area).filter { it !in cardKinds && it !in setOf("thought","win","diary","experiment") },enabled){k->
                        edit(JournalEntry(area=item.area,kind=k,day=today,detail=EntryDetail(card=item.id)))
                    }
                    related.filter { it.actionable() && it.isPending(links) }.forEach { row ->
                        Row(verticalAlignment=Alignment.CenterVertically){
                            if(links[row.id]==null) Checkbox(false,{save(b.withEntry(row.copy(completed=today)),true)},enabled=enabled)
                            FilledTonalButton({if(row.id in links)go("task/"+row.id) else detail=row.id}){
                                Text(row.title+" · "+(links[row.id]?.dueDate?:row.due).displayDay())
                            }
                        }
                    }
                    Text("Історія · "+related.size,style=MaterialTheme.typography.titleMedium)
                    related.forEach { e->
                        val actual=plan.expenses?.get(e.id)?.takeUnless { it.voided }
                        TextButton({detail=e.id}){Text(e.title+" · "+e.day.displayDay()+
                            (actual?.let{" · оплачено "+Money.formatMinor(it.amount)}?:e.estimate?.let{" · ≈ "+Money.formatMinor(it)}?:"")+
                            if(e.archived)" · архів" else "")}
                    }
                }
                key(item.id){ JournalMediaCard(item.id,vm) }
                if(item.kind=="recipe"&&!item.archived)key(item.id+"-meal"){
                    CookingTimer(item)
                    MealLog(plan,vm,enabled,item)
                }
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
                        item.expenseProject?.takeIf(String::isNotBlank)?.let { id ->
                            Text("Проєкт витрати · "+(state.bootstrap?.projects?.find { it.id==id }?.name?:"Недоступний"))
                        }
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
                    if(item.kind in setOf("thought","idea","later")){
                        if(b.items.none { it.id==item.id })OutlinedButton({
                            val aim=Aim(kind="goal",id=item.id,title=item.title,description=item.text,date=item.due)
                            val note=item.copy(kind="note",detail=(item.detail?:EntryDetail()).copy(goal=aim.id))
                            save(b.withEntry(note).upsert(aim),true)
                        },enabled=enabled && b.items.size<300){Text("Створити ціль і зберегти нотатку")}
                        if(b.incubator.ideas.none { it.id==item.id } && projects.none { it.id==item.id })OutlinedButton({
                            val idea=ProjectIdea(name=item.title,id=item.id)
                            save(b.withEntry(item.copy(kind="note")).copy(incubator=b.incubator.copy(ideas=b.incubator.ideas+idea)),true)
                        },enabled=enabled && b.incubator.ideas.size<100){Text("В інкубатор проєктів")}
                    }
                    if(b.incubator.ideas.any { it.id==item.id })TextButton({go("plans")}){Text("До інкубатора")}
                    if(linked==null && item.completed.isEmpty() && item.kind !in cardKinds){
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
                    if(confirm)Text("Запис, вкладення і зв’язок із проєктом буде видалено. Задача й операції збережуться окремо.")
                    if(related.isNotEmpty())Text("Перед видаленням від’єднай пов’язані записи.")
                    TextButton({if(confirm)save(b.copy(journal=b.journal-item)) else confirm=true},enabled=enabled && related.isEmpty()){
                        Text(if(confirm)"Підтверджую видалення" else "Видалити")
                    }
                }
            }
            return@Column
        }
        val hub=path in setOf("areas","history","compare","shopping")
        val shoppingView=mode=="shopping"
        val term=query.trim()
        val focused=mode=="areas" && !archived && plan.areaOverview.isNotEmpty()
        val queue=plan.areaOverview.filter { area.isEmpty() || it.area==area }.flatMap { it.queue }
            .sortedBy { it.due.ifBlank { "9999-99-99" } }.mapIndexed { index,step->step.id to index }.toMap()
        val rows=b.journal.filter { e->
            if(focused && onlyOpen && e.id !in queue)return@filter false
            if(mode=="history" && period!="all" && !e.day.startsWith(anchor.take(when(period){"year"->4;"day"->10;else->7})))return@filter false
            e.archived==archived && (kind.isEmpty() || kind==e.kind) &&
            (shoppingView || area.isEmpty() || e.area==area) &&
            when(mode){
                "inbox"->e.kind=="thought" && e.id !in links && e.completed.isBlank()
                "notes"->e.kind in setOf("thought","note","diary","win","experiment")
                "shopping"->e.kind=="buy"
                "compare"->e.day in LocalDate.parse(today).minusDays(length-1L).toString()..today
                else->true
            } && (term.isEmpty() || listOfNotNull(e.title,e.text,e.facts?.values?.joinToString(" "),e.subtitle(),e.detail?.link,e.detail?.details,
                e.detail?.outcome,e.detail?.result,b.journal.find { it.id==e.detail?.card }?.title,
                e.ingredients.orEmpty().joinToString { it.name }).any { it.contains(term,true) })
        }.sortedByDescending { it.day }.sortedBy { shoppingView && !it.isPending(links) }
            .sortedBy { if(focused && onlyOpen)queue[it.id] else 0 }
        val other=if(path=="search" && term.isNotBlank() && !archived && kind.isEmpty()) buildList {
            state.tasks.forEach { if(it.title.contains(term,true))add(("Задача · "+it.title) to ("task/"+it.id)) }
            projects.forEach { if(it.name.contains(term,true))add(("Проєкт · "+it.name) to "plans") }
            b.projectLog.forEach { if(it.text.contains(term,true))add(("Історія проєкту · "+it.text) to "plans") }
            b.items.forEach { if(!it.archived && it.title.contains(term,true))add(((if(it.kind=="dream")"Мрія" else "Ціль")+" · "+it.title) to "plans") }
            b.habits.forEach { if(it.title.contains(term,true))add(("Звичка · "+it.title) to ("focusHabits/"+it.area)) }
            areas.forEach { (a,title)->if(title.contains(term,true))add(("Сфера · "+title) to ("area/"+a)) }
        } else emptyList()
        LazyColumn(Modifier.fillMaxSize().imePadding(),state=listState,contentPadding=PaddingValues(16.dp),
            verticalArrangement=Arrangement.spacedBy(8.dp)){
            if(focused && area in setOf("people","car","home") && !onlyOpen && kind.isEmpty()) item {
                val card=when(area){"people"->"person";"car"->"vehicle";else->"household"}
                val directory=rows.filter { it.kind==card }
                Column(verticalArrangement=Arrangement.spacedBy(10.dp)){
                    DayCommitments(plan,area,enabled,go){save(it)}
                    Button({edit(JournalEntry(area=area,kind=card,day=today))},enabled=enabled){
                        Text(entryForms().getValue(card).action)
                    }
                    OutlinedTextField(query,{query=it},Modifier.fillMaxWidth(),singleLine=true,
                        label={Text(if(card=="person")"Пошук за ім’ям або телефоном" else "Пошук картки")})
                    directory.forEach { profile ->
                        val events=scoped.filter { it.detail?.card==profile.id }
                        OutlinedCard(onClick={detail=profile.id},modifier=Modifier.fillMaxWidth()){
                            Column(Modifier.padding(14.dp)){
                                Text(profile.title,style=MaterialTheme.typography.titleMedium)
                                val facts=profile.facts.orEmpty()
                                listOfNotNull(facts["relation"],facts["phone"],facts["plate"],facts["location"]).joinToString(" · ").takeIf{it.isNotEmpty()}?.let { Text(it) }
                                Text("Відкрито · "+events.count { it.actionable() && it.isPending(links) }+"   Історія · "+events.size)
                            }
                        }
                    }
                }
            } else item {
                val label = when (mode) {
                    "inbox" -> "Вхідні"
                    "notes" -> "Нотатки"
                    "shopping" -> "Покупки"
                    "history" -> "Мій шлях"
                    "compare" -> "Останні $length днів"
                    "search" -> "Пошук"
                    else -> areas[area] ?: "Усі сфери"
                }
                val next = if (focused) rows.filter { it.id in queue }.minByOrNull { queue.getValue(it.id) } ?: rows.firstOrNull()
                    else rows.firstOrNull()
                val lead = if (archived) "Архів" else label
                SectionBoard(com.vvcrm.lifeos.ui.theme.RhythmSection.Settings, lead, next?.title ?: if (term.isEmpty()) label else "Збігів у журналі немає",
                    SectionStat(if (mode == "inbox") "У черзі" else "Записи", rows.size.toString()),
                    if (mode == "search") SectionStat("Інші збіги", other.size.toString())
                    else if (shoppingView) SectionStat("Купити", rows.count { it.isPending(links) }.toString())
                    else SectionStat("За сьогодні", rows.count { it.day == today }.toString()),
                    next?.let { row -> { detail = row.id } })
            }
            item {
                if(hub) {
                    Row(Modifier.horizontalScroll(rememberScrollState()),horizontalArrangement=Arrangement.spacedBy(8.dp)){
                        listOf("areas","shopping","history","compare").forEach { id->
                            FilterChip(mode==id,{mode=id;kind="";archived=false;query=""},{
                                Text(when(id){"areas"->"Огляд";"shopping"->"Покупки · "+shopping.size;"compare"->"Періоди";else->"Мій шлях"})
                            })
                        }
                    }
                    if(mode=="areas" && area.isNotBlank())OutlinedButton({area="";kind="";query="";onlyOpen=false}){Text("Усі сфери")}
                    else if(!shoppingView && mode!="areas")JournalChoice("Сфера",mapOf("" to "Усі сфери")+areas,area){area=it;kind="";query=""}
                    if(focused && term.isEmpty() && kind.isEmpty() && !onlyOpen && area !in setOf("people","car","home")){
                        if(area.isNotEmpty()) DayCommitments(plan,area,enabled,go){save(it)}
                        AreaBoard(plan,go,scope=area,open={detail=it},create=if(!enabled)null else { a,k->
                            edit(JournalEntry(area=a,kind=k,day=today))
                        })
                    }
                    if(focused)FilterChip(onlyOpen,{onlyOpen=!onlyOpen},{Text("Відкриті справи · "+queue.size)})
                    if(mode=="history"){
                        JournalChoice("Період",mapOf("all" to "Весь час","year" to "Рік","month" to "Місяць","day" to "День"),period){period=it}
                        if(!archived) Capsules(b,today,enabled){save(b.copy(capsules=it))}
                        if(period!="all")JournalDate("Дата в періоді",anchor,today){anchor=it}
                        Text("Днів · "+rows.map{it.day}.distinct().size+" · Досягнень · "+rows.count{it.kind=="win"}+" · Подій · "+rows.size)
                        if(!archived)scoped.filter{it.day<today && it.day.takeLast(5)==today.takeLast(5)}.forEach { past->
                            TextButton({detail=past.id}){Text("Цього дня у "+past.day.take(4)+" · "+past.title)}
                            TextButton({edit(JournalEntry(area=past.area,kind="diary",day=today,source=past.id,
                                title=("Тоді й зараз · "+past.title).take(140)))}){Text("Що змінилося?")}
                        }
                        if(!skip&&!archived){
                            val memory=scoped.find { it.day==today && it.kind !in setOf("thought","diary") }
                            val question=memory?.let { "Що варто запам’ятати про «"+it.title+"»?" }
                            Text(question?:"Що хочеш запам’ятати з цього дня?")
                            TextButton({edit(JournalEntry(area=memory?.area?:area.ifBlank{"personal"},kind="diary",day=today,
                                source=memory?.id,title=question.orEmpty().take(140)))}){Text("Додати спогад")}
                            TextButton({skip=true}){Text("Пропустити")}
                        }
                    }
                    if(area.isNotBlank() && !shoppingView && !onlyOpen && term.isEmpty() && kind.isEmpty() && !archived){
                        if(area=="health") FilledTonalButton({go("health")}){Text("Вага, кроки, сон і Health Connect")}
                        if(area in setOf("kitchen","home")&&mode=="areas")
                            KitchenPanel(plan,area=="home",enabled,::edit,{detail=it}){save(it)}
                        if(area=="kitchen"&&mode=="areas")MealLog(plan,vm,enabled)
                        if(area=="shop") FilledTonalButton({go("finance")}){Text("Виплати з CRM у фінансах")}
                        if(area=="money") FilledTonalButton({go("recurring")}){Text("Регулярні платежі")}
                        if(area=="money" && mode=="areas")WorkTime(plan,enabled){save(it)}
                        Row {
                            FilledTonalButton({go("vision/"+area)}){Text("Пріоритети")}
                            FilledTonalButton({go("focusHabits/"+area)}){Text("Звички")}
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
                if(mode=="areas" && !archived && plan.areaOverview.isEmpty()){
                    scoped.filter { it.actionable() && it.isPending(links) }.minByOrNull { it.due.ifBlank { "9999" } }?.let { next->
                        FilledTonalButton({detail=next.id},Modifier.fillMaxWidth()) {Text("Наступна дія · "+next.title)}
                    }
                }
                if(mode!="search" && (!focused || onlyOpen || term.isNotEmpty() || kind.isNotEmpty())){
                    val target=if(shoppingView)"home" else area.ifBlank { "personal" }
                    val type=when(mode){"inbox"->"thought";"notes"->"note";"shopping"->"buy";else->kindsFor(target).first()}
                    Button({edit(JournalEntry(area=target,kind=type,day=today))},Modifier.fillMaxWidth(),enabled=enabled){
                        Text("+ "+journalKinds[type])
                    }
                }
                if(!(focused && area in setOf("people","car","home") && !onlyOpen && kind.isEmpty()))
                    OutlinedTextField(query,{query=it},Modifier.fillMaxWidth(),singleLine=true,
                    label={Text(if(path=="search")"Задачі, проєкти, сфери, записи" else "Знайти запис")})
                if(mode!="inbox"){
                    if(!shoppingView)JournalChoice("Тип",mapOf("" to "Усі типи")+journalKinds.filterKeys { k->b.journal.any { it.kind==k } },kind){kind=it}
                    if(mode!="compare")FilterChip(archived,{archived=!archived},{Text("Архів")})
                }
                if(rows.isEmpty() && other.isEmpty())Text(if(term.isEmpty())"Тут ще немає записів" else "Збігів немає")
            }
            items(other){ (name,route)-> TextButton({go(route)}) { Text(name) } }
            items(rows.filterNot { focused && !onlyOpen && kind.isEmpty() && area.isNotEmpty() && it.kind in cardKinds },key={it.id}) { entry->
                val task=links[entry.id]
                val done=if(task!=null)task.status=="done" else entry.completed.isNotEmpty()
                HorizontalDivider()
                Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically) {
                    if(entry.actionable() && task==null && !archived)Checkbox(done,{
                        save(b.withEntry(entry.copy(completed=if(it)today else "")))
                    },enabled=enabled)
                    Column(Modifier.weight(1f).clickable {detail=entry.id;message=""}.padding(vertical=12.dp)){
                        Text((if(done)"✓ " else "")+entry.title,style=MaterialTheme.typography.titleMedium)
                        Text(if(task!=null)entry.copy(due=task.dueDate.orEmpty()).subtitle()+" · Задача" else entry.subtitle(),style=MaterialTheme.typography.bodySmall)
                        if(entry.text.isNotBlank())Text(entry.text,maxLines=2,style=MaterialTheme.typography.bodyMedium)
                    }
                }
            }
        }
    }
}
