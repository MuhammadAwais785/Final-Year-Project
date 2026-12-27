package com.silentscreensyndrome

import android.os.Bundle
import android.os.Handler
import android.os.HandlerThread
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.speech.tts.Voice
import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.common.LifecycleState
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

class OfflineSpeechPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext) =
    if (name == OfflineSpeechModule.NAME) OfflineSpeechModule(reactContext) else null

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    val name = OfflineSpeechModule.NAME
    mapOf(name to ReactModuleInfo(name, OfflineSpeechModule::class.java.name, false, false, false, false))
  }
}

// Android's JS speech library omits the installation and network flags and
// silently falls back to a default voice. Check and use the same engine here.
class OfflineSpeechModule(private val context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context), LifecycleEventListener {
  companion object { const val NAME = "OfflineSpeech" }

  private val thread = HandlerThread(NAME).apply { start() }
  private val worker = Handler(thread.looper)
  // Lifecycle callbacks run on the UI thread. Block queued speech immediately
  // on pause, even if the worker is still enumerating voices.
  @Volatile private var resumed = context.lifecycleState == LifecycleState.RESUMED
  private var engine: TextToSpeech? = null
  private var generation = 0L
  private var ready = false
  private val waiting = mutableListOf<Pair<String, Promise>>()
  private var sequence = 0L
  private var speaking: Promise? = null

  override fun getName() = NAME
  override fun initialize() {
    super.initialize()
    context.addLifecycleEventListener(this)
  }

  private fun Voice.usable(lang: String) =
    locale.language == lang && name.isNotBlank() && !isNetworkConnectionRequired &&
      TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED !in features

  private fun listVoices(lang: String, promise: Promise) {
    val voices = Arguments.createArray()
    if (ready && resumed) {
      runCatching {
        engine?.voices?.filter { it.usable(lang) }?.forEach { voice ->
          voices.pushMap(Arguments.createMap().apply {
            putString("identifier", voice.name)
            putString("language", voice.locale.toLanguageTag())
            putString("quality", if (voice.quality > Voice.QUALITY_NORMAL) "Enhanced" else "Default")
          })
        }
      }
    }
    promise.resolve(voices)
  }

  private val listener = object : UtteranceProgressListener() {
    override fun onStart(id: String) = Unit
    override fun onDone(id: String) = complete(id, true)
    @Deprecated("Required by UtteranceProgressListener")
    override fun onError(id: String) = complete(id, false)
    override fun onError(id: String, errorCode: Int) = complete(id, false)
    override fun onStop(id: String, interrupted: Boolean) = complete(id, false)
  }

  private fun complete(id: String, played: Boolean) {
    worker.post {
      if (id == sequence.toString()) {
        speaking?.resolve(played)
        speaking = null
      }
    }
  }

  private fun flushLookups() {
    waiting.forEach { (lang, promise) -> listVoices(lang, promise) }
    waiting.clear()
  }

  @ReactMethod
  fun getAvailableVoices(lang: String, promise: Promise) {
    worker.post {
      if (!resumed || ready) return@post listVoices(lang, promise)
      waiting.add(lang to promise)
      if (engine != null) return@post
      val current = ++generation
      try {
        engine = TextToSpeech(context.applicationContext) { status ->
          worker.post initialized@{
            if (current != generation) return@initialized
            ready = status == TextToSpeech.SUCCESS && resumed &&
              runCatching { engine?.setOnUtteranceProgressListener(listener) }.getOrNull() == TextToSpeech.SUCCESS
            if (ready) flushLookups() else release()
          }
        }
        worker.postDelayed({ if (generation == current && !ready) release() }, 4000)
      } catch (_: Exception) { release() }
    }
  }

  @ReactMethod
  fun speakOffline(text: String, language: String, voiceId: String, rate: Double, pitch: Double,
                   volume: Double, promise: Promise) {
    worker.post {
      stopCurrent()
      val tts = engine
      if (!ready || !resumed || tts == null) return@post promise.resolve(false)
      val id = (++sequence).toString()
      speaking = promise
      val accepted = runCatching {
        val selected = tts.voices?.firstOrNull { it.name == voiceId && it.usable(language) }
        // A voice may have been removed between discovery and playback.
        selected != null && tts.setVoice(selected) == TextToSpeech.SUCCESS &&
          tts.voice?.let { it.name == voiceId && it.usable(language) } == true &&
          tts.setSpeechRate(rate.toFloat()) == TextToSpeech.SUCCESS &&
          tts.setPitch(pitch.toFloat()) == TextToSpeech.SUCCESS && resumed &&
          tts.speak(text, TextToSpeech.QUEUE_FLUSH, Bundle().apply {
            putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, volume.toFloat())
          }, id) == TextToSpeech.SUCCESS
      }.getOrDefault(false)
      if (!accepted) stopCurrent()
    }
  }

  private fun stopCurrent() {
    if (speaking == null) return
    runCatching { engine?.stop() }
    speaking?.resolve(false)
    speaking = null
  }

  @ReactMethod fun stop(promise: Promise) {
    worker.post { stopCurrent(); promise.resolve(null) }
  }

  private fun release() {
    generation++
    ready = false
    stopCurrent()
    runCatching { engine?.shutdown() }
    engine = null
    flushLookups()
  }

  override fun onHostPause() {
    resumed = false
    worker.post { release() }
  }
  override fun onHostDestroy() = onHostPause()
  override fun onHostResume() { resumed = context.lifecycleState == LifecycleState.RESUMED }
  override fun invalidate() {
    resumed = false
    context.removeLifecycleEventListener(this)
    worker.post { release(); thread.quitSafely() }
    super.invalidate()
  }
}
