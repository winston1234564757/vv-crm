package com.vvcrm.lifeos.ui

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.LifeViewModel
import com.vvcrm.lifeos.data.PendingPayout
import com.vvcrm.lifeos.data.Wallet
import com.vvcrm.lifeos.network.ApiResult
import com.vvcrm.lifeos.util.Money

@Composable
internal fun PayoutsPanel(wallet:Wallet,owner:String,enabled:Boolean,vm:LifeViewModel) {
    var open by remember(owner){mutableStateOf(false)}
    TextButton({open=!open},enabled=enabled||open){Text(if(open)"Сховати виплати" else "Виплати з CRM")}
    if(!open)return
    if(!enabled){
        Text("Для перевірки виплат потрібні актуальні дані.")
        return
    }
    var refresh by remember {mutableIntStateOf(0)}
    var payouts by remember {mutableStateOf<List<PendingPayout>?>(null)}
    var error by remember {mutableStateOf(false)}
    LaunchedEffect(owner,refresh) {
        error=false
        payouts=null
        val result=vm.pendingPayouts()
        payouts=(result as? ApiResult.Success)?.value
        error=payouts==null
    }
    val accounts=wallet.accounts.associate { it.id to it.name }
    val categories=wallet.categories.filter { it.kind=="income" }.associate { it.id to it.name }
    Text("Лише твої виплати, позначені в CRM. Додай до доходу після фактичного отримання.")
    when{
        error->TextButton({refresh++}){Text("Не вдалося завантажити. Повторити")}
        payouts==null->LinearProgressIndicator(Modifier.fillMaxWidth())
        payouts.isNullOrEmpty()->Text("Виплат для підтвердження немає.")
        accounts.isEmpty() || categories.isEmpty()->Text("Потрібен активний рахунок та категорія доходу.")
        else->payouts.orEmpty().forEach { payout->
            key(payout.id){
                var account by remember {mutableStateOf("")}
                var category by remember {mutableStateOf("")}
                var confirm by remember {mutableStateOf(false)}
                Column(verticalArrangement=Arrangement.spacedBy(6.dp)){
                    HorizontalDivider()
                    Text(payout.date.split("-").reversed().joinToString(".")+" · "+Money.formatMinor(payout.amount),
                        style=MaterialTheme.typography.titleMedium)
                    JournalChoice("Рахунок",mapOf("" to "Обери рахунок")+accounts,account){account=it}
                    JournalChoice("Дохід",mapOf("" to "Обери категорію")+categories,category){category=it}
                    Button({confirm=true},enabled=account in accounts && category in categories){Text("Підтвердити отримання")}
                    if(confirm)AlertDialog(onDismissRequest={confirm=false},title={Text("Гроші вже отримано?")},
                        text={Text(Money.formatMinor(payout.amount)+" · "+accounts[account]+" · "+categories[category])},
                        dismissButton={TextButton({confirm=false}){Text("Скасувати")}},
                        confirmButton={Button({
                            confirm=false
                            vm.receivePayout(payout,account,category){refresh++}
                        },enabled=account in accounts && category in categories){Text("Записати дохід")}})
                }
            }
        }
    }
}
