package com.vvcrm.lifeos.reminders

import android.app.AlarmManager
import android.app.PendingIntent
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.os.Build
import com.vvcrm.lifeos.data.LifeTask

class ReminderScheduler(private val context: Context) {
    private val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun reschedule(tasks: List<LifeTask>, nowMillis: Long = System.currentTimeMillis()) {
        cancelAll()
        val planned = planTaskReminders(tasks, nowMillis)
        val newIds = HashSet<String>(planned.size)
        planned.forEach { reminder ->
            schedule(reminder)
            newIds.add(reminder.taskId)
        }
        prefs.edit().putStringSet(KEY_SCHEDULED_IDS, newIds).apply()
    }

    fun cancelAll() {
        val savedIds = prefs.getStringSet(KEY_SCHEDULED_IDS, emptySet()).orEmpty()
        savedIds.forEach { taskId ->
            val pendingIntent = buildPendingIntent(taskId, "")
            alarmManager.cancel(pendingIntent)
            pendingIntent.cancel()
        }
        prefs.edit().remove(KEY_SCHEDULED_IDS).apply()
    }

    private fun schedule(reminder: TaskReminder) {
        val pendingIntent = buildPendingIntent(reminder.taskId, reminder.title)
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarmManager.canScheduleExactAlarms()) {
            alarmManager.setExactAndAllowWhileIdle(
                AlarmManager.RTC_WAKEUP,
                reminder.triggerAtMillis,
                pendingIntent,
            )
        } else {
            alarmManager.setAndAllowWhileIdle(
                AlarmManager.RTC_WAKEUP,
                reminder.triggerAtMillis,
                pendingIntent,
            )
        }
    }

    private fun buildPendingIntent(taskId: String, title: String): PendingIntent {
        val intent = Intent(context, ReminderReceiver::class.java).apply {
            putExtra(EXTRA_TASK_ID, taskId)
            putExtra(EXTRA_TITLE, title)
        }
        return PendingIntent.getBroadcast(
            context,
            taskId.hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }

    companion object {
        fun clearVisible(context: Context) {
            val manager = context.getSystemService(NotificationManager::class.java) ?: return
            manager.activeNotifications.filter { it.notification.channelId == CHANNEL_ID }
                .forEach { manager.cancel(it.tag, it.id) }
        }

        const val PREFS_NAME = "life_os_reminders"
        const val KEY_SCHEDULED_IDS = "scheduled_ids"
        const val EXTRA_TASK_ID = "extra_task_id"
        const val EXTRA_TITLE = "extra_title"
        const val EXTRA_OPEN_TASK_ID = "extra_open_task_id"
        const val CHANNEL_ID = "life_os_reminders"
    }
}
