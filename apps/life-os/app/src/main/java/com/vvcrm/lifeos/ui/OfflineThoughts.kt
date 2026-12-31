package com.vvcrm.lifeos.ui

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.LifeUiState
import com.vvcrm.lifeos.LifeViewModel
import com.vvcrm.lifeos.data.PendingThought
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.ZoneId
import java.util.UUID

@Composable
internal fun OfflineThoughts(state:LifeUiState,vm:LifeViewModel){
    val email=state.session?.email?:return
    val scope=rememberCoroutineScope()
    var text by remember(email){mutableStateOf("")}
    var issue by remember(email){mutableStateOf("")}
    var busy by remember(email){mutableStateOf(false)}
    var queue by remember(email){mutableStateOf(emptyList<PendingThought>())}
    var discard by remember(email){mutableStateOf("")}
    suspend fun sync(){
        busy=true;issue=""
        try{
            queue=vm.inboxQueue()
            if(queue.isNotEmpty()&&!state.offline){vm.flushInbox();queue=vm.inboxQueue()}
        }catch(_:Exception){issue="Не вдалося прочитати чергу. Спробуй ще раз."}
        finally{busy=false}
    }
    LaunchedEffect(email,state.offline){sync()}
    if(!state.offline && text.isBlank() && queue.isEmpty() && issue.isEmpty())return
    Column(Modifier.fillMaxWidth().padding(16.dp),verticalArrangement=Arrangement.spacedBy(6.dp)){
        Text("Думки на пристрої · "+queue.size,style=MaterialTheme.typography.titleMedium)
        if(state.offline||text.isNotBlank()){
            OutlinedTextField(text,{text=it.take(140)},Modifier.fillMaxWidth(),label={Text("Швидка думка")},enabled=!busy)
            LocalDictation(false,!busy){text=it.take(140)}
            Button({
                scope.launch{
                    busy=true
                    try{
                        val zone=state.bootstrap?.settings?.timezone?:"Europe/Kyiv"
                        val row=PendingThought(UUID.randomUUID().toString(),LocalDate.now(ZoneId.of(zone)).toString(),text.trim())
                        queue=vm.inboxQueue(add=row)
                        text=""
                        sync()
                    }catch(_:Exception){issue="Не вдалося зберегти чернетку."}
                    finally{busy=false}
                }
            },enabled=!busy&&text.isNotBlank()&&queue.size<50){Text("До зашифрованої черги")}
        }
        if(issue.isNotBlank())Text(issue)
        if(!state.offline)TextButton({scope.launch{sync()}},enabled=!busy){Text("Повторити синхронізацію")}
        queue.take(3).forEach{row->
            Text(row.title)
            TextButton({
                if(discard!=row.id)discard=row.id
                else scope.launch{
                    runCatching { queue=vm.inboxQueue(remove=row.id) }.onFailure { issue="Не вдалося змінити чергу." }
                    discard=""
                }
            },enabled=!busy){Text(if(discard==row.id)"Підтверджую видалення" else "Прибрати з черги")}
        }
    }
}
