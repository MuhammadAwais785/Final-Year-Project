package com.silentscreensyndrome

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.os.Build
import androidx.core.app.NotificationManagerCompat
import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import java.util.concurrent.atomic.AtomicReference

class ParentNotificationsPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext) =
    if (name == ParentNotifications.NAME) ParentNotifications(reactContext) else null

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    val name = ParentNotifications.NAME
    mapOf(name to ReactModuleInfo(name, ParentNotifications::class.java.name, false, false, false, false))
  }
}

class ParentNotifications(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  companion object {
    const val NAME = "ParentNotifications"
    const val EXTRA = "com.silentscreensyndrome.PARENT_ALERT"
    const val CHANNEL = "parent_check"
    val validId = Regex("[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}")
    val pending = AtomicReference<String?>(null)

    fun enabled(context: Context): Boolean {
      if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return false
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return true
      val manager = context.getSystemService(NotificationManager::class.java) ?: return false
      val channel = NotificationChannel(CHANNEL, context.getString(R.string.parent_channel), NotificationManager.IMPORTANCE_LOW)
      channel.setSound(null, null)
      channel.enableVibration(false)
      manager.createNotificationChannel(channel)
      return manager.getNotificationChannel(CHANNEL)?.importance != NotificationManager.IMPORTANCE_NONE
    }
  }

  override fun getName() = NAME

  @ReactMethod
  fun consumeTap(promise: Promise) = promise.resolve(pending.getAndSet(null))

  @ReactMethod
  fun isConfigured(promise: Promise) = promise.resolve(FirebaseApp.getApps(context).isNotEmpty())

  @ReactMethod
  fun getToken(request: Boolean, promise: Promise) {
    if (!enabled(context)) {
      promise.reject("blocked", "Notifications disabled")
      return
    }
    try {
      FirebaseMessaging.getInstance().token.addOnCompleteListener { task ->
        if (task.isSuccessful) promise.resolve(task.result)
        else promise.reject("failed", "Registration unavailable")
      }
    } catch (_: IllegalStateException) {
      promise.reject("unavailable", "Firebase unavailable")
    }
  }
}
