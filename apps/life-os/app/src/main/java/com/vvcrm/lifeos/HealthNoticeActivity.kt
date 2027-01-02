package com.vvcrm.lifeos

import android.app.Activity
import android.os.Bundle
import android.widget.ScrollView
import android.widget.TextView

class HealthNoticeActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val scroll = ScrollView(this)
        val body = TextView(this).apply {
            setPadding(56, 96, 56, 56)
            textSize = 16f
            text = """
                Life OS 2.0 і Health Connect

                Застосунок зчитує з Health Connect лише 4 типи показників здоров’я, які ти дозволив: кроки, сон, вагу та тривалість тренувань (наприклад, із Mi Fitness).

                • При відкритті застосунку або натисканні «Синхронізувати Mi Fitness» зчитуються показники за останні 7 днів.
                • Якщо ти окремо надав дозвіл на фонове читання, WorkManager раз на 6 годин автоматично синхронізує показники за останні 3 дні.
                • Life OS нічого не записує назад у Health Connect і не передає дані третім сторонам — показники зберігаються лише у твоєму приватному акаунті Life OS (HTTPS).

                Ти можеш будь-коли змінити або відкликати дозволи в системних налаштуваннях Health Connect.
            """.trimIndent()
        }
        scroll.addView(body)
        setContentView(scroll)
    }
}
