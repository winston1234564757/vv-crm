package com.vvcrm.lifeos.ui

import com.vvcrm.lifeos.system.LifeDestination
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class WebRouteMapperTest {
    private val baseUrl = "https://mobimarket-ua.vercel.app"

    @Test
    fun mapsDestinationsAndValidUuidTaskIdsToExactLifeV2Paths() {
        val validUuid = "11111111-2222-4333-8444-555555555555"
        assertEquals("/life", WebRouteMapper.mapDestinationToPath(LifeDestination.Today, null))
        assertEquals("/life/finance", WebRouteMapper.mapDestinationToPath(LifeDestination.Finance, null))
        assertEquals("/life/finance", WebRouteMapper.mapDestinationToPath(LifeDestination.Expense, null))
        assertEquals("/life/plans", WebRouteMapper.mapDestinationToPath(LifeDestination.Plans, null))
        assertEquals("/life/tasks", WebRouteMapper.mapDestinationToPath(LifeDestination.Task, null))
        assertEquals(
            "/life/tasks/$validUuid",
            WebRouteMapper.mapDestinationToPath(LifeDestination.Finance, validUuid),
        )
        // Path traversal / non-UUID openTaskId must fall back safely
        assertEquals(
            "/life/finance",
            WebRouteMapper.mapDestinationToPath(LifeDestination.Finance, "../../admin"),
        )
    }

    @Test
    fun enforcesStrictOriginPortUserInfoAndBridgePathGuards() {
        assertTrue(WebRouteMapper.isAllowedLifeUrl("https://mobimarket-ua.vercel.app/life/areas?area=health", baseUrl))
        assertTrue(WebRouteMapper.isAllowedLifeUrl("https://mobimarket-ua.vercel.app:443/life", baseUrl))
        assertTrue(WebRouteMapper.isLifeBridgeAllowedUrl("https://mobimarket-ua.vercel.app/life", baseUrl))
        assertTrue(WebRouteMapper.isLifeBridgeAllowedUrl("https://mobimarket-ua.vercel.app/life/settings", baseUrl))
        assertTrue(WebRouteMapper.isLoginRedirectUrl("https://mobimarket-ua.vercel.app/life/login", baseUrl))
        assertFalse(WebRouteMapper.isLoginRedirectUrl("https://mobimarket-ua.vercel.app/life", baseUrl))

        // JS bridge must NOT run on non-/life paths on the same host
        assertFalse(WebRouteMapper.isLifeBridgeAllowedUrl("https://mobimarket-ua.vercel.app/shop", baseUrl))
        assertFalse(WebRouteMapper.isLifeBridgeAllowedUrl("https://mobimarket-ua.vercel.app/admin", baseUrl))
        assertFalse(WebRouteMapper.isLifeBridgeAllowedUrl("https://mobimarket-ua.vercel.app/life/../admin", baseUrl))

        // Block HTTP downgrade, userinfo (@) spoofing, non-443 port, spoofed hosts, trailing dot, and javascript: URIs
        assertFalse(WebRouteMapper.isAllowedLifeUrl("http://mobimarket-ua.vercel.app/life", baseUrl))
        assertFalse(WebRouteMapper.isAllowedLifeUrl("https://evil.com@mobimarket-ua.vercel.app/life", baseUrl))
        assertFalse(WebRouteMapper.isAllowedLifeUrl("https://mobimarket-ua.vercel.app:8443/life", baseUrl))
        assertFalse(WebRouteMapper.isAllowedLifeUrl("https://evil.example.com/life", baseUrl))
        assertFalse(WebRouteMapper.isAllowedLifeUrl("https://mobimarket-ua.vercel.app.evil.com/life", baseUrl))
        assertFalse(WebRouteMapper.isAllowedLifeUrl("https://mobimarket-ua.vercel.app./life", baseUrl))
        assertFalse(WebRouteMapper.isAllowedLifeUrl("javascript:alert(1)", baseUrl))
        assertFalse(WebRouteMapper.isAllowedLifeUrl("", baseUrl))

        // External scheme allowlist
        assertTrue(WebRouteMapper.isSafeExternalUrl("https://play.google.com/store"))
        assertTrue(WebRouteMapper.isSafeExternalUrl("tel:+380991112233"))
        assertTrue(WebRouteMapper.isSafeExternalUrl("mailto:test@example.com"))
        assertFalse(WebRouteMapper.isSafeExternalUrl("intent://scan/#Intent;end"))
        assertFalse(WebRouteMapper.isSafeExternalUrl("file:///etc/passwd"))
        assertFalse(WebRouteMapper.isSafeExternalUrl("content://com.example/secret"))
        assertFalse(WebRouteMapper.isSafeExternalUrl("javascript:alert(1)"))

        assertEquals(
            "/life/areas?area=health",
            WebRouteMapper.extractRelativePath("https://mobimarket-ua.vercel.app/life/areas?area=health", baseUrl),
        )
        assertNull(WebRouteMapper.extractRelativePath("https://mobimarket-ua.vercel.app/shop", baseUrl))
    }
}
