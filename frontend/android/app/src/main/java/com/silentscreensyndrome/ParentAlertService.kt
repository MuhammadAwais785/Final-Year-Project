package com.silentscreensyndrome

import android.app.PendingIntent
import android.content.Intent
import android.net.Uri
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

class ParentAlertService : FirebaseMessagingService() {
  override fun onMessageReceived(message: RemoteMessage) {
    val data = message.data
    if (data["kind"] != "parent_check" || !ParentNotifications.enabled(this)) return
    val id = data["eventId"]?.takeIf(ParentNotifications.validId::matches) ?: return
    val body = data["body"]?.takeIf { it.isNotBlank() } ?: return
    val intent = Intent(this, MainActivity::class.java).apply {
      // Distinct intent identity even if multiple episodes are on the notification tray.
      this.data = Uri.fromParts("silent-screen-parent", id, null)
      putExtra(ParentNotifications.EXTRA, id)
      addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP)
    }
    val tap = PendingIntent.getActivity(this, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val notification = NotificationCompat.Builder(this, ParentNotifications.CHANNEL)
      .setSmallIcon(R.drawable.ic_parent_check)
      .setContentTitle(getString(R.string.app_name))
      .setContentText(body)
      .setStyle(NotificationCompat.BigTextStyle().bigText(body))
      .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
      .setContentIntent(tap)
      .setAutoCancel(true)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .build()
    try {
      NotificationManagerCompat.from(this).notify(id, 7, notification)
    } catch (_: SecurityException) {
      // Permission may have changed since the check. The portal retains the episode.
    }
  }
}
