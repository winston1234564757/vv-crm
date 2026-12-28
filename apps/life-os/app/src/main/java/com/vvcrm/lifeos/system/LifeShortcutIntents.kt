package com.vvcrm.lifeos.system

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.graphics.drawable.Icon
import com.vvcrm.lifeos.MainActivity
import com.vvcrm.lifeos.R

internal object LifeShortcutIntents {
    fun intent(context: Context, destination: LifeDestination) = Intent(context, MainActivity::class.java).apply {
        action = action(destination)
        flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }

    fun pending(context: Context, destination: LifeDestination): PendingIntent =
        PendingIntent.getActivity(context, 0, intent(context, destination), PendingIntent.FLAG_IMMUTABLE)

    fun destination(intent: Intent?): LifeDestination? = parseAction(intent?.action)

    fun parseAction(action: String?): LifeDestination? = destinationByAction[action]

    fun installLauncherShortcuts(context: Context) {
        val manager = context.getSystemService(ShortcutManager::class.java) ?: return
        if (manager.isRateLimitingActive) return
        val icon = Icon.createWithResource(context, R.mipmap.ic_launcher)
        val capacity = manager.maxShortcutCountPerActivity
        val shortcuts = listOf(LifeDestination.Expense, LifeDestination.Income, LifeDestination.Task)
            .take(capacity)
            .map { destination ->
                ShortcutInfo.Builder(context, action(destination))
                    .setShortLabel(destination.title)
                    .setIcon(icon)
                    .setIntent(intent(context, destination))
                    .build()
            }
        manager.dynamicShortcuts = shortcuts
    }

    fun removeLauncherShortcuts(context: Context) {
        context.getSystemService(ShortcutManager::class.java)?.removeAllDynamicShortcuts()
    }

    fun action(destination: LifeDestination): String = "com.vvcrm.lifeos.open." + destination.name
    private val destinationByAction = LifeDestination.entries.associateBy(::action)
}
