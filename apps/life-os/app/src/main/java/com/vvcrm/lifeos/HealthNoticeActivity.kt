package com.vvcrm.lifeos

import android.app.Activity
import android.os.Bundle
import android.widget.TextView

class HealthNoticeActivity:Activity(){
    override fun onCreate(savedInstanceState:Bundle?){
        super.onCreate(savedInstanceState)
        setContentView(TextView(this).apply {
            setPadding(48,88,48,48)
            textSize=18f
            text="Life OS і Health Connect\n\nЗа твоїм запитом читаємо лише вибрані показники за один день. Кроки, тривалість сну й тренування та остання вага з’являться у чернетці.\n\nПісля натискання «Зберегти» показники потраплять у приватний план твого облікового запису й стануть доступні на вебі. Сон також зберігається в історії сну. Дані можна змінити у розділі здоров’я.\n\nФонового читання та запису в Health Connect немає. Доступ можна відкликати у системних налаштуваннях Health Connect."
        })
    }
}
