package com.silentscreensyndrome

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.CancellationSignal
import android.os.Handler
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.print.PageRange
import android.print.PrintAttributes
import android.print.PrintDocumentAdapter
import android.print.PrintDocumentInfo
import android.print.PrintManager
import androidx.core.content.FileProvider
import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import org.json.JSONArray
import java.io.File
import java.io.FileNotFoundException
import java.io.IOException
import java.util.concurrent.Executors

class ReportProvider : FileProvider()

class ReportPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext) =
    if (name == ReportFiles.NAME) ReportFiles(reactContext) else null

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    mapOf(ReportFiles.NAME to ReactModuleInfo(ReportFiles.NAME, ReportFiles::class.java.name, false, false, false, false))
  }
}

class ReportFiles(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  companion object {
    const val NAME = "ReportFiles"
    private const val SAVE = 5813
    private val worker = Executors.newSingleThreadExecutor()
    private const val PDF = "application/pdf"
  }

  override fun getName() = NAME
  private val pdf = ReportPdf(context)
  private val main = Handler(Looper.getMainLooper())
  private var saving: Pair<File, Promise>? = null
  private val picker = object : BaseActivityEventListener() {
    override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
      if (requestCode != SAVE) return
      val (file, promise) = saving ?: return
      saving = null
      val uri = data?.data
      if (resultCode != Activity.RESULT_OK || uri == null) return promise.resolve("cancelled")
      work(promise) {
        val out = context.contentResolver.openOutputStream(uri, "w") ?: throw IOException()
        out.use { dest -> file.inputStream().use { it.copyTo(dest) } }
        "saved"
      }
    }
  }

  init { context.addActivityEventListener(picker) }

  override fun invalidate() {
    context.removeActivityEventListener(picker)
    saving = null
    super.invalidate()
  }

  private fun report(name: String): File {
    require(Regex("Silent-Screen-[0-9]+-[a-z0-9]+[.]pdf").matches(name))
    val dir = File(context.cacheDir, "ss-reports")
    if (!dir.isDirectory && !dir.mkdirs()) throw IOException()
    return File(dir, name)
  }

  private fun work(promise: Promise, action: () -> String) {
    worker.execute {
      try {
        promise.resolve(action())
      } catch (error: Exception) {
        val code = when {
          error.message?.contains("ENOSPC") == true -> "FULL"
          error is FileNotFoundException -> "MISSING"
          error is IOException -> "STORAGE"
          else -> "RENDER"
        }
        promise.reject(code, "Report unavailable")
      }
    }
  }

  @ReactMethod
  fun render(name: String, json: String, promise: Promise) = work(promise) {
    val file = report(name)
    pdf.write(file, JSONArray(json))
    file.name
  }

  @ReactMethod
  fun preview(name: String, index: Int, promise: Promise) = work(promise) {
    pdf.preview(report(name), index)
  }

  @ReactMethod
  fun present(name: String, channel: String, promise: Promise) {
    main.post {
      val activity = context.currentActivity
      if (activity == null || activity.isFinishing || !activity.hasWindowFocus() || saving != null) {
        promise.reject("BUSY", "No active report window")
        return@post
      }
      try {
        val file = report(name)
        if (!file.isFile) throw FileNotFoundException()
        when (channel) {
          "save" -> {
            val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).setType(PDF)
              .addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_TITLE, file.name)
            saving = file to promise
            activity.startActivityForResult(intent, SAVE)
            return@post
          }
          "print" -> {
            val manager = activity.getSystemService(Context.PRINT_SERVICE) as? PrintManager
              ?: throw ActivityNotFoundException()
            val job = manager.print(file.name, ReportPrintAdapter(file), null)
            if (job == null) throw ActivityNotFoundException()
          }
          else -> share(activity, file, channel)
        }
        // Android cannot confirm delivery once the other app takes control.
        promise.resolve("started")
      } catch (_: FileNotFoundException) {
        promise.reject("MISSING", "Report has expired")
      } catch (_: Exception) {
        saving = null
        promise.reject("UNAVAILABLE", "Channel unavailable")
      }
    }
  }

  private fun share(activity: Activity, file: File, channel: String) {
    val uri = FileProvider.getUriForFile(context, context.packageName + ".reports", file)
    val send = Intent(Intent.ACTION_SEND).setType(PDF).putExtra(Intent.EXTRA_STREAM, uri)
      .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    send.clipData = ClipData.newUri(context.contentResolver, file.name, uri)
    val packages = when (channel) {
      "whatsapp" -> listOf("com.whatsapp", "com.whatsapp.w4b")
      "email" -> activity.packageManager.queryIntentActivities(
        Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:")), 0
      ).map { it.activityInfo.packageName }.distinct()
      "share" -> return activity.startActivity(Intent.createChooser(send, null))
      else -> throw ActivityNotFoundException()
    }
    val targets = packages.map { Intent(send).setPackage(it) }
      .filter { it.resolveActivity(activity.packageManager) != null }
    val first = targets.firstOrNull() ?: throw ActivityNotFoundException()
    activity.startActivity(if (targets.size == 1) first else Intent.createChooser(first, null)
      .putExtra(Intent.EXTRA_INITIAL_INTENTS, targets.drop(1).toTypedArray()))
  }

  private class ReportPrintAdapter(private val file: File) : PrintDocumentAdapter() {
    override fun onLayout(old: PrintAttributes?, attributes: PrintAttributes, signal: CancellationSignal,
                          callback: LayoutResultCallback, extras: android.os.Bundle?) {
      if (signal.isCanceled) return callback.onLayoutCancelled()
      callback.onLayoutFinished(PrintDocumentInfo.Builder(file.name)
        .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT).build(), old != attributes)
    }
    override fun onWrite(pages: Array<out PageRange>, destination: ParcelFileDescriptor,
                         signal: CancellationSignal, callback: WriteResultCallback) {
      worker.execute {
        try {
          ParcelFileDescriptor.AutoCloseOutputStream(destination).use { out ->
            file.inputStream().use { input ->
              val buffer = ByteArray(16384)
              while (!signal.isCanceled) {
                val n = input.read(buffer)
                if (n < 0) break
                out.write(buffer, 0, n)
              }
            }
          }
          if (signal.isCanceled) callback.onWriteCancelled()
          else callback.onWriteFinished(arrayOf(PageRange.ALL_PAGES))
        } catch (_: IOException) {
          callback.onWriteFailed(null)
        }
      }
    }
  }
}
