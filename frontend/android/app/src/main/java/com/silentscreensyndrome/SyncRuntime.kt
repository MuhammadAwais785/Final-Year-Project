package com.silentscreensyndrome

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import java.util.UUID

class SyncPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext) = when (name) {
    LocalVault.NAME -> LocalVault(reactContext)
    SyncRuntime.NAME -> SyncRuntime(reactContext)
    else -> null
  }
  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    mapOf(LocalVault.NAME to LocalVault::class.java, SyncRuntime.NAME to SyncRuntime::class.java)
      .mapValues { (name, type) -> ReactModuleInfo(name, type.name, false, false, false, false) }
  }
}

class SyncRuntime(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  companion object {
    const val NAME = "SyncRuntime"
    const val JOB_ID = 8001
    private val main = Handler(Looper.getMainLooper())
    var pending: String? = null
    var complete: ((Boolean) -> Unit)? = null
  }

  override fun getName() = NAME

  @ReactMethod
  fun battery(promise: Promise) {
    val state = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
    val level = state?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
    val scale = state?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
    val plugged = state?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0
    promise.resolve(if (level < 0 || scale <= 0 || plugged != 0) 100.0 else 100.0 * level / scale)
  }

  @ReactMethod
  fun schedule(enabled: Boolean, promise: Promise) {
    try {
      val scheduler = context.getSystemService(Context.JOB_SCHEDULER_SERVICE) as JobScheduler
      if (!enabled) scheduler.cancel(JOB_ID)
      else if (scheduler.getPendingJob(JOB_ID) == null) {
        val job = JobInfo.Builder(JOB_ID, ComponentName(context, ProgressSyncJob::class.java))
          .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
          .setPeriodic(15 * 60 * 1000L)
          .setPersisted(true)
        if (Build.VERSION.SDK_INT >= 26) job.setRequiresBatteryNotLow(true)
        check(scheduler.schedule(job.build()) == JobScheduler.RESULT_SUCCESS)
      }
      promise.resolve(true)
    } catch (_: Exception) {
      promise.reject("JOB", "Background sync unavailable")
    }
  }

  @ReactMethod
  fun pendingJob(promise: Promise) { main.post { promise.resolve(pending) } }

  @ReactMethod
  fun finishJob(id: String, success: Boolean) {
    main.post { if (id == pending) complete?.invoke(success) }
  }
}

// Start the existing React host without opening an Activity. The JS entry point
// consumes a pending job on a cold launch and listens for later wake-ups.
class ProgressSyncJob : JobService() {
  private val handler = Handler(Looper.getMainLooper())
  private var current: JobParameters? = null

  override fun onStartJob(params: JobParameters): Boolean {
    val host = (application as MainApplication).reactHost
    val id = UUID.randomUUID().toString()
    current = params
    SyncRuntime.pending = id
    SyncRuntime.complete = { success ->
      if (current === params) {
        clear()
        jobFinished(params, !success)
      }
    }
    handler.postDelayed({ if (current === params) SyncRuntime.complete?.invoke(false) }, 90000)
    val react = host.currentReactContext
    if (react == null) host.start() else react.emitDeviceEvent("silentSyncWake")
    return true
  }

  override fun onStopJob(params: JobParameters): Boolean {
    if (current?.jobId == params.jobId) clear()
    return true
  }

  private fun clear() {
    val id = SyncRuntime.pending
    handler.removeCallbacksAndMessages(null)
    current = null
    SyncRuntime.pending = null
    SyncRuntime.complete = null
    (application as MainApplication).reactHost.currentReactContext?.emitDeviceEvent("silentSyncStop", id)
  }
}
