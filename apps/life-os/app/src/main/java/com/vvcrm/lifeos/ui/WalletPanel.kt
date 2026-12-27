package com.vvcrm.lifeos.ui

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AccountBalanceWallet
import androidx.compose.material.icons.outlined.CreditCard
import androidx.compose.material.icons.outlined.ChevronRight
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vvcrm.lifeos.LifeUiState
import com.vvcrm.lifeos.LifeViewModel
import com.vvcrm.lifeos.data.*
import com.vvcrm.lifeos.util.Money
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale
import java.util.UUID

private fun money(amount: Long) = Money.formatMinor(amount).replace(",00 ₴", " ₴")
private val blue = Color(0xFF0759EB)
private val violet = Color(0xFF7951E8)
private val white = Color.White
private val curve = RoundedCornerShape(24.dp)

@Composable
private fun Stripe(label:String, value:String, tint:Color = MaterialTheme.colorScheme.onSurface) {
    Row(Modifier.fillMaxWidth().padding(vertical=5.dp), verticalAlignment=Alignment.CenterVertically) {
        Text(label, Modifier.weight(1f), style=MaterialTheme.typography.bodyMedium)
        Text(value, color=tint, fontWeight=FontWeight.Bold, modifier=Modifier.widthIn(max=182.dp))
    }
}

@Composable
private fun Hero(start:Color, end:Color, body:@Composable ColumnScope.()->Unit) {
    CompositionLocalProvider(LocalContentColor provides white) {
        Column(Modifier.fillMaxWidth().clip(curve).background(Brush.linearGradient(listOf(start,end))).padding(18.dp),
            verticalArrangement=Arrangement.spacedBy(7.dp),content=body)
    }
}

@Composable
private fun MoneyHero(w:Wallet, full:Boolean, pick:(String)->Unit) {
    Hero(Color(0xFF102960),blue) {
        Text(if (w.accounts.isEmpty()) "Особисті фінанси" else "На активних рахунках",color=Color(0xFFCBE8FF))
        Text(if (w.accounts.isEmpty()) "З чого починаємо?" else money(w.balance),
            style=MaterialTheme.typography.headlineMedium,fontWeight=FontWeight.Bold)
        if (w.accounts.isEmpty()) {
            Text("Додай картку або готівку з фактичним залишком. Його не зарахуємо до доходу.",style=MaterialTheme.typography.bodyMedium)
            Button({pick("account")}, colors=ButtonDefaults.buttonColors(containerColor=white,contentColor=blue)) { Text("+ Перший рахунок") }
        } else {
            Text("Витрати за 7 днів", style=MaterialTheme.typography.labelLarge)
            val high = w.week.maxOrNull()?.coerceAtLeast(1L) ?: 1L
            val day = LocalDate.parse(w.date)
            val fmt = DateTimeFormatter.ofPattern("EE",Locale.forLanguageTag("uk-UA"))
            Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                w.week.forEachIndexed { i, sum ->
                    Column(Modifier.weight(1f), horizontalAlignment=Alignment.CenterHorizontally) {
                        Box(Modifier.fillMaxWidth().height(48.dp),contentAlignment=Alignment.BottomCenter) {
                            Box(Modifier.fillMaxWidth().height((3+45f*sum/high).dp).clip(RoundedCornerShape(6.dp))
                                .background(if (sum == 0L) white.copy(.3f) else if (i==6) Color(0xFF65F3D1) else Color(0xFF96CFFF)))
                        }
                        Text(day.minusDays((6-i).toLong()).format(fmt),fontSize=12.sp)
                    }
                }
            }
            Text("Сьогодні  " + money(w.week.lastOrNull() ?: 0),fontWeight=FontWeight.SemiBold)
            if (full) {
                HorizontalDivider(color=white.copy(.2f))
                Stripe("Доходи за місяць",money(w.income),Color(0xFF88FFDC))
                Stripe("Витрати за місяць",money(w.expense),white)
            }
            Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                Button({pick("expense")},Modifier.weight(1f).heightIn(min=48.dp),
                    colors=ButtonDefaults.buttonColors(containerColor=white,contentColor=blue),contentPadding=PaddingValues(6.dp)) {Text("− Витрата")}
                Button({pick("income")},Modifier.weight(1f).heightIn(min=48.dp),
                    colors=ButtonDefaults.buttonColors(containerColor=white.copy(.18f),contentColor=white),contentPadding=PaddingValues(6.dp)) {Text("+ Дохід")}
            }
        }
    }
}

@Composable
private fun DebtHero(w:Wallet, full:Boolean, open:()->Unit) {
    Hero(Color(0xFF372267),violet) {
        Text("Мої борги",color=Color(0xFFE1D9FF))
        if (w.principal > 0) {
            Text(money(w.owed),style=MaterialTheme.typography.headlineMedium,fontWeight=FontWeight.Bold)
            val progress = (1.0 - w.owed.toDouble()/w.principal).toFloat().coerceIn(0f,1f)
            LinearProgressIndicator(progress={progress},modifier=Modifier.fillMaxWidth().height(8.dp).clip(curve),
                color=Color(0xFF7CFFD9),trackColor=white.copy(.2f))
            Text("Погашено ${(100*progress).toInt()}%  ·  з ${money(w.principal)}",style=MaterialTheme.typography.bodyMedium)
        } else Text("Додай борг, щоб бачити залишок і прогрес погашення.")
        Button(open, colors=ButtonDefaults.buttonColors(containerColor=white,contentColor=Color(0xFF5031A7))) {
            Text(if (full || w.principal==0L) "+ Додати борг" else "До боргів  →")
        }
    }
}

@Composable
private fun DayMoney(w:Wallet, navigate:(String)->Unit, pick:(String)->Unit) {
    val palette=MaterialTheme.colorScheme
    Surface(shape=RoundedCornerShape(22.dp),color=palette.surface) {
        Column(Modifier.fillMaxWidth().padding(horizontal=16.dp,vertical=8.dp)) {
            @Composable fun Line(icon:androidx.compose.ui.graphics.vector.ImageVector,label:String,detail:String,
                                 tint:Color,action:()->Unit) {
                Row(Modifier.fillMaxWidth().clickable(onClick=action).heightIn(min=64.dp).padding(vertical=8.dp),
                    verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(12.dp)) {
                    Box(Modifier.size(40.dp).clip(RoundedCornerShape(14.dp)).background(tint.copy(alpha=.11f)),contentAlignment=Alignment.Center) {
                        Icon(icon,null,tint=tint,modifier=Modifier.size(21.dp))
                    }
                    Column(Modifier.weight(1f)) {
                        Text(label,style=MaterialTheme.typography.labelLarge,color=palette.onSurfaceVariant)
                        Text(detail,fontWeight=FontWeight.SemiBold,style=MaterialTheme.typography.titleMedium,
                            color=palette.onSurface)
                    }
                    Icon(Icons.Outlined.ChevronRight,null,tint=palette.outline)
                }
            }
            Line(Icons.Outlined.AccountBalanceWallet,"Особисті фінанси",
                if(w.accounts.isEmpty()) "Додати рахунок" else money(w.balance),palette.primary) {
                if(w.accounts.isEmpty()) pick("account") else navigate("finance")
            }
            if(w.accounts.isNotEmpty()) {
                Row(Modifier.fillMaxWidth().padding(bottom=8.dp),horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                    FilledTonalButton({pick("expense")},Modifier.weight(1f).heightIn(min=48.dp),contentPadding=PaddingValues(6.dp)){Text("− Витрата")}
                    FilledTonalButton({pick("income")},Modifier.weight(1f).heightIn(min=48.dp),contentPadding=PaddingValues(6.dp)){Text("+ Дохід")}
                }
            }
            HorizontalDivider(color=palette.outlineVariant)
            Line(Icons.Outlined.CreditCard,"Мої борги",when {
                w.debts.isEmpty() -> "Додати борг"
                w.principal==0L -> "Переглянути позики"
                w.owed==0L -> "Погашено"
                else -> money(w.owed)
            },if(palette.surface==white) Color(0xFF6446DB) else Color(0xFFBBABFF)) {
                if(w.debts.isEmpty()) pick("debt") else navigate("debts")
            }
            if (w.principal>0 && w.owed>0) {
                LinearProgressIndicator(progress={1f-w.owed.toFloat()/w.principal},
                    modifier=Modifier.fillMaxWidth().padding(bottom=10.dp).height(6.dp).clip(curve),
                    color=violet,trackColor=palette.primaryContainer)
            }
        }
    }
}

@Composable
internal fun WalletPanel(state:LifeUiState, vm:LifeViewModel, mode:String, navigate:(String)->Unit = {}) {
    var sheet by rememberSaveable { mutableStateOf("") }
    var debtId by rememberSaveable { mutableStateOf("") }
    var undo by rememberSaveable { mutableStateOf<String?>(null) }
    val w = state.wallet
    val home = mode=="today"
    val base = if (home) Modifier.fillMaxWidth() else Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp)
    Column(base,verticalArrangement=Arrangement.spacedBy(12.dp)) {
        if (state.offline || w==null) {
            if (state.walletBusy || state.loading) LinearProgressIndicator(Modifier.fillMaxWidth())
            else OutlinedButton({vm.refreshData()}) { Text(if (state.offline) "Фінанси офлайн · Оновити" else "Завантажити фінанси") }
            state.walletError?.let { Text(it) }
            return@Column
        }
        if (home) DayTiles(state,vm,navigate){sheet=it}
        else if (mode=="finance") {
            MoneyHero(w,true) { sheet=it }
            if (w.accounts.isNotEmpty()) {
                Text("Рахунки",style=MaterialTheme.typography.titleLarge,fontWeight=FontWeight.Bold)
                w.accounts.forEach { Stripe(it.name,money(it.balance)) }
                OutlinedButton({sheet="account"}) {Text("+ Рахунок")}
                Text("Останні операції",style=MaterialTheme.typography.titleLarge,fontWeight=FontWeight.Bold)
                if (w.recent.isEmpty()) Text("Тут з’являться твої надходження й витрати.")
                w.recent.forEach {
                    val sign = when(it.kind) { "income" -> "+"; "expense" -> "−"; else -> "↔ " }
                    Stripe(it.label,sign+money(it.amount),when(it.kind) {
                        "income" -> Color(0xFF079F77)
                        "expense" -> MaterialTheme.colorScheme.error
                        else -> MaterialTheme.colorScheme.primary
                    })
                    Text(it.day.takeLast(5).split("-").reversed().joinToString(".")+"  ·  "+it.account,style=MaterialTheme.typography.bodySmall)
                    HorizontalDivider()
                }
            }
        } else {
            DebtHero(w,true) { sheet="debt" }
            if (w.accounts.isEmpty() && w.debts.isNotEmpty()) {
                OutlinedButton({sheet="account"}) { Text("+ Рахунок для платежів") }
            }
            w.debts.forEach { d ->
                Card(shape=curve) {
                    Column(Modifier.padding(16.dp),verticalArrangement=Arrangement.spacedBy(5.dp)) {
                        Text(if(d.direction=="owe") "Я винен" else "Мені винні",style=MaterialTheme.typography.labelMedium)
                        Stripe(d.name,money(d.remaining))
                        LinearProgressIndicator(progress={1f-d.remaining.toFloat()/d.principal.coerceAtLeast(1)}, modifier=Modifier.fillMaxWidth())
                        Text("Початкова сума  "+money(d.principal))
                        d.minimum?.let { Text("Мінімальний платіж  "+money(it)) }
                        d.due?.let { Text("Погасити до  "+it.split("-").reversed().joinToString(".")) }
                        d.rate?.let { Text("Річна ставка  "+(it/100.0)+"%") }
                        if (d.remaining>0) {
                            d.monthly?.takeIf { it>0 }?.let { charge ->
                                Text("Орієнтовно за місяць  "+money(charge))
                                if ((d.minimum?:0)<=charge) Text("За такого внеску тіло не зменшується. Перевір річну ставку й суму платежу.",color=MaterialTheme.colorScheme.error)
                            }
                            TextButton({debtId=d.id;sheet="terms"}) {Text("Змінити умови")}
                            d.interest?.let { Text("Нараховано до сьогодні  "+money(it),fontWeight=FontWeight.SemiBold) }
                            if(d.interest==null) Text("Онови дані або перевір дату початку боргу.")
                            Button({debtId=d.id;sheet="payment"},enabled=w.accounts.isNotEmpty() && d.interest!=null) {
                                Text(if(d.direction=="owe") "Погасити з рахунку" else "Отримати повернення")
                            }
                        }
                        else Text("Погашено",fontWeight=FontWeight.Bold)
                        d.lastPayment?.let { last ->
                            TextButton({undo=last},enabled=!state.saving && !state.walletBusy && !state.loading) {
                                Text("Скасувати останній платіж")
                            }
                        }
                    }
                }
            }
        }
        if (!home) {
            TextButton({vm.refreshWallet()},enabled=!state.walletBusy && !state.saving){Text("Оновити дані")}
            Spacer(Modifier.height(72.dp))
        }
    }
    w?.debts?.firstOrNull { undo!=null && it.lastPayment==undo }?.let { debt ->
        AlertDialog(onDismissRequest={undo=null},title={Text("Скасувати платіж?")},
            text={Text("Борг «"+debt.name+"» і пов’язаний рахунок повернуться до стану перед останнім платежем.")},
            dismissButton={TextButton({undo=null}){Text("Залишити")}},
            confirmButton={TextButton({undo?.let(vm::undoPayment);undo=null}){Text("Скасувати платіж")}})
    }
    if (sheet.isNotEmpty() && w!=null) key(sheet,debtId) {
        if(sheet=="terms") w.debts.find { it.id==debtId }?.let { TermsEditor(it,w,state,vm){sheet=""} }
        else WalletEditor(w,sheet,w.debts.find { it.id==debtId },state,vm){sheet=""}
    }
}

@Composable
private fun ChoiceRow(items:List<String>, selected:String, change:(String)->Unit) {
    Row(Modifier.horizontalScroll(rememberScrollState()),horizontalArrangement=Arrangement.spacedBy(7.dp)) {
        items.forEach { label -> FilterChip(selected==label,{change(label)},label={Text(label)}) }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun WalletEditor(w:Wallet, kind:String, debt:Obligation?, state:LifeUiState, vm:LifeViewModel, close:()->Unit) {
    val id = rememberSaveable { UUID.randomUUID().toString() }
    val catId = rememberSaveable { UUID.randomUUID().toString() }
    var amount by rememberSaveable { mutableStateOf("") }
    var cash by rememberSaveable { mutableStateOf(w.accounts.any { it.name=="Моно" }) }
    var name by rememberSaveable { mutableStateOf(if(kind=="account") (if(cash) "Готівка" else "Моно") else "") }
    var acc by rememberSaveable { mutableStateOf(if (kind=="payment" && w.accounts.size>1) "" else w.accounts.firstOrNull()?.id.orEmpty()) }
    val existing = w.categories.filter { it.kind==kind }
    val defaults = if(kind=="income") listOf("Виплата з магазину","Інші доходи")
        else listOf("Продукти","Кава","Транспорт","Дім","Авто","Здоров’я","Інше")
    var category by rememberSaveable { mutableStateOf("") }
    var custom by rememberSaveable { mutableStateOf("") }
    var note by rememberSaveable { mutableStateOf("") }
    var rate by rememberSaveable { mutableStateOf("") }
    var minimum by rememberSaveable { mutableStateOf("") }
    var due by rememberSaveable { mutableStateOf("") }
    var start by rememberSaveable { mutableStateOf(w.date) }
    var direction by rememberSaveable { mutableStateOf("Я винен") }
    var manual by rememberSaveable { mutableStateOf("") }
    var fee by rememberSaveable { mutableStateOf("") }
    val transaction = kind=="expense" || kind=="income"
    val cat = (if(category=="Своя…") custom else category).trim()
    val known = existing.find { it.name.equals(cat,ignoreCase=true) }
    val draft = WalletDraft(kind,id,amount,name,acc,if(cat.isBlank()) "" else known?.id ?: catId,cash,rate,
        debt?.remaining ?: 0,due,minimum,note,if(direction=="Я винен") "owe" else "owed_to_me",fee,manual,debt?.interest,start)
    val enabled = draft.payload(w.date)!=null && !state.saving && !state.walletBusy && !state.loading && !state.offline &&
        ((!transaction && kind!="payment") || w.accounts.any { it.id==acc })
    val decimal = KeyboardOptions(keyboardType=KeyboardType.Decimal)
    val modal = rememberModalBottomSheetState(skipPartiallyExpanded=true)
    ModalBottomSheet(onDismissRequest={ if(!state.saving) close() },sheetState=modal) {
        Column(Modifier.fillMaxWidth().imePadding().verticalScroll(rememberScrollState()).padding(horizontal=20.dp),
            verticalArrangement=Arrangement.spacedBy(10.dp)) {
            Text(when(kind) {
                "account" -> "Новий рахунок"
                "debt" -> "Записати борг"
                "payment" -> "Погашення · "+debt?.name.orEmpty()
                "expense" -> "Витрата"
                else -> "Надходження"
            }, style=MaterialTheme.typography.headlineSmall,fontWeight=FontWeight.Bold)
            if(kind=="account") {
                ChoiceRow(listOf("Картка","Готівка"),if(cash) "Готівка" else "Картка") {
                    cash=it=="Готівка"
                    if (name in listOf("Моно","Готівка")) name=if(cash) "Готівка" else "Моно"
                }
            }
            if(kind=="debt") ChoiceRow(listOf("Я винен","Мені винні"),direction){direction=it}
            if(kind=="account" || kind=="debt") OutlinedTextField(name,{name=it.take(120)},Modifier.fillMaxWidth(),
                label={Text(if(kind=="debt") "Людина або організація" else "Назва рахунку")},singleLine=true)
            if(kind=="payment" && debt!=null) {
                Text(if(debt.direction=="owe") "Списати з рахунку" else "Зарахувати на рахунок",fontWeight=FontWeight.SemiBold)
                w.accounts.forEach { a ->
                    Row(Modifier.fillMaxWidth().clickable { acc=a.id }.heightIn(min=48.dp),verticalAlignment=Alignment.CenterVertically) {
                        RadioButton(acc==a.id,{acc=a.id})
                        Box(Modifier.weight(1f)) { Stripe(a.name,money(a.balance)) }
                    }
                }
                Text("Тіло боргу  ·  "+money(debt.remaining),fontWeight=FontWeight.Bold)
                Text("Відсотки за ${debt.days ?: 0} дн. з урахуванням несплачених  ·  "+money(debt.interest ?: 0),
                     style=MaterialTheme.typography.bodyMedium)
                Text("Річна ставка × дні / 365. Якщо кредитор нарахував іншу суму, вкажи її нижче.",style=MaterialTheme.typography.bodySmall)
            }
            OutlinedTextField(amount,{amount=it.take(17)},Modifier.fillMaxWidth(),label={Text(
                when(kind) {"account" -> "Початковий залишок, ₴"; "debt" -> "Початкове тіло, ₴"; "payment" -> "Увесь платіж із комісією, ₴";else -> "Сума, ₴"})},
                textStyle=MaterialTheme.typography.headlineSmall,keyboardOptions=decimal,singleLine=true)
            if(kind=="payment" && debt!=null) {
                OutlinedTextField(manual,{manual=it.take(17)},Modifier.fillMaxWidth(),label={Text("Нараховано фактично, ₴")},
                    placeholder={Text("Автоматично")},singleLine=true,keyboardOptions=decimal)
                OutlinedTextField(fee,{fee=it.take(17)},Modifier.fillMaxWidth(),label={Text("Комісія в сумі платежу, ₴")},
                    placeholder={Text("0")},singleLine=true,keyboardOptions=decimal)
                val pieces=draft.split()
                if (pieces!=null) {
                    Surface(shape=RoundedCornerShape(18.dp),color=MaterialTheme.colorScheme.primaryContainer) {
                        Column(Modifier.padding(14.dp)) {
                            Stripe("У тіло боргу",money(pieces.principal))
                            Stripe("Відсотки",money(pieces.interest))
                            Stripe("Комісія",money(pieces.fee))
                            HorizontalDivider()
                            Stripe("Залишок тіла",money(debt.remaining-pieces.principal))
                            if(pieces.carry>0) Stripe("Несплачені відсотки",money(pieces.carry))
                            w.accounts.find { it.id==acc }?.let { a ->
                                val value=pieces.principal+pieces.interest+pieces.fee
                                val next=a.balance+if(debt.direction=="owe") -value else value
                                Stripe(a.name+" після платежу",money(next))
                                if(next<0) Text("Увага, залишок стане від’ємним.",color=MaterialTheme.colorScheme.error)
                            }
                        }
                    }
                } else if(amount.isNotBlank()) Text("Перевір суму. Комісія має бути меншою за платіж, а погашення тіла — не більшим за борг.",color=MaterialTheme.colorScheme.error)
            }
            if(transaction) {
                Text("Рахунок",fontWeight=FontWeight.Bold)
                Row(Modifier.horizontalScroll(rememberScrollState()),horizontalArrangement=Arrangement.spacedBy(6.dp)) {
                    w.accounts.forEach { a -> FilterChip(acc==a.id,{acc=a.id},label={Text(a.name+" · "+money(a.balance))}) }
                }
                Text("Категорія",fontWeight=FontWeight.Bold)
                ChoiceRow((existing.map {it.name}+defaults+"Своя…").distinct(),category){category=it}
                if (category=="Своя…") OutlinedTextField(custom,{custom=it.take(120)},Modifier.fillMaxWidth(),
                    label={Text("Назва категорії")},singleLine=true)
                if (cat.isNotBlank() && known==null) Text("Разом із записом створиться категорія «$cat».",style=MaterialTheme.typography.bodySmall)
                OutlinedTextField(note,{note=it.take(500)},Modifier.fillMaxWidth(),label={Text("Нотатка · необов’язково")},singleLine=true)
            }
            if(kind=="debt") {
                OutlinedTextField(start,{start=it.take(10)},Modifier.fillMaxWidth(),label={Text("Початок нарахування · РРРР-ММ-ДД")},singleLine=true)
                Text("Для наявного боргу вкажи дату, на яку відомий залишок тіла. Додаткові поля нижче необов’язкові.",style=MaterialTheme.typography.bodySmall)
                OutlinedTextField(rate,{rate=it.take(7)},Modifier.fillMaxWidth(),label={Text("Річна ставка, %")},keyboardOptions=decimal,singleLine=true)
                OutlinedTextField(minimum,{minimum=it.take(17)},Modifier.fillMaxWidth(),label={Text("Мінімальний платіж, ₴")},keyboardOptions=decimal,singleLine=true)
                OutlinedTextField(due,{due=it.take(10)},Modifier.fillMaxWidth(),label={Text("Погасити до · РРРР-ММ-ДД")},singleLine=true)
            }
            if(kind!="payment" && amount.isNotBlank() && !enabled && !state.saving && (!transaction || cat.isNotEmpty())) Text(
                "Перевір суму, назву й додаткові поля.",color=MaterialTheme.colorScheme.error)
            if(state.actionMessage!=null) Text(state.actionMessage)
            Button({
                vm.recordMoney(draft,if(transaction && known==null) cat else null,debt?.id,close)
            },Modifier.fillMaxWidth().heightIn(min=52.dp),enabled=enabled) {
                Text(if (state.saving) "Зберігаю…" else (if(kind=="payment") (if(debt?.direction=="owe") "Списати  ·  " else "Зарахувати  ·  ") else "Підтвердити  ·  ")+money(Money.parseToMinor(amount)?.coerceIn(0,9_007_199_254_740_991L) ?: 0))
            }
            Spacer(Modifier.height(24.dp))
        }
    }
}

@Composable
private fun TermsEditor(d:Obligation,w:Wallet,state:LifeUiState,vm:LifeViewModel,close:()->Unit) {
    var rate by rememberSaveable { mutableStateOf(d.rate?.let { (it/100.0).toString() }.orEmpty()) }
    var minimum by rememberSaveable { mutableStateOf(d.minimum?.let { Money.formatMinor(it).substringBefore("₴").trim() }.orEmpty()) }
    var day by rememberSaveable { mutableStateOf(d.paymentDay?.toString().orEmpty()) }
    var due by rememberSaveable { mutableStateOf(d.due.orEmpty()) }
    val draft=WalletDraft("terms",d.id,"",rate=rate,minimum=minimum,due=due,payDay=day)
    val keyboard=KeyboardOptions(keyboardType=KeyboardType.Decimal)
    AlertDialog(onDismissRequest=close,title={Text(d.name)},text={
        Column(Modifier.verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(10.dp)) {
            Text("Нова ставка діятиме з останнього платежу або від початку боргу. Записані платежі збережуться.")
            OutlinedTextField(rate,{rate=it},label={Text("Річна ставка, %")},keyboardOptions=keyboard,singleLine=true)
            OutlinedTextField(minimum,{minimum=it},label={Text("Мінімум, ₴")},keyboardOptions=keyboard,singleLine=true)
            OutlinedTextField(day,{day=it},label={Text("День платежу (1–31)")},keyboardOptions=keyboard,singleLine=true)
            OutlinedTextField(due,{due=it},label={Text("Погасити до · РРРР-ММ-ДД")},singleLine=true)
            if(draft.payload(w.date)==null) Text("Перевір суму, ставку, день та дату",color=MaterialTheme.colorScheme.error)
            state.actionMessage?.let { Text(it) }
        }
    },confirmButton={Button({vm.recordMoney(draft,null,d.id,close)},enabled=!state.saving && draft.payload(w.date)!=null){Text("Зберегти")}},
      dismissButton={TextButton(close){Text("Скасувати")}})
}
