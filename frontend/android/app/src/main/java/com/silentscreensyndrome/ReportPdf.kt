package com.silentscreensyndrome

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import android.util.Base64
import org.json.JSONArray
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException

// Confined to the report worker. Use the same typefaces as the mobile interface.
internal class ReportPdf(private val context: Context) {
  private val fonts = mutableMapOf<String, Typeface>()
  private val logo by lazy { checkNotNull(BitmapFactory.decodeResource(context.resources, R.drawable.report_logo)) }
  private val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
  private val arabic = Regex("[\\u0600-\\u06ff\\u0750-\\u077f]")

  fun write(file: File, pages: JSONArray) {
    require(pages.length() > 0)
    val partial = File(file.parentFile, file.name + ".part")
    try {
      val pdf = PdfDocument()
      try {
        for (index in 0 until pages.length()) {
          val page = pdf.startPage(PdfDocument.PageInfo.Builder(595, 842, index + 1).create())
          try {
            page.canvas.drawColor(Color.WHITE)
            val elements = pages.getJSONArray(index)
            for (i in 0 until elements.length()) draw(page.canvas, elements.getJSONArray(i))
          } finally {
            pdf.finishPage(page)
          }
        }
        partial.outputStream().buffered().use { pdf.writeTo(it) }
      } finally {
        pdf.close()
      }
      if (partial.length() == 0L || file.exists() || !partial.renameTo(file)) throw IOException("Report write failed")
    } finally {
      partial.delete()
    }
  }

  private fun draw(canvas: Canvas, item: JSONArray) {
    val x = item.getDouble(1).toFloat()
    val y = item.getDouble(2).toFloat()
    val bounds = RectF(x, y, x + item.getDouble(3).toFloat(), y + item.getDouble(4).toFloat())
    if (item.getInt(0) == 2) {
      canvas.drawBitmap(logo, null, bounds, paint)
      return
    }
    paint.color = Color.parseColor(item.getString(5))
    if (item.getInt(0) == 0) {
      val radius = item.getDouble(6).toFloat()
      canvas.drawRoundRect(bounds, radius, radius, paint)
      return
    }
    val label = item.getString(9)
    val urdu = arabic.containsMatchIn(label)
    val family = if (urdu) "NotoNastaliqUrdu" else "PlusJakartaSans"
    val face = family + if (item.getBoolean(7)) "-Bold" else "-Regular"
    paint.typeface = fonts.getOrPut(face) { Typeface.createFromAsset(context.assets, "fonts/$face.ttf") }
    paint.textSize = item.getDouble(6).toFloat() * (if (urdu) 1.12f else 1f)
    val metrics = paint.fontMetrics
    paint.textSize *= minOf(1f, (bounds.width() - 2f) / paint.measureText(label).coerceAtLeast(1f),
      bounds.height() / (metrics.descent - metrics.ascent))
    val anchor = when (item.getInt(8)) {
      2 -> bounds.right - paint.measureText(label)
      1 -> bounds.centerX() - paint.measureText(label) / 2
      else -> bounds.left
    }
    canvas.drawText(label, anchor, bounds.centerY() - (paint.ascent() + paint.descent()) / 2, paint)
  }

  // Decode one actual PDF page at a time. No extra unprotected image files.
  fun preview(file: File, index: Int): String {
    val descriptor = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
    PdfRenderer(descriptor).use { renderer ->
      renderer.openPage(index).use { page ->
        val bitmap = Bitmap.createBitmap(1190, 1684, Bitmap.Config.ARGB_8888)
        try {
          bitmap.eraseColor(Color.WHITE)
          page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
          val bytes = ByteArrayOutputStream()
          check(bitmap.compress(Bitmap.CompressFormat.JPEG, 91, bytes))
          return Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP)
        } finally {
          bitmap.recycle()
        }
      }
    }
  }
}
