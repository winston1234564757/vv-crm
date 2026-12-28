package com.vvcrm.lifeos.data

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

@Serializable internal data class QueuedWalletRecord(
    val owner: String,
    val id: String,
    val body: JsonObject,
    val category: JsonObject?,
    val label: String,
    val blocked: String? = null,
)

@Serializable internal data class CachedWallet(val owner: String, val value: Wallet, val cachedAt: Long)

@Serializable internal data class WalletJournal(
    val wallet: CachedWallet? = null,
    val records: List<QueuedWalletRecord> = emptyList(),
) {
    fun enqueue(record: QueuedWalletRecord): WalletJournal {
        val existing = records.firstOrNull { it.owner == record.owner && it.id == record.id }
        if (existing != null) {
            require(existing.body == record.body && existing.category == record.category)
            return this
        }
        require(records.count { it.owner == record.owner } < 100)
        return copy(records = records + record)
    }

    fun remove(owner: String, id: String) = copy(records = records.filterNot { it.owner == owner && it.id == id })

    fun block(owner: String, id: String, message: String) = copy(records = records.map {
        if (it.owner == owner && it.id == id) it.copy(blocked = message) else it
    })
}

// The ledger snapshot and drafts stay encrypted even if app preferences are copied off the device.
internal object WalletJournalCipher {
    private const val keyAlias = "life_os_wallet_journal_v1"
    private const val algorithm = "AES/GCM/NoPadding"

    private fun key(create: Boolean): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getKey(keyAlias, null) as? SecretKey)?.let { return it }
        check(create)
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
            init(KeyGenParameterSpec.Builder(keyAlias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build())
            generateKey()
        }
    }

    fun encrypt(plain: String): String = Cipher.getInstance(algorithm).run {
        init(Cipher.ENCRYPT_MODE, key(create = true))
        val ciphertext = doFinal(plain.toByteArray(Charsets.UTF_8))
        Base64.encodeToString(iv + ciphertext, Base64.NO_WRAP)
    }

    fun decrypt(encoded: String): String = Cipher.getInstance(algorithm).run {
        val bytes = Base64.decode(encoded, Base64.NO_WRAP)
        require(bytes.size >= 28)
        init(Cipher.DECRYPT_MODE, key(create = false), GCMParameterSpec(128, bytes.copyOfRange(0, 12)))
        doFinal(bytes.copyOfRange(12, bytes.size)).toString(Charsets.UTF_8)
    }
}
