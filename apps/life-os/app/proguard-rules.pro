# R8 / ProGuard rules for Life OS
-keepattributes Signature, InnerClasses, EnclosingMethod
-keepattributes RuntimeVisibleAnnotations, RuntimeVisibleParameterAnnotations

-keepclassmembers class kotlinx.serialization.json.** { *** Companion; }
-keepclasseswithmembers class * {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep,includedescriptorclasses class com.vvcrm.lifeos.data.**$$serializer { *; }
-keep class com.vvcrm.lifeos.data.** { *; }
