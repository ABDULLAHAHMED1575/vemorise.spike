package com.vemorisespike

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat

/**
 * Keeps the app process alive while a pipeline step (script, voiceover,
 * keyframe or video generation) runs on the JS thread, so Android — and
 * aggressive OEM battery optimizers (Xiaomi/Oppo/Vivo) — don't kill the
 * process if the user backgrounds the app mid-generation. Does no work of
 * its own: JS starts it right before a generation call and stops it right
 * after, via PipelineServiceModule.
 */
class PipelineForegroundService : Service() {

  companion object {
    const val CHANNEL_ID = "pipeline_execution"
    const val NOTIFICATION_ID = 42
    const val EXTRA_TITLE = "title"
    const val EXTRA_TEXT = "text"
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val title = intent?.getStringExtra(EXTRA_TITLE) ?: "Vemorise"
    val text = intent?.getStringExtra(EXTRA_TEXT) ?: "Generating..."

    createChannel()
    val notification = buildNotification(title, text)

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      startForeground(
        NOTIFICATION_ID,
        notification,
        ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC,
      )
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }

    // Not sticky: JS owns the start/stop lifecycle around each generation
    // call. If the OS kills the whole process anyway, there's no JS left
    // to resume into, so auto-restarting this service alone would be
    // pointless.
    return START_NOT_STICKY
  }

  private fun buildNotification(title: String, text: String): Notification =
    NotificationCompat.Builder(this, CHANNEL_ID)
      .setContentTitle(title)
      .setContentText(text)
      .setSmallIcon(android.R.drawable.ic_popup_sync)
      .setOngoing(true)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .build()

  private fun createChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val manager = getSystemService(NotificationManager::class.java)
      if (manager.getNotificationChannel(CHANNEL_ID) == null) {
        val channel = NotificationChannel(
          CHANNEL_ID,
          "Video generation",
          NotificationManager.IMPORTANCE_LOW,
        )
        manager.createNotificationChannel(channel)
      }
    }
  }
}
