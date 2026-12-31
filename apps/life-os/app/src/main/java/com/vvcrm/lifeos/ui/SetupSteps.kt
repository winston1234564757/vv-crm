package com.vvcrm.lifeos.ui

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.data.Board

private val setupSteps=listOf(
    Triple("areas","Познач пріоритетні сфери","me"),
    Triple("hours","Налаштуй день і віджети","settings"),
    Triple("goals","Вибери ціль і наступний проєкт","plans"),
    Triple("money","Додай рахунок і потрібні категорії","finance"),
    Triple("work","Запиши контекст роботи й змін","area/shop"),
    Triple("events","Додай фіксовані справи й терміни","tasks"),
    Triple("settings","Вибери потрібні нагадування","settings")
)

@Composable
internal fun SetupSteps(b:Board,enabled:Boolean,go:(String)->Unit,save:(Board)->Unit){
    var open by remember {mutableStateOf(false)}
    val active=setupSteps.find { it.first !in b.setup && it.first !in b.skipped }?.first
    Column(Modifier.padding(horizontal=12.dp)){
        TextButton({open=!open}){Text("Перші кроки · "+b.setup.size+" із 7 · пропущено "+b.skipped.size)}
        if(open){
            Text("Повернись сюди після налаштування та познач крок. Пропущене можна відкрити пізніше.")
            setupSteps.forEach { (id,name,path)->
                HorizontalDivider()
                val prefix=when(id){active->"Далі · ";in b.setup->"✓ ";in b.skipped->"Пропущено · ";else->""}
                TextButton({go(path)}){Text(prefix+name)}
                if(id in b.setup || id in b.skipped)TextButton({
                    save(b.copy(setup=b.setup-id,skipped=b.skipped-id))
                },enabled=enabled){Text("Повернути")}
                else Row {
                    OutlinedButton({save(b.copy(setup=b.setup+id))},enabled=enabled){Text("Готово")}
                    TextButton({save(b.copy(skipped=b.skipped+id))},enabled=enabled){Text("Пропустити")}
                }
            }
        }
    }
}
