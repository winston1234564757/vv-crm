package com.vvcrm.lifeos.security

import android.app.Activity
import android.app.KeyguardManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import android.view.WindowManager
import androidx.activity.result.contract.ActivityResultContracts
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_STRONG
import androidx.biometric.BiometricManager.Authenticators.DEVICE_CREDENTIAL
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow

internal data class AppLockUiState(
    val enabled: Boolean,
    val locked: Boolean,
    val credentialAvailable: Boolean,
    val checking: Boolean = false,
    val message: String? = null,
)

internal class DeviceAppLock(
    private val activity: FragmentActivity,
    private val onDeviceLocked: () -> Unit = {},
) {
    private enum class Method { Biometric, DeviceCredential }

    private data class Pending(val challenge: LockChallenge, val method: Method)

    private val keyguard = activity.getSystemService(KeyguardManager::class.java)
    private val power = activity.getSystemService(PowerManager::class.java)
    private val preferences = activity.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
    private val policy = LockPolicy(preferences.getBoolean(ENABLED, false))
    private val _state = MutableStateFlow(readState())
    val state = _state.asStateFlow()

    private var pending: Pending? = null
    private var prompt: BiometricPrompt? = null

    private val credentialLauncher = activity.registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (pending?.method == Method.DeviceCredential) {
            if (result.resultCode == Activity.RESULT_OK) finishAuthentication()
            else stopAuthentication("Підтвердження скасовано.")
        }
    }

    private val deviceReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            if (intent.action == Intent.ACTION_SCREEN_OFF) closeAccess()
        }
    }

    init {
        applyWindowProtection()
        ContextCompat.registerReceiver(
            activity, deviceReceiver, IntentFilter(Intent.ACTION_SCREEN_OFF), ContextCompat.RECEIVER_NOT_EXPORTED
        )
    }

    fun onResume() {
        if (keyguard.isDeviceLocked || !power.isInteractive) closeAccess()
        else publish(_state.value.message)
    }

    fun allowsRestrictedCapture(): Boolean = !keyguard.isDeviceLocked && power.isInteractive

    fun closeAccess() {
        policy.onDeviceLocked()
        onDeviceLocked()
        pending = null
        prompt?.cancelAuthentication()
        prompt = null
        publish()
    }

    fun dispose() {
        closeAccess()
        activity.unregisterReceiver(deviceReceiver)
    }

    fun unlock() = startAuthentication(LockOperation.Unlock)

    fun changeEnabled(enabled: Boolean) =
        startAuthentication(if (enabled) LockOperation.Enable else LockOperation.Disable)

    fun openDeviceSecuritySettings() {
        if (runCatching { activity.startActivity(Intent(Settings.ACTION_SECURITY_SETTINGS)) }.isFailure) {
            publish("Відкрий налаштування Android і налаштуй блокування екрана.")
        }
    }

    private fun startAuthentication(operation: LockOperation) {
        if (pending != null) return
        if (!keyguard.isDeviceSecure) {
            publish("Спочатку налаштуй блокування екрана в Android.")
            return
        }
        val challenge = policy.begin(operation) ?: return
        val useCombined = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
        val hasBiometric = BiometricManager.from(activity).canAuthenticate(BIOMETRIC_STRONG) ==
            BiometricManager.BIOMETRIC_SUCCESS
        if (!useCombined && !hasBiometric) {
            launchDeviceCredential(challenge)
            return
        }

        pending = Pending(challenge, Method.Biometric)
        publish()
        val request = BiometricPrompt.PromptInfo.Builder()
            .setTitle("Підтверди доступ до Life OS")
            .setSubtitle("Скористайся блокуванням екрана Android.")
        if (useCombined) {
            request.setAllowedAuthenticators(BIOMETRIC_STRONG or DEVICE_CREDENTIAL)
        } else {
            request.setAllowedAuthenticators(BIOMETRIC_STRONG)
            request.setNegativeButtonText("PIN або пароль")
        }

        val nextPrompt = BiometricPrompt(
            activity,
            ContextCompat.getMainExecutor(activity),
            object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                    if (pending == Pending(challenge, Method.Biometric)) finishAuthentication()
                }

                override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                    if (pending != Pending(challenge, Method.Biometric)) return
                    if (!useCombined && errorCode in LEGACY_FALLBACK_ERRORS) {
                        launchDeviceCredential(challenge)
                    } else {
                        stopAuthentication(errString.toString())
                    }
                }
            },
        )
        prompt = nextPrompt
        if (runCatching { nextPrompt.authenticate(request.build()) }.isFailure) {
            stopAuthentication("Не вдалося відкрити системне підтвердження.")
        }
    }

    @Suppress("DEPRECATION")
    private fun launchDeviceCredential(challenge: LockChallenge) {
        val intent = keyguard.createConfirmDeviceCredentialIntent(
            "Підтверди доступ до Life OS", "Скористайся PIN-кодом, ключем або паролем пристрою.",
        )
        if (intent == null) {
            stopAuthentication("Налаштуй блокування екрана в Android.")
            return
        }
        pending = Pending(challenge, Method.DeviceCredential)
        publish()
        if (runCatching { credentialLauncher.launch(intent) }.isFailure) {
            stopAuthentication("Не вдалося відкрити системне підтвердження.")
        }
    }

    private fun finishAuthentication() {
        val challenge = pending?.challenge ?: return
        pending = null
        prompt = null
        if (!policy.isCurrent(challenge) || keyguard.isDeviceLocked || !power.isInteractive) {
            closeAccess()
            return
        }

        if (challenge.operation != LockOperation.Unlock) {
            val enabled = challenge.operation == LockOperation.Enable
            if (!preferences.edit().putBoolean(ENABLED, enabled).commit()) {
                publish("Не вдалося зберегти налаштування захисту.")
                return
            }
        }
        policy.complete(challenge)
        applyWindowProtection()
        publish()
    }

    private fun stopAuthentication(message: String) {
        pending = null
        prompt = null
        publish(message)
    }

    private fun applyWindowProtection() {
        if (policy.enabled) activity.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        else activity.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
    }

    private fun publish(message: String? = null) {
        _state.value = readState().copy(checking = pending != null, message = message)
    }

    private fun readState() = AppLockUiState(
        enabled = policy.enabled,
        locked = policy.blocksContent,
        credentialAvailable = keyguard.isDeviceSecure,
    )

    companion object {
        private const val PREFERENCES = "life_os_app_lock"
        private const val ENABLED = "enabled"

        fun isEnabled(context: Context): Boolean =
            context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE).getBoolean(ENABLED, false)

        private val LEGACY_FALLBACK_ERRORS = setOf(
            BiometricPrompt.ERROR_NEGATIVE_BUTTON,
            BiometricPrompt.ERROR_LOCKOUT,
            BiometricPrompt.ERROR_LOCKOUT_PERMANENT,
            BiometricPrompt.ERROR_NO_BIOMETRICS,
            BiometricPrompt.ERROR_HW_NOT_PRESENT,
            BiometricPrompt.ERROR_HW_UNAVAILABLE,
        )
    }
}
