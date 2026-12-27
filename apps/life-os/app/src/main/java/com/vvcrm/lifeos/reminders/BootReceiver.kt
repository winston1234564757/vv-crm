package com.vvcrm.lifeos.reminders

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.vvcrm.lifeos.data.DataEnvelope
import com.vvcrm.lifeos.data.LifeStorage
import com.vvcrm.lifeos.data.LifeTasksResponse
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json

class BootReceiver : BroadcastReceiver() {
    private val json = Json { ignoreUnknownKeys = true; isLenient = true; explicitNulls = false }

    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action
        if (action != Intent.ACTION_BOOT_COMPLETED && action != Intent.ACTION_MY_PACKAGE_REPLACED) {
            return
        }
        val pendingResult = goAsync()
        val appContext = context.applicationContext
        CoroutineScope(Dispatchers.IO).launch {
            try {
                val cached = LifeStorage(appContext).loadTasks() ?: return@launch
                val response = runCatching {
                    json.decodeFromString<DataEnvelope<LifeTasksResponse>>(cached.raw).data
                }.getOrElse {
                    runCatching { json.decodeFromString<LifeTasksResponse>(cached.raw) }.getOrNull()
                } ?: return@launch
                ReminderScheduler(appContext).reschedule(response.tasks)
            } finally {
                pendingResult.finish()
            }
        }
    }
}
