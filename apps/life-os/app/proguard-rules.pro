# R8 / ProGuard rules for Life OS 2.0
-keepattributes SourceFile, LineNumberTable, Signature, InnerClasses, EnclosingMethod
-keepattributes RuntimeVisibleAnnotations, RuntimeVisibleParameterAnnotations

-keepclassmembers class kotlinx.serialization.json.** { *** Companion; }
-keepclasseswithmembers class * {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep,includedescriptorclasses class com.vvcrm.lifeos.data.**$$serializer { *; }
-keep class com.vvcrm.lifeos.data.** { *; }

# Keep JS bridge methods exposed to authenticated Craft V2 WebView
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Keep WorkManager worker constructors
-keep class com.vvcrm.lifeos.health.HealthSyncWorker {
    public <init>(android.content.Context, androidx.work.WorkerParameters);
}
-keep class com.vvcrm.lifeos.system.WidgetSyncWorker {
    public <init>(android.content.Context, androidx.work.WorkerParameters);
}
