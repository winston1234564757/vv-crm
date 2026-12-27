package com.vvcrm.lifeos.network

import java.net.ServerSocket
import java.net.InetAddress
import kotlin.concurrent.thread
import java.util.concurrent.atomic.AtomicReference
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.*
import org.junit.Assert.*
import org.junit.Test

class WalletApiTest {
    @Test fun walletAndExpenseOnLocalServer() {
        val server = ServerSocket(0,2,InetAddress.getByName("127.0.0.1"))
        val request = AtomicReference("")
        val worker = thread(isDaemon=true) { repeat(2) { server.accept().use { socket ->
            val reader=socket.getInputStream().bufferedReader()
            val first=reader.readLine().substringBefore(" HTTP")
            val headers=generateSequence { reader.readLine() }.takeWhile { it.isNotEmpty() }
                .associate { it.substringBefore(':').lowercase() to it.substringAfter(':').trim() }
            val payload=CharArray(headers["content-length"]?.toInt() ?: 0) { reader.read().toChar() }
            val reading = first.startsWith("GET")
            val data = if (reading) """{"data":{"date":"2026-12-27","accounts":[{"id":"card","name":"Картка","balance":5000}],
                "balance":5000,"income":0,"expense":1500,"week":[0,0,0,0,0,0,1500],"debts":[],
                "categories":[],"principal":0,"owed":0,"recent":[]}}""" else """{"data":{"transaction":{"id":"a"}}}"""
            request.set(first+" "+headers["authorization"]+" "+String(payload))
            val bytes=data.toByteArray()
            socket.getOutputStream().use {
                val status=if(reading) "200 OK" else "201 Created"
                it.write("HTTP/1.1 $status\r\nConnection: close\r\nContent-Length: ${bytes.size}\r\n\r\n".toByteArray())
                it.write(bytes)
            }
        } } }
        try {
            runBlocking {
                val client=LifeApiClient("http://127.0.0.1:"+server.localPort)
                val read=client.wallet("test") as ApiResult.Success
                assertEquals(5000L,read.value.accounts.single().balance)
                assertEquals("Картка",read.value.accounts.single().name)
                assertTrue(request.get().startsWith("GET /api/life/overview Bearer test"))
                val result=client.record("test","transactions",buildJsonObject { put("amount_minor",1500) })
                assertTrue(result is ApiResult.Success)
                assertEquals("""POST /api/life/transactions Bearer test {"amount_minor":1500}""",request.get())
            }
        } finally {
            server.close()
            worker.join(1000)
        }
    }
}
