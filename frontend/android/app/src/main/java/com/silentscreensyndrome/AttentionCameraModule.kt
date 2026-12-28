package com.silentscreensyndrome

import android.Manifest
import android.content.pm.PackageManager
import android.os.SystemClock
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.face.Face
import com.google.mlkit.vision.face.FaceDetection
import com.google.mlkit.vision.face.FaceDetector
import com.google.mlkit.vision.face.FaceDetectorOptions

class AttentionCameraPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext) =
    if (name == AttentionCameraModule.NAME) AttentionCameraModule(reactContext) else null

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    val name = AttentionCameraModule.NAME
    mapOf(name to ReactModuleInfo(name, AttentionCameraModule::class.java.name, false, false, false, false))
  }
}

// The module only owns its ImageAnalysis use case. No preview, recordings,
// face identifiers or image buffers cross the bridge. All ownership changes
// and detector completions run on the main executor.
class AttentionCameraModule(private val context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context), LifecycleEventListener {
  companion object { const val NAME = "AttentionCamera" }

  private val main = ContextCompat.getMainExecutor(context)
  private var token: String? = null
  private var provider: ProcessCameraProvider? = null
  private var analysis: ImageAnalysis? = null
  private var detector: FaceDetector? = null
  private var lastSample = 0L

  override fun getName() = NAME
  override fun initialize() {
    super.initialize()
    context.addLifecycleEventListener(this)
  }

  @ReactMethod fun addListener(event: String) = Unit
  @ReactMethod fun removeListeners(count: Double) = Unit

  private fun allowed(owner: LifecycleOwner) =
    owner.lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED) &&
      ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED

  @ReactMethod
  fun start(id: String, sampleMs: Double) {
    main.execute {
      release()
      token = id
      val owner = context.currentActivity as? LifecycleOwner
      if (owner == null || !allowed(owner)) {
        unavailable(id)
        return@execute
      }
      try {
        val future = ProcessCameraProvider.getInstance(context)
        future.addListener({
          if (token != id) return@addListener
          try {
            val camera = future.get()
            val front = CameraSelector.DEFAULT_FRONT_CAMERA
            if (!allowed(owner) || !camera.hasCamera(front)) {
              unavailable(id)
              return@addListener
            }
            provider = camera
            val options = FaceDetectorOptions.Builder()
              .setPerformanceMode(FaceDetectorOptions.PERFORMANCE_MODE_FAST)
              .setLandmarkMode(FaceDetectorOptions.LANDMARK_MODE_ALL)
              .setClassificationMode(FaceDetectorOptions.CLASSIFICATION_MODE_ALL)
              .build()
            val model = FaceDetection.getClient(options)
            detector = model
            val stream = ImageAnalysis.Builder()
              .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).build()
            analysis = stream
            val interval = sampleMs.toLong().coerceIn(200L, 500L)
            stream.setAnalyzer(main) { frame -> analyze(id, model, frame, interval) }
            camera.bindToLifecycle(owner, front, stream)
          } catch (_: Exception) { unavailable(id) }
        }, main)
      } catch (_: Exception) { unavailable(id) }
    }
  }

  @androidx.annotation.OptIn(androidx.camera.core.ExperimentalGetImage::class)
  private fun analyze(id: String, model: FaceDetector, frame: ImageProxy, interval: Long) {
    val now = SystemClock.elapsedRealtime()
    if (token != id || now - lastSample < interval) {
      frame.close()
      return
    }
    lastSample = now
    val at = System.currentTimeMillis().toDouble()
    try {
      val image = frame.image
      if (image == null) {
        frame.close()
        emit(id, at, "unclear")
        return
      }
      val input = InputImage.fromMediaImage(image, frame.imageInfo.rotationDegrees)
      // ML Kit performs inference asynchronously. The proxy must stay open until completion.
      model.process(input).addOnCompleteListener(main) { task ->
        try {
          if (token == id) {
            if (!task.isSuccessful) unavailable(id)
            else {
              val faces = task.result
              val face = faces.singleOrNull()
              when {
                faces.isEmpty() -> emit(id, at, "missing")
                face == null -> emit(id, at, "multiple")
                face.boundingBox.width() < 100 || face.boundingBox.height() < 100 ->
                  emit(id, at, "unclear")
                else -> emit(id, at, "single", face)
              }
            }
          }
        } finally { frame.close() }
      }
    } catch (_: Exception) {
      frame.close()
      unavailable(id)
    }
  }

  private fun emit(id: String, at: Double, state: String, face: Face? = null) {
    if (token != id || !context.hasActiveReactInstance()) return
    context.emitDeviceEvent("SilentScreenHeadPose", Arguments.createMap().apply {
      putString("token", id)
      putDouble("at", at)
      putString("faceState", state)
      if (state == "unavailable") putBoolean("unavailable", true)
      if (face != null) {
        putDouble("yaw", face.headEulerAngleY.toDouble())
        putDouble("pitch", face.headEulerAngleX.toDouble())
        putDouble("roll", face.headEulerAngleZ.toDouble())
        // ML Kit returns nullable probabilities. No image, landmark coordinates or IDs.
        face.smilingProbability?.let { putDouble("smile", it.toDouble()) }
        face.leftEyeOpenProbability?.let { putDouble("leftEyeOpen", it.toDouble()) }
        face.rightEyeOpenProbability?.let { putDouble("rightEyeOpen", it.toDouble()) }
      }
    })
  }

  private fun unavailable(id: String) {
    if (token != id) return
    emit(id, System.currentTimeMillis().toDouble(), "unavailable")
    release()
  }

  @ReactMethod fun stop(id: String) { main.execute { if (token == id) release() } }

  private fun release() {
    token = null
    analysis?.let {
      it.clearAnalyzer()
      provider?.unbind(it)
    }
    analysis = null
    provider = null
    detector?.close()
    detector = null
    lastSample = 0L
  }

  override fun onHostPause() = release()
  override fun onHostDestroy() = release()
  override fun onHostResume() = Unit
  override fun invalidate() {
    context.removeLifecycleEventListener(this)
    main.execute { release() }
    super.invalidate()
  }
}
