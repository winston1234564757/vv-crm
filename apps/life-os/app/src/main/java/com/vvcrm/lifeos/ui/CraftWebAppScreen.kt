package com.vvcrm.lifeos.ui

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import com.vvcrm.lifeos.BuildConfig
import com.vvcrm.lifeos.LifeUiState
import com.vvcrm.lifeos.ui.theme.Rhythm
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.util.concurrent.atomic.AtomicBoolean

data class HealthSyncEvent(
    val id: Long,
    val ok: Boolean,
    val synced: Int,
    val message: String,
)

private class LifeAndroidJsBridge(
    private val baseUrl: String,
    private val getCurrentUrl: () -> String?,
    private val onSyncHealth: () -> Unit,
    private val onOpenControls: () -> Unit,
    private val onLogout: () -> Unit,
) {
    private val mainHandler = Handler(Looper.getMainLooper())
    private val disposed = AtomicBoolean(false)

    fun dispose() {
        disposed.set(true)
        mainHandler.removeCallbacksAndMessages(null)
    }

    private fun runIfAllowedLifeRoute(action: () -> Unit) {
        if (disposed.get()) return
        mainHandler.post {
            if (!disposed.get() && WebRouteMapper.isLifeBridgeAllowedUrl(getCurrentUrl(), baseUrl)) {
                action()
            }
        }
    }

    @JavascriptInterface
    fun syncHealthNow() = runIfAllowedLifeRoute(onSyncHealth)

    @JavascriptInterface
    fun openNativeControls() = runIfAllowedLifeRoute(onOpenControls)

    @JavascriptInterface
    fun logout() = runIfAllowedLifeRoute(onLogout)

    @JavascriptInterface
    fun versionName(): String = BuildConfig.VERSION_NAME
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
internal fun CraftWebAppScreen(
    state: LifeUiState,
    pendingPath: String?,
    onPendingPathHandled: () -> Unit,
    healthSyncEvent: HealthSyncEvent?,
    onRequestWebSession: (force: Boolean) -> Unit,
    onSyncHealthNow: () -> Unit,
    onOpenNativeControls: () -> Unit,
    onLogout: () -> Unit,
) {
    val context = LocalContext.current
    val baseUrl = remember { BuildConfig.DEFAULT_LIFE_URL.trimEnd('/') }
    var webViewRef by remember { mutableStateOf<WebView?>(null) }
    var bridgeRef by remember { mutableStateOf<LifeAndroidJsBridge?>(null) }
    var canGoBack by remember { mutableStateOf(false) }
    var pageProgress by remember { mutableIntStateOf(0) }
    var loadError by remember { mutableStateOf<String?>(null) }
    var loginRecoveryAttempts by remember { mutableIntStateOf(0) }
    var lastRequestedPath by remember { mutableStateOf("/life") }
    var lastDispatchedEventId by remember { mutableLongStateOf(0L) }
    var renderEpoch by remember { mutableIntStateOf(0) }

    val latestSync by rememberUpdatedState(onSyncHealthNow)
    val latestControls by rememberUpdatedState(onOpenNativeControls)
    val latestLogout by rememberUpdatedState(onLogout)
    val latestRequestSession by rememberUpdatedState(onRequestWebSession)

    // Bootstrap SSR cookies before loading WebView
    LaunchedEffect(state.session?.email, state.webCookiesReady, state.webSessionLoading) {
        if (state.session != null && !state.webCookiesReady && !state.webSessionLoading && state.webSessionError == null) {
            onRequestWebSession(false)
        }
    }

    // Navigate WebView on deep-link from reminders, widgets, or quick tile
    LaunchedEffect(pendingPath, state.webCookiesReady, webViewRef) {
        val targetPath = pendingPath ?: return@LaunchedEffect
        val wv = webViewRef
        if (state.webCookiesReady && wv != null) {
            lastRequestedPath = targetPath
            loadError = null
            wv.loadUrl(WebRouteMapper.resolveUrl(baseUrl, targetPath))
            onPendingPathHandled()
        }
    }

    // Dispatch native Health Connect sync outcome once per event into WebView React listeners
    LaunchedEffect(healthSyncEvent?.id, webViewRef) {
        val ev = healthSyncEvent ?: return@LaunchedEffect
        val wv = webViewRef ?: return@LaunchedEffect
        if (ev.id <= lastDispatchedEventId) return@LaunchedEffect
        if (WebRouteMapper.isLifeBridgeAllowedUrl(wv.url, baseUrl)) {
            lastDispatchedEventId = ev.id
            val payload = buildJsonObject {
                put("ok", ev.ok)
                put("synced", ev.synced)
                put("message", ev.message)
            }.toString()
            wv.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('life-os-health-synced', { detail: $payload }));",
                null,
            )
        }
    }

    BackHandler(enabled = canGoBack) {
        webViewRef?.goBack()
    }

    Surface(
        modifier = Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing),
        color = MaterialTheme.colorScheme.background,
    ) {
        Box(modifier = Modifier.fillMaxSize()) {
            when {
                state.webSessionError != null -> {
                    Column(
                        modifier = Modifier.fillMaxSize().padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(14.dp, Alignment.CenterVertically),
                    ) {
                        Text(
                            "Не вдалося відкрити сесію Life OS",
                            style = MaterialTheme.typography.titleLarge,
                        )
                        Text(
                            state.webSessionError,
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Button(
                                onClick = { onRequestWebSession(true) },
                                shape = RoundedCornerShape(999.dp),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = Rhythm.obsidian,
                                    contentColor = Rhythm.onAccent,
                                ),
                            ) {
                                Text("Повторити")
                            }
                            OutlinedButton(
                                onClick = onOpenNativeControls,
                                shape = RoundedCornerShape(999.dp),
                            ) {
                                Text("Пристрій")
                            }
                        }
                    }
                }

                !state.webCookiesReady -> {
                    Column(
                        modifier = Modifier.fillMaxSize().padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(14.dp, Alignment.CenterVertically),
                    ) {
                        CircularProgressIndicator(color = Rhythm.obsidian)
                        Text(
                            "Підключаю Life OS 2.0…",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }

                else -> {
                    androidx.compose.runtime.key(renderEpoch) {
                        AndroidView(
                            modifier = Modifier.fillMaxSize(),
                            factory = { ctx ->
                                WebView(ctx).apply {
                                    setBackgroundColor(Color.parseColor("#F5F5F3"))
                                    CookieManager.getInstance().setAcceptCookie(true)
                                    CookieManager.getInstance().setAcceptThirdPartyCookies(this, false)
                                    settings.apply {
                                        javaScriptEnabled = true
                                        domStorageEnabled = true
                                        allowFileAccess = false
                                        allowContentAccess = false
                                        mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                                        builtInZoomControls = false
                                        displayZoomControls = false
                                        loadWithOverviewMode = true
                                        useWideViewPort = true
                                        userAgentString = "$userAgentString LifeOsAndroid/${BuildConfig.VERSION_NAME}"
                                    }
                                    val bridge = LifeAndroidJsBridge(
                                        baseUrl = baseUrl,
                                        getCurrentUrl = { this.url },
                                        onSyncHealth = { latestSync() },
                                        onOpenControls = { latestControls() },
                                        onLogout = { latestLogout() },
                                    )
                                    bridgeRef = bridge
                                    addJavascriptInterface(bridge, "LifeOsAndroid")
                                    webChromeClient = object : WebChromeClient() {
                                        override fun onProgressChanged(view: WebView?, newProgress: Int) {
                                            pageProgress = newProgress
                                        }
                                    }
                                    webViewClient = object : WebViewClient() {
                                        override fun shouldOverrideUrlLoading(
                                            view: WebView?,
                                            request: WebResourceRequest?,
                                        ): Boolean {
                                            val target = request?.url?.toString() ?: return false
                                            if (WebRouteMapper.isAllowedLifeUrl(target, baseUrl)) {
                                                if (WebRouteMapper.isLoginRedirectUrl(target, baseUrl) && loginRecoveryAttempts < 1) {
                                                    loginRecoveryAttempts += 1
                                                    latestRequestSession(true)
                                                    return true
                                                }
                                                return false
                                            }
                                            if (WebRouteMapper.isSafeExternalUrl(target)) {
                                                runCatching {
                                                    context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(target)))
                                                }
                                            }
                                            return true
                                        }

                                        override fun doUpdateVisitedHistory(
                                            view: WebView?,
                                            url: String?,
                                            isReload: Boolean,
                                        ) {
                                            canGoBack = view?.canGoBack() == true
                                            val relative = WebRouteMapper.extractRelativePath(url, baseUrl)
                                            if (relative != null && !WebRouteMapper.isLoginRedirectUrl(url, baseUrl)) {
                                                lastRequestedPath = relative
                                            }
                                        }

                                        override fun onPageFinished(view: WebView?, url: String?) {
                                            canGoBack = view?.canGoBack() == true
                                            val relative = WebRouteMapper.extractRelativePath(url, baseUrl)
                                            if (relative != null && !WebRouteMapper.isLoginRedirectUrl(url, baseUrl)) {
                                                lastRequestedPath = relative
                                                loginRecoveryAttempts = 0
                                                loadError = null
                                            }
                                        }

                                        override fun onReceivedError(
                                            view: WebView?,
                                            request: WebResourceRequest?,
                                            error: WebResourceError?,
                                        ) {
                                            if (request?.isForMainFrame == true) {
                                                loadError = "Не вдалося завантажити сторінку. Перевір інтернет."
                                            }
                                        }

                                        override fun onReceivedHttpError(
                                            view: WebView?,
                                            request: WebResourceRequest?,
                                            errorResponse: WebResourceResponse?,
                                        ) {
                                            if (request?.isForMainFrame == true && (errorResponse?.statusCode ?: 0) >= 500) {
                                                loadError = "Сервер тимчасово недоступний (${errorResponse?.statusCode}). Спробуй оновити."
                                            }
                                        }

                                        override fun onRenderProcessGone(
                                            view: WebView?,
                                            detail: RenderProcessGoneDetail?,
                                        ): Boolean {
                                            loadError = null
                                            renderEpoch += 1
                                            return true
                                        }
                                    }
                                    webViewRef = this
                                    val initialPath = pendingPath ?: lastRequestedPath
                                    lastRequestedPath = initialPath
                                    loadUrl(WebRouteMapper.resolveUrl(baseUrl, initialPath))
                                    if (pendingPath != null) onPendingPathHandled()
                                }
                            },
                            update = { wv ->
                                canGoBack = wv.canGoBack()
                            },
                            onRelease = { wv ->
                                bridgeRef?.dispose()
                                bridgeRef = null
                                wv.stopLoading()
                                wv.removeJavascriptInterface("LifeOsAndroid")
                                wv.destroy()
                                if (webViewRef === wv) webViewRef = null
                            },
                        )
                    }

                    if (pageProgress in 1..95) {
                        LinearProgressIndicator(
                            progress = { pageProgress / 100f },
                            modifier = Modifier.fillMaxWidth().height(2.5.dp).align(Alignment.TopCenter),
                            color = Rhythm.obsidian,
                            trackColor = Rhythm.surfaceMuted,
                        )
                    }

                    if (loadError != null) {
                        Surface(
                            modifier = Modifier.fillMaxSize(),
                            color = MaterialTheme.colorScheme.background,
                        ) {
                            Column(
                                modifier = Modifier.fillMaxSize().padding(24.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterVertically),
                            ) {
                                Text("Помилка завантаження", style = MaterialTheme.typography.titleLarge)
                                Text(
                                    loadError.orEmpty(),
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                                Spacer(Modifier.height(4.dp))
                                Button(
                                    onClick = {
                                        loadError = null
                                        val wv = webViewRef
                                        val currentUrl = wv?.url
                                        if (wv != null && !currentUrl.isNullOrBlank() && currentUrl != "about:blank") {
                                            wv.reload()
                                        } else {
                                            wv?.loadUrl(WebRouteMapper.resolveUrl(baseUrl, lastRequestedPath))
                                        }
                                    },
                                    shape = RoundedCornerShape(999.dp),
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = Rhythm.obsidian,
                                        contentColor = Rhythm.onAccent,
                                    ),
                                ) {
                                    Text("Оновити")
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
