package com.vvcrm.lifeos.ui

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.media.MediaPlayer
import android.media.MediaRecorder
import android.os.Build
import android.util.Base64
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.vvcrm.lifeos.LifeViewModel
import com.vvcrm.lifeos.data.JournalFile
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.io.ByteArrayOutputStream

private const val byteLimit=1572864
private fun loadAttachment(context:Context,uri:android.net.Uri):JournalFile{
    require(uri.scheme=="content")
    val mime=context.contentResolver.getType(uri)?:error("type")
    val bytes=context.contentResolver.openInputStream(uri)!!.use { stream->
        val output=ByteArrayOutputStream()
        val chunk=ByteArray(8192)
        while(true){
            val count=stream.read(chunk)
            if(count<0)break
            require(output.size()+count<=byteLimit)
            output.write(chunk,0,count)
        }
        output.toByteArray()
    }
    return JournalFile(mime,Base64.encodeToString(bytes,Base64.NO_WRAP))
}

@Composable
internal fun JournalMediaCard(entry:String,vm:LifeViewModel){
    val context=LocalContext.current
    val owner=LocalLifecycleOwner.current
    val scope=rememberCoroutineScope()
    var loaded by remember { mutableStateOf(false) }
    var current by remember { mutableStateOf<JournalFile?>(null) }
    var draft by remember { mutableStateOf<JournalFile?>(null) }
    var recorder by remember { mutableStateOf<MediaRecorder?>(null) }
    var player by remember { mutableStateOf<MediaPlayer?>(null) }
    var recordingFile by remember { mutableStateOf<File?>(null) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    var confirm by remember { mutableStateOf(false) }
    val shown=draft?:current
    fun silence(){player?.release();player=null}
    fun access(attachment:JournalFile?=null,delete:String?=null){
        if(busy)return
        silence()
        busy=true;error=""
        scope.launch {
            try{
                val result=vm.journalMedia(entry,attachment,delete)
                if(result==null)error="Не вдалося оновити вкладення. Спробуй ще раз."
                else{loaded=true;current=result.file;draft=null;confirm=false}
            }finally{busy=false}
        }
    }
    fun stop(keep:Boolean){
        val r=recorder?:return
        recorder=null
        val path=recordingFile
        try{
            r.stop()
            if(keep && path!=null && path.length() in 1L..byteLimit.toLong())
                draft=JournalFile("audio/mp4",Base64.encodeToString(path.readBytes(),Base64.NO_WRAP))
            else if(keep)error="Запис завеликий або порожній."
        }catch(_:Exception){if(keep)error="Запис надто короткий."}
        finally{r.release();path?.delete();recordingFile=null}
    }
    @Suppress("DEPRECATION")
    fun start(){
        if(recorder!=null)return
        error=""
        try{
            val path=File.createTempFile("life-voice-",".m4a",context.cacheDir)
            recordingFile=path
            val r=if(Build.VERSION.SDK_INT>=31) MediaRecorder(context) else MediaRecorder()
            recorder=r
            r.setAudioSource(MediaRecorder.AudioSource.MIC)
            r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            r.setAudioEncodingBitRate(64000)
            r.setOutputFile(path.absolutePath)
            r.prepare();r.start()
        }catch(_:Exception){stop(false);recordingFile?.delete();error="Не вдалося почати запис."}
    }
    val permission=rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()){
        if(it)start() else error="Для голосу потрібен дозвіл на мікрофон."
    }
    val picker=rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()){uri->
        if(uri!=null)scope.launch {
            busy=true
            try{draft=withContext(Dispatchers.IO){loadAttachment(context,uri)};error=""}
            catch(_:Exception){error="Вибери фото або PDF до 1,5 МіБ."}
            finally{busy=false}
        }
    }
    val pdf=rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/pdf")){uri->
        if(uri!=null && shown?.mime=="application/pdf")scope.launch {
            try{withContext(Dispatchers.IO){context.contentResolver.openOutputStream(uri)!!.use { it.write(Base64.decode(shown.payload,Base64.DEFAULT)) }}}
            catch(_:Exception){error="PDF не збережено."}
        }
    }
    DisposableEffect(owner){
        val observer=LifecycleEventObserver { _,event->if(event==Lifecycle.Event.ON_STOP){silence();stop(false)} }
        owner.lifecycle.addObserver(observer)
        onDispose {owner.lifecycle.removeObserver(observer);silence();stop(false)}
    }
    LaunchedEffect(recorder){if(recorder!=null){kotlinx.coroutines.delay(90000);stop(true)}}
    Column(verticalArrangement=Arrangement.spacedBy(4.dp)){
        when {
            !loaded->OutlinedButton({access()},enabled=!busy){Text("Фото, голос або файл")}
            recorder!=null->Button({stop(true)}){Text("Зупинити запис")}
            shown==null->{
                TextButton({picker.launch(arrayOf("image/jpeg","image/png","image/webp","application/pdf"))},enabled=!busy){Text("Фото або PDF до 1,5 МіБ")}
                TextButton({
                    if(context.checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED)start()
                    else permission.launch(Manifest.permission.RECORD_AUDIO)
                },enabled=!busy){Text("Записати голос · до 90 с")}
            }
            else->{
                if(shown.mime.startsWith("image/")){
                    val image=remember(shown.id){
                        runCatching {
                            val bytes=Base64.decode(shown.payload,Base64.DEFAULT)
                            val opts=BitmapFactory.Options().apply{inJustDecodeBounds=true}
                            BitmapFactory.decodeByteArray(bytes,0,bytes.size,opts)
                            while(maxOf(opts.outWidth,opts.outHeight)/opts.inSampleSize.coerceAtLeast(1)>1600)
                                opts.inSampleSize=opts.inSampleSize.coerceAtLeast(1)*2
                            opts.inJustDecodeBounds=false
                            BitmapFactory.decodeByteArray(bytes,0,bytes.size,opts)?.asImageBitmap()
                        }.getOrNull()
                    }
                    if(image!=null)Image(image,"Фото запису",Modifier.fillMaxWidth().heightIn(max=300.dp))
                }else if(shown.mime=="application/pdf"){
                    TextButton({pdf.launch("document.pdf")}){Text("Зберегти копію PDF")}
                }else TextButton({
                    if(player!=null)silence() else {
                        runCatching {
                            val path=File.createTempFile("life-play-",".audio",context.cacheDir)
                            try{
                                path.writeBytes(Base64.decode(shown.payload,Base64.DEFAULT))
                                val p=MediaPlayer();player=p
                                path.inputStream().use { p.setDataSource(it.fd) }
                                p.setOnPreparedListener { it.start() }
                                p.setOnCompletionListener { silence() }
                                p.setOnErrorListener { _,_,_->silence();error="Не вдалося відтворити.";true }
                                p.prepareAsync()
                            }finally{path.delete()}
                        }.onFailure{silence();error="Запис не відтворюється."}
                    }
                }){Text(if(player==null)"Прослухати" else "Зупинити")}
                if(draft!=null){
                    Button({access(draft)},enabled=!busy){Text("Зберегти вкладення")}
                    TextButton({silence();draft=null},enabled=!busy){Text("Відкинути чернетку")}
                }else TextButton({if(confirm)access(delete=shown.id) else confirm=true},enabled=!busy){
                    Text(if(confirm)"Підтверджую видалення" else "Видалити вкладення")
                }
            }
        }
        if(error.isNotBlank())Text(error)
    }
}
