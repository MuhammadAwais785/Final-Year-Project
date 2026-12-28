package com.silentscreensyndrome

import android.os.Build
import android.content.Intent
import android.os.Bundle
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

class MainActivity : ReactActivity() {

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
    captureParentAlert(intent)
    // Recents can capture the window before React renders the privacy cover.
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      setRecentsScreenshotEnabled(false)
    }
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    captureParentAlert(intent)
  }

  private fun captureParentAlert(intent: Intent) {
    val id = intent.getStringExtra(ParentNotifications.EXTRA) ?: return
    intent.removeExtra(ParentNotifications.EXTRA)
    if (!ParentNotifications.validId.matches(id)) return
    ParentNotifications.pending.set(id)
    (application as MainApplication).reactHost.currentReactContext?.emitDeviceEvent("silentScreenParentAlert")
  }

  override fun onStop() {
    // Android can pause us for a permission dialog. Losing visibility also stops the Activity.
    (application as MainApplication).reactHost.currentReactContext
        ?.emitDeviceEvent("silentScreenActivityStopped")
    super.onStop()
  }

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "SilentScreenSyndrome"

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)
}
