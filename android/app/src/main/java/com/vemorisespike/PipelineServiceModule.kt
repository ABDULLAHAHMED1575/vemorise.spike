package com.vemorisespike

import android.content.Intent
import android.os.Build
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class PipelineServiceModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName() = "PipelineService"

  @ReactMethod
  fun start(title: String, text: String, promise: Promise) {
    try {
      val context = reactApplicationContext
      val intent = Intent(context, PipelineForegroundService::class.java).apply {
        putExtra(PipelineForegroundService.EXTRA_TITLE, title)
        putExtra(PipelineForegroundService.EXTRA_TEXT, text)
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        context.startForegroundService(intent)
      } else {
        context.startService(intent)
      }
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("PIPELINE_SERVICE_START_FAILED", e.message, e)
    }
  }

  @ReactMethod
  fun stop(promise: Promise) {
    try {
      val context = reactApplicationContext
      context.stopService(Intent(context, PipelineForegroundService::class.java))
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("PIPELINE_SERVICE_STOP_FAILED", e.message, e)
    }
  }
}
