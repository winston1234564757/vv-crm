package com.vvcrm.lifeos.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import com.vvcrm.lifeos.LifeViewModel
import com.vvcrm.lifeos.data.Pocket
import com.vvcrm.lifeos.util.Money
import java.util.UUID

@Composable
internal fun CashReconciliation(account:Pocket, enabled:Boolean, vm:LifeViewModel) {
    var open by remember(account.id) { mutableStateOf(false) }
    var input by remember(account.id,account.balance) { mutableStateOf("") }
    val key=remember(input,account.id,account.balance) { UUID.randomUUID().toString() }
    TextButton({open=!open},enabled=enabled) { Text(if(open)"Згорнути звірку" else "Звірити готівку") }
    if(!open) return
    OutlinedTextField(input,{input=it.take(17)},Modifier.fillMaxWidth(),singleLine=true,enabled=enabled,
        keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Decimal),label={Text("Фактично на руках, ₴")})
    val actual=Money.parseToMinor(input)?.takeIf { it in 0L..9_007_199_254_740_991L }
    if(actual==null) {
        if(input.isNotBlank()) Text("Перевір суму")
        return
    }
    val diff=actual-account.balance
    if(diff==0L) {
        Text("Баланс збігається")
        return
    }
    Text(if(diff>0) "Надлишок · "+Money.formatMinor(diff)+". Перевір пропущені операції. Коригування не збільшить дохід."
        else "Нестача · "+Money.formatMinor(-diff)+". Буде створено одну витрату «Невраховані витрати».")
    Button({vm.reconcileCash(key,account,actual){input="";open=false}},enabled=enabled) {
        Text(if(diff>0)"Підтвердити коригування" else "Записати нестачу")
    }
}
