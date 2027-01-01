package com.vvcrm.lifeos.ui

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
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
import com.vvcrm.lifeos.ui.theme.LocalRhythmDarkTheme
import com.vvcrm.lifeos.ui.theme.Rhythm
import com.vvcrm.lifeos.ui.theme.RhythmSection
import com.vvcrm.lifeos.util.Money
import com.vvcrm.lifeos.network.ApiResult
import java.time.LocalDate
import java.util.UUID
import kotlinx.coroutines.launch

internal val widgetNames=linkedMapOf("money" to "Фінанси","shop" to "МобіМаркет","goals" to "Цілі й мрії","debts" to "Борги","habits" to "Звички","discipline" to "Дисципліна")

@Composable
private fun Field(label:String,value:String,max:Int=150,change:(String)->Unit) {
    OutlinedTextField(value,{change(it.take(max))},Modifier.fillMaxWidth(),label={Text(label)},singleLine=max<=200,
        shape=MaterialTheme.shapes.small)
}

@Composable
internal fun PlansScreen(state:LifeUiState,vm:LifeViewModel,go:(String)->Unit){
    val day=state.plan
    if(state.offline || day==null){
        Column(Modifier.padding(20.dp)){
            RhythmNotice(if(state.offline) "Для планів потрібне підключення" else if(state.planError) "Плани не завантажились" else "Завантажую плани…",
                error=state.planError)
            RhythmAction("Оновити", vm::refreshData, section = RhythmSection.Plans, enabled = !state.loading, secondary = true)
        }
        return
    }
    val body=day.body
    val projects=state.bootstrap?.projects.orEmpty()
    var editing by remember { mutableStateOf<Aim?>(null) }
    var settings by remember { mutableStateOf(false) }
    var archive by rememberSaveable { mutableStateOf(false) }
    var project by remember { mutableStateOf<LifeProject?>(null) }
    var expanded by rememberSaveable { mutableStateOf("") }
    val preferences=androidx.compose.ui.platform.LocalContext.current.getSharedPreferences("life_navigation",0)
    var view by rememberSaveable { mutableStateOf(preferences.getString("plans","project") ?: "project") }
    fun switchTo(key:String) {
        view=key
        preferences.edit().putString("plans",key).apply()
    }
    val enabled=!state.saving && !state.loading
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(Rhythm.spaceLg),
        verticalArrangement=Arrangement.spacedBy(Rhythm.spaceMd)) {
        val aims = body.items.filter { it.archived == archive && !it.done }
        SectionBoard(com.vvcrm.lifeos.ui.theme.RhythmSection.Plans, if (archive) "Архів" else "Цілі й проєкти",
            "Проєкти · " + projects.count { (it.archivedAt != null) == archive },
            SectionStat("Незавершені цілі", aims.count { it.kind == "goal" }.toString()) { switchTo("goal") },
            SectionStat("Мрії в роботі", aims.count { it.kind == "dream" }.toString()) { switchTo("dream") }
        ) { switchTo("project") }
        Row(Modifier.horizontalScroll(rememberScrollState()),horizontalArrangement=Arrangement.spacedBy(6.dp)) {
            listOf("project" to "Проєкти","goal" to "Цілі","dream" to "Мрії","tree" to "Дерево").forEach { (id,label) ->
                FilterChip(view==id,{switchTo(id)},{Text(label)})
            }
        }
        Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween){
            TextButton({settings=true}) { Text("Налаштувати день") }
            TextButton({archive=!archive}) { Text(if(archive)"Активні" else "Архів") }
        }
        if(view=="tree") {
            val listed=body.items.filter { it.archived==archive }
            val dreams=listed.filter { it.kind=="dream" }
            val visible=projects.filter { (it.archivedAt!=null)==archive }
            (dreams+listOf<Aim?>(null)).forEach { dream ->
                val goals=listed.filter { g -> g.kind=="goal" && (if(dream==null) dreams.none { it.id==g.parent } else g.parent==dream.id) }
                if(dream!=null) TextButton({editing=dream}) { Text(dream.title,style=MaterialTheme.typography.titleLarge) }
                else if(goals.isNotEmpty()) Text("Самостійні цілі",style=MaterialTheme.typography.titleMedium)
                goals.forEach { goal ->
                    Column(Modifier.padding(start=16.dp)) {
                        TextButton({editing=goal}) { Text(goal.title+" · "+(day.progress[goal.id]?:0)+"%") }
                        visible.filter { it.id in goal.projects }.forEach { p ->
                            TextButton({expanded=p.id;switchTo("project")},modifier=Modifier.padding(start=16.dp)){Text(p.name+" →")}
                        }
                    }
                }
            }
            visible.filter { p -> listed.none { p.id in it.projects } }.forEach { p ->
                TextButton({expanded=p.id;switchTo("project")}) {Text(p.name+" →")}
            }
            if(visible.isEmpty()&&listed.isEmpty()) Text("Тут з’являться мрії, цілі та проєкти.")
        }
        listOf("dream","goal").filter { it==view }.forEach { kind->
            val dream=kind=="dream"
            Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically){
                Text(if(dream)"Мрії" else "Цілі",Modifier.weight(1f),fontWeight=FontWeight.Bold,fontSize=22.sp)
                if(!archive) TextButton({editing=Aim(kind)}){Text(if(dream)"+ Мрія" else "+ Ціль")}
            }
            val rows=body.items.filter { it.kind==kind && it.archived==archive }
            if(rows.isEmpty()&&!archive) Text(if(dream)"Чого хочеш досягти? Додай мрію й пов’яжи її з цілями." else "Вкажи числову ціль або обери проєкти для автоматичного прогресу.")
            rows.forEach { a->
                val score=day.progress[a.id]?:0
                Card(onClick={editing=a},modifier=Modifier.fillMaxWidth(),shape=MaterialTheme.shapes.medium,
                    colors=CardDefaults.cardColors(containerColor=MaterialTheme.colorScheme.surface)){
                    Column(Modifier.padding(16.dp),verticalArrangement=Arrangement.spacedBy(8.dp)){
                        Text(a.title+"   ·   "+score+"%",fontSize=18.sp,fontWeight=FontWeight.Bold)
                        LinearProgressIndicator({score/100f},Modifier.fillMaxWidth(),color=if (LocalRhythmDarkTheme.current)
                            RhythmSection.Plans.darkAccent else RhythmSection.Plans.accent)
                        val links=if(dream)body.items.filter { it.parent==a.id }.map { it.title } else
                            listOfNotNull(body.items.find { it.id==a.parent }?.title)+projects.filter { it.id in a.projects }.map { it.name }
                        if(links.isNotEmpty())Text(links.joinToString("  ·  "))
                        if(a.date.isNotEmpty())Text("До "+a.date)
                        Row(Modifier.horizontalScroll(rememberScrollState())){
                            TextButton({editing=a}){Text("Змінити")}
                            if(dream&&!archive)TextButton({editing=Aim("goal",parent=a.id)}){Text("+ Ціль")}
                            TextButton({vm.savePlan(day.revision,body.upsert(a.copy(done=!a.done)))},enabled=enabled){Text(if(a.done)"Відновити" else "Завершити")}
                        }
                    }
                }
            }
        }
        if(view=="project") {
        Row(verticalAlignment=Alignment.CenterVertically){
            Text(if(archive)"Архів проєктів" else "Проєкти",Modifier.weight(1f),fontWeight=FontWeight.Bold,fontSize=22.sp)
            if(!archive)TextButton({project=LifeProject("","")}){Text("+ Проєкт")}
        }
        if (!archive) ProjectIncubator(day, projects, state.tasks, enabled, vm) { expanded = it }
        projects.filter { (it.archivedAt!=null)==archive }.sortedByDescending { it.id==expanded }.forEach { p->
            val tasks=state.tasks.filter { it.projectId==p.id && it.parentTaskId==null && it.status!="cancelled" }
            Card(Modifier.fillMaxWidth(),colors=CardDefaults.cardColors(containerColor=MaterialTheme.colorScheme.surface)){
                Column(Modifier.padding(14.dp)) {
                    Text(p.name,fontWeight=FontWeight.Bold,fontSize=18.sp)
                    Text("Задачі · ${tasks.count { it.status=="done" }}/${tasks.size}")
                    if(p.passport?.nextAction.isNullOrBlank()) tasks.firstOrNull { it.status=="todo" }?.let { next ->
                        TextButton({go("task/"+next.id)}) {Text("Далі · "+next.title)}
                    }
                    p.passport?.let { passport ->
                        passport.result.takeIf(String::isNotBlank)?.let { Text(it) }
                        passport.nextAction.takeIf(String::isNotBlank)?.let { Text("Наступна дія: $it") }
                        if (passport.criteria.isNotEmpty()) Text("Критерії: ${passport.criteria.count { it.done }} з ${passport.criteria.size}")
                        if (passport.criteria.isEmpty()) Text("Критерії ще не задано")
                        passport.criteria.firstOrNull { !it.done }?.let { Text("Ще перевірити · ${it.title}") }
                        val changes = passport.scopeChanges()
                        if (changes.added.isNotEmpty() || changes.removed.isNotEmpty())
                            Text("Зміни від старту · +${changes.added.size} / −${changes.removed.size}")
                        if ("stages" !in passport.hidden && passport.stages.isNotEmpty()) Text("Етапи · ${passport.stages.count { it.done }} з ${passport.stages.size}")
                        if ("budget" !in passport.hidden) passport.budgetMinor?.let { Text("Бюджет · ${Money.formatMinor(it)}") }
                        if ("fields" !in passport.hidden) passport.fields.filter { it.value.isNotBlank() }.forEach { Text("${it.label} · ${it.value}") }
                        if (passport.metric.isNotBlank()) Text("Результат · ${passport.metric}")
                        if (passport.pauseReason.isNotBlank()) Text("Причина паузи · ${passport.pauseReason}")
                    }
                    ProjectHistoryCard(day,p.id,projects,enabled,vm,state.tasks,go)
                    if (p.passport?.hidden?.contains("budget")!=true) {
                        val cost = day.projectCosts?.get(p.id)
                        if (cost==null && body.journal.any { it.expenseProject==p.id }) {
                            Text("Не вдалося звірити витрати. Онови плани.")
                        } else if (cost!=null && (cost.entries.isNotEmpty() || cost.remaining!=null)) {
                            Text("Витрати з журналу · "+Money.formatMinor(cost.spent))
                            cost.remaining?.let {
                                Text(if(it<0) "Понад бюджет · "+Money.formatMinor(-it) else "Залишок · "+Money.formatMinor(it))
                            }
                            if (cost.entries.isNotEmpty()) {
                                var showCosts by rememberSaveable(p.id) { mutableStateOf(false) }
                                TextButton({showCosts=!showCosts}) {
                                    Text(if(showCosts) "Згорнути витрати" else "Показати витрати · "+cost.entries.size)
                                }
                                if(showCosts) cost.entries.forEach { id ->
                                    val row=body.journal.find { it.id==id }
                                    val paid=day.expenses?.get(id)
                                    if(row!=null && paid!=null) Text(row.title+" · "+paid.day+" · "+Money.formatMinor(paid.amount))
                                }
                            }
                        }
                    }
                    Row(Modifier.horizontalScroll(rememberScrollState())){
                        TextButton({expanded=if(expanded==p.id)"" else p.id}){Text("Задачі  "+tasks.count { it.status=="done" }+"/"+tasks.size)}
                        if(!archive) TextButton({go("new/"+p.id)}){Text("+ Задача")}
                        TextButton({project=p}){Text("Змінити")}
                    }
                    if(expanded==p.id)tasks.forEach { t->
                        TextButton({go("task/"+t.id)}){Text((if(t.status=="done")"✓  " else "○  ")+t.title)}
                    }
                }
            }
        }
        }
        if (!archive) AdaptiveDayPanel(vm, enabled)
        TextButton({vm.refreshData()},enabled=enabled){Text("Оновити плани")}
        Spacer(Modifier.height(48.dp))
    }
    editing?.let { AimEditor(it,day,projects,vm,enabled){editing=null} }
    if(settings) BoardEditor(day,vm,enabled){settings=false}
    project?.let { p->
        ProjectPassportEditor(day,p, projects, vm, archive, enabled, state.actionMessage) { project = null }
    }
}

@Composable
private fun ProjectPassportEditor(
    day:DayPlan,
    project: LifeProject, projects: List<LifeProject>, vm: LifeViewModel, archived: Boolean, enabled: Boolean, message: String?, close: () -> Unit,
) {
    val createId = rememberSaveable(project.id) { UUID.randomUUID().toString() }
    var name by rememberSaveable(project.id) { mutableStateOf(project.name) }
    var passport by rememberSaveable(project.id, stateSaver = passportSaver) { mutableStateOf(project.passport ?: ProjectPassport()) }
    var budget by rememberSaveable(project.id) {
        mutableStateOf(project.passport?.budgetMinor?.let { Money.formatMinor(it).substringBefore("₴").trim() }.orEmpty())
    }
    var confirmDelete by rememberSaveable(project.id) { mutableStateOf(false) }
    val budgetMinor = Money.parseToMinor(budget)?.takeIf { it <= 1_000_000_000_000L }
    val validDate = passport.deadline.isBlank() || (passport.deadline.length == 10 && runCatching { LocalDate.parse(passport.deadline) }.isSuccess)
    val valid = name.isNotBlank() && validDate && (budget.isBlank() || budgetMinor != null) &&
        (passport.criteria + passport.stages).all { it.title.isNotBlank() } && passport.fields.all { it.label.isNotBlank() }
    AlertDialog(
        onDismissRequest = close,
        title = { Text("Паспорт проєкту") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(Rhythm.spaceSm)) {
                Field("Назва", name, 200) { name = it }
                if (project.id.isEmpty() && projects.any { it.passport != null } && passport == ProjectPassport() && budget.isEmpty()) {
                    var choose by remember { mutableStateOf(false) }
                    TextButton({ choose = !choose }) { Text("Взяти за шаблон") }
                    if (choose) {
                        Text("Копіюємо тільки структуру, етапи та критерії.")
                        projects.forEach { p -> p.passport?.let { source ->
                            TextButton({ passport = source.asTemplate(); choose = false }) { Text(p.name) }
                        } }
                    }
                }
                PassportTemplates(day,passport,enabled,vm){passport=it}
                PassportVisibility(passport) { passport = it }
                if ("description" !in passport.hidden) Field("Опис", passport.description, 1500) { passport = passport.copy(description = it) }
                Field("Очікуваний результат", passport.result, 1500) { passport = passport.copy(result = it) }
                ProjectChecklist("Критерії завершення", passport.criteria) { passport = passport.copy(criteria = it) }
                ProjectScopeEditor(passport) { passport = it }
                if ("stages" !in passport.hidden) ProjectChecklist("Етапи", passport.stages) { passport = passport.copy(stages = it) }
                if ("budget" !in passport.hidden) Field("Бюджет, ₴", budget, 18) { budget = it }
                Field("Строк · РРРР-ММ-ДД", passport.deadline, 10) { passport = passport.copy(deadline = it) }
                Field("Наступна дія", passport.nextAction, 500) { passport = passport.copy(nextAction = it) }
                Field("Показник результату", passport.metric, 500) { passport = passport.copy(metric = it) }
                if ("resources" !in passport.hidden) Field("Ресурси", passport.resources, 1500) { passport = passport.copy(resources = it) }
                if ("risks" !in passport.hidden) Field("Ризики", passport.risks, 1500) { passport = passport.copy(risks = it) }
                if ("notes" !in passport.hidden) Field("Нотатки", passport.notes, 1500) { passport = passport.copy(notes = it) }
                if ("fields" !in passport.hidden) {
                    passport.fields.forEachIndexed { i, f ->
                        fun change(new: ProjectField) {
                            passport = passport.copy(fields = passport.fields.mapIndexed { j, item -> if (i == j) new else item })
                        }
                        Field("Назва поля", f.label, 60) { change(f.copy(label = it)) }
                        Field("Значення", f.value, 500) { change(f.copy(value = it)) }
                        TextButton({ passport = passport.copy(fields = passport.fields.filterIndexed { j, _ -> i != j }) }) { Text("Прибрати поле") }
                    }
                    TextButton({ passport = passport.copy(fields = passport.fields + ProjectField("")) }, enabled = passport.fields.size < 12) {
                        Text("Додати власне поле")
                    }
                }
                Field("Причина паузи", passport.pauseReason, 500) { passport = passport.copy(pauseReason = it) }
                if (!valid) RhythmNotice("Перевір назву, дати, бюджет та заповнення пунктів.", error = true)
                message?.let { RhythmNotice(it, error = true) }
                if (project.id.isNotEmpty()) {
                    TextButton({ vm.archiveProject(project.id, !archived); close() }, enabled = enabled) {
                        Text(if (archived) "Повернути" else "В архів")
                    }
                    if (archived) TextButton({
                        if (confirmDelete) { vm.deleteProject(project.id); close() } else confirmDelete = true
                    }, enabled = enabled) { Text(if (confirmDelete) "Підтвердити видалення" else "Видалити") }
                }
            }
        },
        confirmButton = {
            RhythmAction("Зберегти", {
                val body = passport.copy(budgetMinor = budgetMinor)
                if (project.id.isEmpty()) vm.createProject(name, body, createId, close)
                else vm.renameProject(project.id, name, body, close)
            }, section = RhythmSection.Plans, enabled = enabled && valid)
        },
        dismissButton = { TextButton(close) { Text("Назад") } },
    )
}

@Composable
private fun ProjectChecklist(label: String, rows: List<ProjectCheckpoint>, update: (List<ProjectCheckpoint>) -> Unit) {
    Text(label, style = MaterialTheme.typography.titleSmall)
    rows.forEachIndexed { index, entry ->
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Checkbox(entry.done, { checked -> update(rows.mapIndexed { i, item -> if (i == index) item.copy(done = checked) else item }) })
            OutlinedTextField(entry.title, { value ->
                update(rows.mapIndexed { i, item -> if (i == index) item.copy(title = value.take(200)) else item })
            }, Modifier.weight(1f), label = { Text("Пункт ${index + 1}") }, singleLine = true)
            TextButton({ update(rows.filterIndexed { i, _ -> i != index }) }) { Text("Прибрати") }
        }
    }
    TextButton({ update(rows + ProjectCheckpoint("")) }, enabled = rows.size < 50) { Text("Додати пункт") }
}

@Composable
private fun AdaptiveDayPanel(vm: LifeViewModel, enabled: Boolean) {
    var expanded by rememberSaveable { mutableStateOf(false) }
    var endTime by rememberSaveable { mutableStateOf("19:00") }
    var busyMinutes by rememberSaveable { mutableStateOf("0") }
    var strategicMinutes by rememberSaveable { mutableStateOf("30") }
    var response by remember { mutableStateOf<ApiResult<AdaptiveDay>?>(null) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    RhythmAction(if (expanded) "Згорнути сценарії дня" else "Розрахувати варіанти дня", { expanded = !expanded },
        section = RhythmSection.Plans, secondary = true)
    if (!expanded) return

    val occupied = busyMinutes.toIntOrNull()?.takeIf { it in 0..1440 }
    val strategic = strategicMinutes.toIntOrNull()?.takeIf { it in 0..1440 }
    val validTime = Regex("(?:[01][0-9]|2[0-3]):[0-5][0-9]").matches(endTime)
    Text("Попередній перегляд. Поточні задачі та їхні строки збережуться.", style = MaterialTheme.typography.bodyMedium)
    Field("Кінець роботи · ГГ:ХХ", endTime, 5) { endTime = it; response = null }
    Field("Перерви й зустрічі, хв", busyMinutes, 4) { busyMinutes = it.filter(Char::isDigit); response = null }
    Field("Час на стратегічні справи, хв", strategicMinutes, 4) { strategicMinutes = it.filter(Char::isDigit); response = null }
    RhythmAction(if (busy) "Розраховую…" else "Показати сценарії", {
        val request = AdaptiveDayRequest(endTime, occupied ?: return@RhythmAction, strategic ?: return@RhythmAction)
        busy = true
        scope.launch {
            try {
                response = vm.adaptiveDay(request) ?: ApiResult.Error("UNAVAILABLE", "Сценарії дня недоступні.")
            } finally { busy = false }
        }
    }, section = RhythmSection.Plans, enabled = enabled && !busy && validTime && occupied != null && strategic != null)
    when (val result = response) {
        is ApiResult.Success -> {
            val preview = result.value
            Text("Доступно ${preview.freeMinutes} хв · на стратегічні справи ${preview.strategicMinutes} хв")
            if (preview.conflict) RhythmNotice("Заданий стратегічний час не вміщується у вільне вікно.", error = false)
            preview.scenarios.forEach { scenario ->
                Text(scenario.label, style = MaterialTheme.typography.titleSmall)
                Text("Стратегічні справи: ${scenario.strategyMinutes} хв · гнучкий час: ${scenario.flexibleMinutes} хв")
            }
        }
        is ApiResult.Error -> RhythmNotice(result.message, error = true)
        null -> Unit
    }
}

@Composable
private fun AimEditor(initial:Aim,day:DayPlan,projects:List<LifeProject>,vm:LifeViewModel,enabled:Boolean,close:()->Unit){
    val base=remember { day }
    var a by remember { mutableStateOf(initial) }
    var target by remember { mutableStateOf(if(a.target>0)a.target.toString() else "") }
    var current by remember { mutableStateOf(if(a.current>0)a.current.toString() else "") }
    var confirm by remember { mutableStateOf(false) }
    fun number(s:String)=s.ifBlank { "0" }.replace(',','.').toDoubleOrNull()?.takeIf { it in 0.0..1e12 }
    val valid=a.title.isNotBlank()&&(a.date.isBlank()||runCatching { LocalDate.parse(a.date) }.isSuccess)&&number(target)!=null&&number(current)!=null
    val body=base.body
    AlertDialog(onDismissRequest=close,title={Text(if(a.kind=="dream")"Мрія" else "Ціль")},text={
        Column(Modifier.verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(6.dp)){
            Field("Назва",a.title){a=a.copy(title=it)}
            Field("Навіщо й що зміниться",a.description,1500){a=a.copy(description=it)}
            Field("До · РРРР-ММ-ДД",a.date,10){a=a.copy(date=it)}
            if(a.kind=="goal"){
                Text("Мрія",fontWeight=FontWeight.Bold)
                body.items.filter { it.kind=="dream" && (!it.archived||it.id==a.parent) }.forEach { d->
                    FilterChip(selected=a.parent==d.id,onClick={a=a.copy(parent=if(a.parent==d.id)"" else d.id)},label={Text(d.title)})
                }
                Text("Проєкти",fontWeight=FontWeight.Bold)
                projects.filter { it.archivedAt==null||it.id in a.projects }.forEach { p->
                    FilterChip(selected=p.id in a.projects,onClick={a=a.copy(projects=if(p.id in a.projects)a.projects-p.id else a.projects+p.id)},label={Text(p.name)})
                }
            }
            Text("Без числової мети прогрес рахується з "+if(a.kind=="goal")"задач проєктів." else "пов’язаних цілей.")
            Field("Мета",target,20){target=it}
            Field("Уже є",current,20){current=it}
            Field("Одиниця виміру",a.unit,20){a=a.copy(unit=it)}
            if(body.items.any { it.id==a.id }){
                FilterChip(selected=a.archived,onClick={a=a.copy(archived=!a.archived)},label={Text("В архіві")})
                TextButton({if(confirm)vm.savePlan(base.revision,body.without(a.id),close) else confirm=true},enabled=enabled){
                    Text(if(confirm)"Видалити? Пов’язані записи лишаться" else "Видалити")
                }
            }
            if(!valid)Text("Вкажи назву, перевір дату й числа.")
        }
    },confirmButton={Button({vm.savePlan(base.revision,body.upsert(a.copy(target=number(target)!!,current=number(current)!!)),close)},enabled=enabled&&valid){Text("Зберегти")}},dismissButton={TextButton(close){Text("Назад")}})
}

@Composable
internal fun BoardEditor(day:DayPlan,vm:LifeViewModel,enabled:Boolean,close:()->Unit){
    val base=remember { day }
    var b by remember { mutableStateOf(day.body.copy(widgets=day.body.phoneWidgets ?: day.body.widgets)) }
    var limit by remember { mutableStateOf(if(b.limit>0)Money.formatMinor(b.limit).substringBefore("₴").trim() else "") }
    var sleep by remember { mutableStateOf(if(b.night==day.date&&b.sleep>0)"%d:%02d".format(b.sleep/60,b.sleep%60) else "") }
    var habit by remember { mutableStateOf("") }
    val minutes=if(sleep.isBlank())0 else if(Regex("([01]?[0-9]|2[0-3]):[0-5][0-9]").matches(sleep))sleep.substringBefore(":").toInt()*60+sleep.substringAfter(":").toInt() else -1
    val cents=Money.parseToMinor(limit.ifBlank { "0" })?.takeIf { it in 0..1000000000000L }
    AlertDialog(onDismissRequest=close,title={Text("Мій день")},text={
        Column(Modifier.verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(8.dp)){
            Field("Звертання, наприклад Вікторе",b.name,45){b=b.copy(name=it)}
            Field("Місто в Україні",b.city,80){b=b.copy(city=it)}
            Text("Для погоди назва міста передається Open-Meteo. Залиш порожнім, щоб вимкнути.")
            Field("Сон цієї ночі · 7:30",sleep,5){sleep=it}
            Field("Ліміт витрат на день, ₴",limit,17){limit=it}
            FilterChip(selected=b.auto,onClick={b=b.copy(auto=!b.auto)},label={Text("Брифінг при першому вході за день")})
            Text("Порядок віджетів",fontWeight=FontWeight.Bold)
            (b.widgets+widgetNames.keys.filter { it !in b.widgets }).forEachIndexed { index,key->
                Row(verticalAlignment=Alignment.CenterVertically){
                    Checkbox(key in b.widgets,{b=b.copy(widgets=if(it)b.widgets+key else b.widgets-key)})
                    Text(widgetNames[key].orEmpty(),Modifier.weight(1f))
                    if(index>0&&key in b.widgets) TextButton({b=b.copy(widgets=b.widgets.toMutableList().apply { add(index-1,removeAt(index)) })}){Text("Вище")}
                }
            }
            Text("Щоденні звички",fontWeight=FontWeight.Bold)
            b.habits.forEach { h->
                Row(verticalAlignment=Alignment.CenterVertically){
                    Text(h.title,Modifier.weight(1f))
                    TextButton({b=b.copy(habits=b.habits-h)}){Text("Прибрати")}
                }
            }
            Field("Нова звичка",habit){habit=it}
            TextButton({b=b.copy(habits=b.habits+Habit(habit));habit=""},enabled=habit.isNotBlank()&&b.habits.size<20){Text("+ Додати")}
            if(minutes<0||cents==null)Text("Перевір ліміт і тривалість сну")
        }
    },confirmButton={Button({
        vm.savePlan(base.revision,b.copy(sleep=minutes,night=base.date,limit=cents!!,
            widgets=base.body.widgets,phoneWidgets=b.widgets),close)
    },enabled=enabled&&minutes>=0&&cents!=null&&habit.isBlank()){Text("Зберегти")}},dismissButton={TextButton(close){Text("Назад")}})
}
