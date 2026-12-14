package com.vemorisespike

import android.app.ActivityManager
import android.content.Context
import android.os.Build
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/**
 * Reports physical RAM and SoC identity so the app can warn before loading a
 * model the device can't realistically hold (the Model Manager's RAM
 * warnings depend on this). Free storage is read separately in JS via
 * react-native-fs's getFSInfo, which already covers it.
 */
class DeviceProfilerModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName() = "DeviceProfiler"

  @ReactMethod
  fun getMemoryInfo(promise: Promise) {
    try {
      val activityManager =
        reactApplicationContext.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
      val memoryInfo = ActivityManager.MemoryInfo()
      activityManager.getMemoryInfo(memoryInfo)

      val result = Arguments.createMap()
      result.putDouble("totalRamBytes", memoryInfo.totalMem.toDouble())
      result.putDouble("availableRamBytes", memoryInfo.availMem.toDouble())
      result.putBoolean("lowMemory", memoryInfo.lowMemory)
      result.putString("hardware", Build.HARDWARE)
      result.putInt("androidSdkInt", Build.VERSION.SDK_INT)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        result.putString("socModel", Build.SOC_MODEL)
        result.putString("socManufacturer", Build.SOC_MANUFACTURER)
      } else {
        result.putNull("socModel")
        result.putNull("socManufacturer")
      }
      promise.resolve(result)
    } catch (e: Exception) {
      promise.reject("MEMORY_INFO_FAILED", e.message, e)
    }
  }
}
