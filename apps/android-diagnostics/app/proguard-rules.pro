# R8 / ProGuard rules for VV Diagnostics
-keepattributes Signature, InnerClasses, EnclosingMethod
-keepattributes RuntimeVisibleAnnotations, RuntimeVisibleParameterAnnotations

# Keep kotlinx.serialization models & generated serializers
-keepclassmembers class kotlinx.serialization.json.** { *** Companion; }
-keepclasseswithmembers class * {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep,includedescriptorclasses class com.vvcrm.diagnostics.model.**$$serializer { *; }
-keep class com.vvcrm.diagnostics.model.** { *; }
-keep,includedescriptorclasses class com.vvcrm.diagnostics.client.**$$serializer { *; }
-keep class com.vvcrm.diagnostics.client.** { *; }
