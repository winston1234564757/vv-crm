package com.vvcrm.lifeos.ui

import com.vvcrm.lifeos.system.LifeDestination
import java.net.URI
import java.util.UUID

/** Pure, unit-tested URL & deep-link routing guard for the authenticated Craft Edition V2 WebView. */
internal object WebRouteMapper {
    private val SAFE_EXTERNAL_SCHEMES = setOf("https", "http", "tel", "mailto", "sms", "geo")

    fun mapDestinationToPath(destination: LifeDestination?, openTaskId: String?): String {
        val validUuid = openTaskId
            ?.trim()
            ?.takeIf { candidate -> runCatching { UUID.fromString(candidate).toString().equals(candidate, ignoreCase = true) }.getOrDefault(false) }
        if (validUuid != null) {
            return "/life/tasks/$validUuid"
        }
        return when (destination) {
            LifeDestination.Finance,
            LifeDestination.Budget,
            LifeDestination.Expense,
            LifeDestination.Income -> "/life/finance"
            LifeDestination.Plans -> "/life/plans"
            LifeDestination.Task -> "/life/tasks"
            LifeDestination.Today,
            LifeDestination.Capture,
            LifeDestination.NextAction,
            LifeDestination.Stuck,
            null -> "/life"
        }
    }

    fun resolveUrl(baseUrl: String, path: String): String {
        val cleanBase = baseUrl.trimEnd('/')
        val cleanPath = if (path.startsWith("/")) path else "/$path"
        return "$cleanBase$cleanPath"
    }

    fun extractRelativePath(url: String?, baseUrl: String): String? {
        if (!isLifeBridgeAllowedUrl(url, baseUrl)) return null
        return runCatching {
            val uri = URI(url!!).normalize()
            val path = uri.rawPath.orEmpty().ifBlank { "/life" }
            val query = uri.rawQuery?.takeIf { it.isNotBlank() }?.let { "?$it" }.orEmpty()
            "$path$query"
        }.getOrNull()
    }

    /** Strictly permits only HTTPS same-host URLs (normalizing default :443 and rejecting `@` userinfo). */
    fun isAllowedLifeUrl(url: String?, baseUrl: String): Boolean {
        if (url.isNullOrBlank()) return false
        if (url.contains('\\') || url.any { it.isWhitespace() }) return false
        return runCatching {
            val target = URI(url)
            val base = URI(baseUrl)
            if (target.rawUserInfo != null || base.rawUserInfo != null) return@runCatching false
            val schemeOk = target.scheme.equals("https", ignoreCase = true) &&
                base.scheme.equals("https", ignoreCase = true)
            val hostOk = !target.host.isNullOrBlank() &&
                target.host.equals(base.host, ignoreCase = true)
            val targetPort = if (target.port == -1) 443 else target.port
            val basePort = if (base.port == -1) 443 else base.port
            schemeOk && hostOk && targetPort == basePort
        }.getOrDefault(false)
    }

    /** Narrower origin + path guard for the JS bridge: only `/life` or `/life/...` pages may invoke native actions. */
    fun isLifeBridgeAllowedUrl(url: String?, baseUrl: String): Boolean {
        if (!isAllowedLifeUrl(url, baseUrl)) return false
        return runCatching {
            val normalizedPath = URI(url!!).normalize().path.orEmpty()
            normalizedPath == "/life" || normalizedPath.startsWith("/life/")
        }.getOrDefault(false)
    }

    fun isLoginRedirectUrl(url: String?, baseUrl: String): Boolean {
        if (!isAllowedLifeUrl(url, baseUrl)) return false
        return runCatching {
            val normalizedPath = URI(url!!).normalize().path.orEmpty()
            normalizedPath == "/life/login" || normalizedPath.startsWith("/life/login/")
        }.getOrDefault(false)
    }

    /** Strict allowlist for external ACTION_VIEW intents so intent://, file://, content://, javascript: are blocked. */
    fun isSafeExternalUrl(url: String?): Boolean {
        if (url.isNullOrBlank()) return false
        return runCatching {
            val scheme = URI(url).scheme?.lowercase() ?: return@runCatching false
            scheme in SAFE_EXTERNAL_SCHEMES
        }.getOrDefault(false)
    }
}
