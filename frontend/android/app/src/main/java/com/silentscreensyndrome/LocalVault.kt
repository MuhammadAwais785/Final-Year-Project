package com.silentscreensyndrome

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.security.KeyStore
import java.util.concurrent.Executors
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

// A single worker also serializes initial key provisioning. The key never enters JS.
class LocalVault(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  companion object {
    const val NAME = "LocalVault"
    private const val ALIAS = "silent.progress.v1"
    private val worker = Executors.newSingleThreadExecutor()
  }
  override fun getName() = NAME

  private fun key(create: Boolean): SecretKey {
    val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    val saved = store.getKey(ALIAS, null)
    if (saved is SecretKey) return saved
    check(create && !store.containsAlias(ALIAS))
    val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
    generator.init(KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
      .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
      .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
      .setKeySize(256)
      .build())
    return generator.generateKey()
  }

  @ReactMethod
  fun transform(name: String, value: String, seal: Boolean, provision: Boolean, promise: Promise) {
    worker.execute {
      try {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        val secret = key(seal && provision)
        val aad = name.toByteArray(Charsets.UTF_8)
        if (seal) {
          cipher.init(Cipher.ENCRYPT_MODE, secret)
          cipher.updateAAD(aad)
          check(cipher.iv.size == 12)
          promise.resolve(Base64.encodeToString(cipher.iv + cipher.doFinal(value.toByteArray(Charsets.UTF_8)), Base64.NO_WRAP))
        } else {
          val bytes = Base64.decode(value, Base64.NO_WRAP)
          require(bytes.size >= 28)
          cipher.init(Cipher.DECRYPT_MODE, secret, GCMParameterSpec(128, bytes, 0, 12))
          cipher.updateAAD(aad)
          promise.resolve(String(cipher.doFinal(bytes, 12, bytes.size - 12), Charsets.UTF_8))
        }
      } catch (_: Exception) {
        promise.reject("LOCAL_VAULT", "Protected storage unavailable")
      }
    }
  }
}
