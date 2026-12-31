package com.vvcrm.lifeos.ui

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner

@Composable
internal fun LocalDictation(money:Boolean,enabled:Boolean,fill:(String)->Unit){
    if(Build.VERSION.SDK_INT<31)return
    val context=LocalContext.current
    val owner=LocalLifecycleOwner.current
    if(!remember{SpeechRecognizer.isOnDeviceRecognitionAvailable(context)})return
    var prompt by remember { mutableStateOf("") }
    var engine by remember { mutableStateOf<SpeechRecognizer?>(null) }
    val result by rememberUpdatedState(fill)
    fun close(){
        val previous=engine
        engine=null
        previous?.destroy()
    }
    fun start(){
        runCatching{
            val recognizer=SpeechRecognizer.createOnDeviceSpeechRecognizer(context)
            engine=recognizer
            recognizer.setRecognitionListener(object:RecognitionListener{
                override fun onReadyForSpeech(params:Bundle?){prompt="Слухаю…"}
                override fun onBeginningOfSpeech(){}
                override fun onRmsChanged(rmsdB:Float){}
                override fun onBufferReceived(buffer:ByteArray?){}
                override fun onEndOfSpeech(){}
                override fun onError(error:Int){
                    if(engine!==recognizer)return
                    prompt="Не вдалося розпізнати локально. Введи вручну."
                    close()
                }
                override fun onResults(results:Bundle?){
                    if(engine!==recognizer)return
                    val text=results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.trim().orEmpty()
                    val value=if(money)Regex("""(?i)(?:(?:витрата|дохід|сума)\s+)?(\d+(?:[.,]\d{1,2})?)\s*(?:гривень|грн|₴)?[.!]?""")
                        .matchEntire(text)?.groupValues?.get(1).orEmpty() else text
                    close()
                    if(value.isNotBlank()){result(value);prompt="Переглянь перед збереженням."}
                    else prompt="Спробуй ще раз або введи вручну."
                }
                override fun onPartialResults(partialResults:Bundle?){}
                override fun onEvent(eventType:Int,params:Bundle?){}
            })
            recognizer.startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply{
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE,"uk-UA")
                putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE,true)
            })
        }.onFailure {close();prompt="Локальне диктування недоступне."}
    }
    val request=rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()){
        if(it&&enabled)start()else prompt="Для диктування потрібен мікрофон."
    }
    DisposableEffect(owner){
        val observer=LifecycleEventObserver { _,event->if(event==Lifecycle.Event.ON_STOP){close();prompt=""} }
        owner.lifecycle.addObserver(observer)
        onDispose{owner.lifecycle.removeObserver(observer);close()}
    }
    TextButton({
        when{
            engine!=null->{close();prompt=""}
            context.checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED->start()
            else->request.launch(Manifest.permission.RECORD_AUDIO)
        }
    },enabled=enabled||engine!=null){Text(if(engine!=null)"Скасувати диктування" else if(money)"Продиктувати суму" else "Продиктувати текст")}
    if(prompt.isNotBlank())Text(prompt,style=MaterialTheme.typography.bodySmall)
}
