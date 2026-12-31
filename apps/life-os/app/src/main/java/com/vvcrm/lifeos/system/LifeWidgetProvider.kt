package com.vvcrm.lifeos.system

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import com.vvcrm.lifeos.R

internal abstract class LifeWidgetProvider(private val widget: LifeWidget) : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, widgetIds: IntArray) {
        widgetIds.forEach { id -> onAppWidgetOptionsChanged(context, manager, id, manager.getAppWidgetOptions(id)) }
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        manager: AppWidgetManager,
        id: Int,
        options: Bundle,
    ) {
        val width = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH)
        val buttons=if(widget==LifeWidget.Universal)DeviceActions.buttons(context) else null
        val views = RemoteViews(context.packageName, R.layout.life_widget).apply {
            setTextViewText(R.id.life_widget_title, widget.title)
            bind(context, R.id.life_widget_primary, buttons?.get(0)?:widget.primary)
            bind(context, R.id.life_widget_secondary, (buttons?.get(1)?:widget.secondary).takeIf { width >= 180 })
            bind(context, R.id.life_widget_tertiary, (buttons?.get(2)?:widget.tertiary).takeIf { width >= 250 })
        }
        manager.updateAppWidget(id, views)
    }

    private fun RemoteViews.bind(context: Context, id: Int, item: WidgetAction?) {
        setViewVisibility(id, if (item == null) View.GONE else View.VISIBLE)
        if (item == null) return
        setTextViewText(id, item.label)
        setOnClickPendingIntent(id, LifeShortcutIntents.pending(context, item.destination))
    }
}

internal class NextActionWidget : LifeWidgetProvider(LifeWidget.Next)
internal class MoneyWidget : LifeWidgetProvider(LifeWidget.Money)
internal class GoalsWidget : LifeWidgetProvider(LifeWidget.Goals)
internal class CaptureWidget : LifeWidgetProvider(LifeWidget.Capture)
internal class TodayWidget : LifeWidgetProvider(LifeWidget.Today)
internal class StuckWidget : LifeWidgetProvider(LifeWidget.Stuck)
internal class UniversalWidget : LifeWidgetProvider(LifeWidget.Universal)
