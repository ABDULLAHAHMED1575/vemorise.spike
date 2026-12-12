package com.vemorisespike

import android.graphics.Color
import android.graphics.Matrix
import android.text.SpannableString
import android.text.style.AbsoluteSizeSpan
import android.text.style.BackgroundColorSpan
import android.text.style.ForegroundColorSpan
import androidx.annotation.OptIn
import androidx.media3.common.Effect
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.MatrixTransformation
import androidx.media3.effect.OverlayEffect
import androidx.media3.effect.StaticOverlaySettings
import androidx.media3.effect.TextOverlay
import androidx.media3.effect.TextureOverlay
import androidx.media3.transformer.Composition
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.Transformer
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.google.common.collect.ImmutableList

/**
 * Combines a storyboard's keyframe images (with a Ken Burns pan/zoom and a
 * burned-in caption per keyframe) and a voiceover track into one MP4, via
 * Android's own Jetpack Media3 Transformer instead of FFmpeg: no GPL
 * licensing risk, and no dependency on the ffmpeg-kit project, which was
 * already retired once upstream.
 */
@OptIn(markerClass = [UnstableApi::class])
class VideoComposerModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName() = "VideoComposer"

  @ReactMethod
  fun composeVideo(
    keyframePaths: ReadableArray,
    durationsMs: ReadableArray,
    captions: ReadableArray,
    audioPath: String,
    outputPath: String,
    promise: Promise,
  ) {
    try {
      val context = reactApplicationContext

      val imageItems = (0 until keyframePaths.size()).map { i ->
        val path = keyframePaths.getString(i)!!
        val durationMs = durationsMs.getDouble(i).toLong()
        val durationUs = durationMs * 1000L
        val caption = captions.getString(i) ?: ""

        val mediaItem =
          MediaItem.Builder()
            .setUri("file://$path")
            .setImageDurationMs(durationMs)
            .build()

        val videoEffects: List<Effect> =
          if (caption.isNotBlank()) {
            listOf(kenBurnsEffect(durationUs, i), captionOverlay(caption))
          } else {
            listOf(kenBurnsEffect(durationUs, i))
          }

        EditedMediaItem.Builder(mediaItem)
          .setDurationUs(durationUs)
          .setFrameRate(30)
          .setEffects(Effects(ImmutableList.of(), ImmutableList.copyOf(videoEffects)))
          .build()
      }
      val imageSequence = EditedMediaItemSequence.Builder(imageItems).build()

      val audioItem = EditedMediaItem.Builder(MediaItem.fromUri("file://$audioPath")).build()
      val audioSequence = EditedMediaItemSequence.Builder(listOf(audioItem)).build()

      val composition =
        Composition.Builder(ImmutableList.of(imageSequence, audioSequence)).build()

      val transformer =
        Transformer.Builder(context)
          .setVideoMimeType(MimeTypes.VIDEO_H264)
          .setAudioMimeType(MimeTypes.AUDIO_AAC)
          .addListener(
            object : Transformer.Listener {
              override fun onCompleted(composition: Composition, exportResult: ExportResult) {
                promise.resolve(outputPath)
              }

              override fun onError(
                composition: Composition,
                exportResult: ExportResult,
                exportException: ExportException,
              ) {
                promise.reject("EXPORT_FAILED", exportException.message, exportException)
              }
            },
          )
          .build()

      transformer.start(composition, outputPath)
    } catch (e: Exception) {
      promise.reject("COMPOSE_FAILED", e.message, e)
    }
  }

  /**
   * Alternates zoom-in/zoom-out with a slight left/right pan per keyframe,
   * so a multi-keyframe storyboard doesn't look identical beat to beat.
   */
  private fun kenBurnsEffect(durationUs: Long, beatIndex: Int): MatrixTransformation {
    val zoomIn = beatIndex % 2 == 0
    val startScale = if (zoomIn) 1.0f else 1.15f
    val endScale = if (zoomIn) 1.15f else 1.0f
    val panX = if (beatIndex % 4 < 2) 0.04f else -0.04f

    return MatrixTransformation { presentationTimeUs ->
      val progress = (presentationTimeUs.toFloat() / durationUs.toFloat()).coerceIn(0f, 1f)
      val scale = startScale + (endScale - startScale) * progress
      val matrix = Matrix()
      matrix.postScale(scale, scale)
      matrix.postTranslate(panX * progress, 0f)
      matrix
    }
  }

  /** Burns the given caption text near the bottom of the frame. */
  private fun captionOverlay(caption: String): OverlayEffect {
    val spannable = SpannableString(caption)
    spannable.setSpan(ForegroundColorSpan(Color.WHITE), 0, caption.length, 0)
    spannable.setSpan(BackgroundColorSpan(Color.argb(160, 0, 0, 0)), 0, caption.length, 0)
    // Pixel size relative to the (small, 512px-wide) keyframe source images —
    // TextOverlay's own default (100px) and StaticOverlaySettings' scale
    // didn't noticeably shrink the rendered text, so the font size is forced
    // directly via a span instead.
    spannable.setSpan(AbsoluteSizeSpan(28, false), 0, caption.length, 0)

    val settings =
      StaticOverlaySettings.Builder().setBackgroundFrameAnchor(0f, -0.8f).build()
    val textOverlay = TextOverlay.createStaticTextOverlay(spannable, settings)

    return OverlayEffect(ImmutableList.of<TextureOverlay>(textOverlay))
  }
}
