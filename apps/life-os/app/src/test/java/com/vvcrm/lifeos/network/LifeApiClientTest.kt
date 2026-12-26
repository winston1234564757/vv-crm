package com.vvcrm.lifeos.network

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class LifeApiClientTest {
    @Test
    fun `malformed success response is not classified as network error`() {
        val error = ApiResult.Error("BAD_RESPONSE", "Некоректна відповідь сервера", 0)
        assertFalse(error.isNetwork)
    }

    @Test
    fun `network failure is classified as network error`() {
        val error = ApiResult.Error("NETWORK", "Немає зв'язку з сервером", 0)
        assertTrue(error.isNetwork)
    }

    @Test
    fun `http error is not classified as network error`() {
        val error = ApiResult.Error("UNAUTHENTICATED", "Потрібна авторизація", 401)
        assertFalse(error.isNetwork)
    }
}
