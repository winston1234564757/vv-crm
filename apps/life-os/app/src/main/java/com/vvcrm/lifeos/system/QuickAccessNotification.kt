package com.vvcrm.lifeos.system

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.vvcrm.lifeos.R

internal object QuickAccessNotification {
    private const val CHANNEL = "life_os_quick_access"
    private const val NOTIFICATION_TAG = "LifeOsQuickAccess"
    private const val NOTIFICATION_ID = 1
    private const val PREFERENCES = "life_os_quick_access"
    private const val ENABLED = "enabled"

    fun isEnabled(context: Context): Boolean =
        context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE).getBoolean(ENABLED, false)

    fun setEnabled(context: Context, enabled: Boolean, loggedIn: Boolean) {
        context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE).edit().putBoolean(ENABLED, enabled).apply()
        update(context, loggedIn)
    }

    fun update(context: Context, loggedIn: Boolean) {
        val manager = NotificationManagerCompat.from(context)
        if (!isEnabled(context) || !loggedIn) {
            manager.cancel(NOTIFICATION_TAG, NOTIFICATION_ID)
            return
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) return
        if (!manager.areNotificationsEnabled()) return

        context.getSystemService(NotificationManager::class.java)?.createNotificationChannel(
            NotificationChannel(CHANNEL, "Швидкі дії Life OS", NotificationManager.IMPORTANCE_LOW),
        )
        val builder = NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_life_quick_access)
            .setContentTitle("Швидкі дії Life OS")
            .setContentText("Відкрити форму створення")
            .setOngoing(true)
            .setSilent(true)
            .setOnlyAlertOnce(true)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setContentIntent(LifeShortcutIntents.pending(context, LifeDestination.Capture))
        listOf(LifeDestination.Expense, LifeDestination.Income, LifeDestination.Task).forEach { destination ->
            builder.addAction(
                NotificationCompat.Action.Builder(
                    R.drawable.ic_life_quick_access, destination.title, LifeShortcutIntents.pending(context, destination),
                ).setAuthenticationRequired(true).build(),
            )
        }
        manager.notify(NOTIFICATION_TAG, NOTIFICATION_ID, builder.build())
    }
}
