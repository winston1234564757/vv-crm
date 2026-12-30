package com.vvcrm.lifeos.system

internal enum class LifeDestination(val title: String) {
    Today("Сьогодні"),
    NextAction("Наступна дія"),
    Finance("Гроші сьогодні"),
    Budget("План бюджету"),
    Plans("Мої цілі"),
    Capture("Швидке створення"),
    Stuck("Я застряг"),
    Expense("Витрата"),
    Income("Дохід"),
    Task("Задача");
}

internal fun LifeDestination.isRestrictedCapture(): Boolean = when (this) {
    LifeDestination.Expense, LifeDestination.Income, LifeDestination.Task, LifeDestination.Capture -> true
    else -> false
}

internal data class SystemNavigationRequest(val destination: LifeDestination, val requestNumber: Long)

internal data class WidgetAction(val label: String, val destination: LifeDestination)

internal enum class LifeWidget(
    val title: String,
    val primary: WidgetAction,
    val secondary: WidgetAction? = null,
    val tertiary: WidgetAction? = null,
) {
    Next("Наступна дія", WidgetAction("Відкрити", LifeDestination.NextAction)),
    Money("Гроші сьогодні", WidgetAction("Показник", LifeDestination.Budget), WidgetAction("Витрата", LifeDestination.Expense)),
    Goals("Мої цілі", WidgetAction("Цілі", LifeDestination.Plans)),
    Capture("Швидке створення", WidgetAction("Додати", LifeDestination.Capture), WidgetAction("Задача", LifeDestination.Task)),
    Today("Мій день", WidgetAction("Відкрити", LifeDestination.Today)),
    Stuck("Я застряг", WidgetAction("Обрати крок", LifeDestination.Stuck)),
    Universal(
        "Life OS",
        WidgetAction("Сьогодні", LifeDestination.Today),
        WidgetAction("Витрата", LifeDestination.Expense),
        WidgetAction("Задача", LifeDestination.Task),
    ),
}
