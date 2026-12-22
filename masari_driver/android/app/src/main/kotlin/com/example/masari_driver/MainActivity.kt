package com.example.masari_driver

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import java.io.ByteArrayOutputStream
import java.io.File
import kotlin.math.max

class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "masari/document_preview")
            .setMethodCallHandler { call, result ->
                if (call.method != "renderPdf") {
                    result.notImplemented()
                    return@setMethodCallHandler
                }
                val bytes = call.arguments as? ByteArray
                if (bytes == null || bytes.isEmpty() || bytes.size > 4 * 1024 * 1024) {
                    result.error("INVALID_PDF", "Invalid document size", null)
                    return@setMethodCallHandler
                }
                Thread {
                    var file: File? = null
                    try {
                        file = File.createTempFile("masari-preview-", ".pdf", cacheDir)
                        file.writeBytes(bytes)
                        val descriptor = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
                        val output = PdfRenderer(descriptor).use { renderer ->
                            renderer.openPage(0).use { page ->
                                val scale = minOf(1.5, 1200.0 / max(page.width, page.height))
                                val bitmap = Bitmap.createBitmap(
                                    max(1, (page.width * scale).toInt()),
                                    max(1, (page.height * scale).toInt()),
                                    Bitmap.Config.ARGB_8888
                                )
                                try {
                                    bitmap.eraseColor(Color.WHITE)
                                    page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                                    ByteArrayOutputStream().use { stream ->
                                        bitmap.compress(Bitmap.CompressFormat.PNG, 100, stream)
                                        stream.toByteArray()
                                    }
                                } finally {
                                    bitmap.recycle()
                                }
                            }
                        }
                        runOnUiThread { result.success(output) }
                    } catch (error: Exception) {
                        runOnUiThread { result.error("PDF_PREVIEW_FAILED", error.message, null) }
                    } finally {
                        file?.delete()
                    }
                }.start()
            }
    }
}
