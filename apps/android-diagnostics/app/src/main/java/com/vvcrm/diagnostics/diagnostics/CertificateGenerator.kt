package com.vvcrm.diagnostics.diagnostics

import android.content.ContentValues
import android.content.Context
import android.graphics.*
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import com.vvcrm.diagnostics.model.DiagnosticTestItem
import com.vvcrm.diagnostics.model.SystemInfoSnapshot
import com.vvcrm.diagnostics.model.TestStatus
import java.io.File
import java.io.FileOutputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

object CertificateGenerator {

    fun saveCertificateToGallery(
        context: Context,
        systemInfo: SystemInfoSnapshot,
        tests: List<DiagnosticTestItem>,
        ramLabel: String,
        storageLabel: String,
        batteryHealthPct: String,
        imei: String,
        salePrice: String
    ): Result<String> = runCatching {
        val bitmap = renderBitmap(
            systemInfo = systemInfo,
            tests = tests,
            ramLabel = ramLabel,
            storageLabel = storageLabel,
            batteryHealthPct = batteryHealthPct,
            imei = imei,
            salePrice = salePrice
        )
        val safeModel = "${systemInfo.brand}_${systemInfo.model}".replace(Regex("[^A-Za-z0-9_-]"), "_")
        val fileName = "MM_Check_${safeModel}_${System.currentTimeMillis()}.png"

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val values = ContentValues().apply {
                put(MediaStore.Images.Media.DISPLAY_NAME, fileName)
                put(MediaStore.Images.Media.MIME_TYPE, "image/png")
                put(MediaStore.Images.Media.RELATIVE_PATH, "${Environment.DIRECTORY_PICTURES}/MobiMarket Diagnostics")
                put(MediaStore.Images.Media.IS_PENDING, 1)
            }
            val uri = context.contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
                ?: throw IllegalStateException("Не вдалося створити файл у MediaStore")
            context.contentResolver.openOutputStream(uri)?.use { out ->
                bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
            } ?: throw IllegalStateException("Не вдалося відкрити потік запису")
            values.clear()
            values.put(MediaStore.Images.Media.IS_PENDING, 0)
            context.contentResolver.update(uri, values, null, null)
        } else {
            @Suppress("DEPRECATION")
            val dir = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), "MobiMarket Diagnostics")
            if (!dir.exists()) dir.mkdirs()
            val file = File(dir, fileName)
            FileOutputStream(file).use { out ->
                bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
            }
        }
        bitmap.recycle()
        fileName
    }

    private fun renderBitmap(
        systemInfo: SystemInfoSnapshot,
        tests: List<DiagnosticTestItem>,
        ramLabel: String,
        storageLabel: String,
        batteryHealthPct: String,
        imei: String,
        salePrice: String
    ): Bitmap {
        val width = 1080
        val height = 1920
        val bmp = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)

        val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.parseColor("#F6F8FC") }
        canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), bgPaint)

        // Deep Navy Header Slab
        val headerPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.parseColor("#0B1D6B") }
        canvas.drawRoundRect(RectF(48f, 48f, width - 48f, 340f), 32f, 32f, headerPaint)

        // MM White Capsule
        val whitePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE }
        val limeStroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#93C901")
            style = Paint.Style.STROKE
            strokeWidth = 4f
        }
        val logoRect = RectF(84f, 84f, 204f, 156f)
        canvas.drawRoundRect(logoRect, 18f, 18f, whitePaint)
        canvas.drawRoundRect(logoRect, 18f, 18f, limeStroke)

        val mLimePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#93C901")
            textSize = 44f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        val mBluePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#1338BE")
            textSize = 44f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        canvas.drawText("M", 104f, 136f, mLimePaint)
        canvas.drawText("M", 146f, 136f, mBluePaint)

        val tagPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#93C901")
            textSize = 26f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        canvas.drawText("СЕРТИФІКАТ ПЕРЕВІРКИ • МОБІМАРКЕТ", 228f, 126f, tagPaint)

        val titlePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.WHITE
            textSize = 54f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        canvas.drawText("${systemInfo.brand} ${systemInfo.model}", 84f, 232f, titlePaint)

        val subHeaderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#C7D6FA")
            textSize = 30f
        }
        val cfg = listOfNotNull(
            ramLabel.ifBlank { null },
            storageLabel.ifBlank { null },
            "Android ${systemInfo.androidVersion}"
        ).joinToString(" • ")
        canvas.drawText(cfg, 84f, 286f, subHeaderPaint)

        // Specs Card
        val cardBorder = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#DDE4F0")
            style = Paint.Style.STROKE
            strokeWidth = 3f
        }
        val specsRect = RectF(48f, 368f, width - 48f, 596f)
        canvas.drawRoundRect(specsRect, 28f, 28f, whitePaint)
        canvas.drawRoundRect(specsRect, 28f, 28f, cardBorder)

        val labelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#475569")
            textSize = 28f
        }
        val valuePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#0B1220")
            textSize = 34f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }

        val batPct = batteryHealthPct.ifBlank { systemInfo.batteryHealthPct?.toString() ?: "—" }
        canvas.drawText("Акумулятор", 84f, 424f, labelPaint)
        canvas.drawText("$batPct% ємності", 84f, 468f, valuePaint)

        canvas.drawText("Безпека", 430f, 424f, labelPaint)
        val secStr = "Root: ${if (systemInfo.isRooted) "Так" else "Ні"} • DRM: ${systemInfo.widevineLevel}"
        canvas.drawText(secStr, 430f, 468f, valuePaint)

        canvas.drawText("IMEI / Серійний", 84f, 526f, labelPaint)
        canvas.drawText(imei.ifBlank { "Перевірено" }, 84f, 568f, valuePaint)

        if (salePrice.isNotBlank()) {
            canvas.drawText("Ціна", 680f, 526f, labelPaint)
            val pricePaint = Paint(valuePaint).apply { color = Color.parseColor("#1338BE") }
            canvas.drawText("$salePrice ₴", 680f, 568f, pricePaint)
        }

        // Tests List Card
        val passedCount = tests.count { it.status == TestStatus.PASSED }
        val testsRect = RectF(48f, 624f, width - 48f, 1740f)
        canvas.drawRoundRect(testsRect, 28f, 28f, whitePaint)
        canvas.drawRoundRect(testsRect, 28f, 28f, cardBorder)

        val secTitlePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#0B1220")
            textSize = 36f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        canvas.drawText("Результати тестування ($passedCount/${tests.size} справні)", 84f, 690f, secTitlePaint)

        val rowBg = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.parseColor("#EDF1FA") }
        val passColor = Color.parseColor("#16A34A")
        val failColor = Color.parseColor("#DC2626")
        val warnColor = Color.parseColor("#D97706")
        val neutralColor = Color.parseColor("#64748B")

        val testNamePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#0B1220")
            textSize = 30f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.NORMAL)
        }
        val badgePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            textSize = 26f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            textAlign = Paint.Align.RIGHT
        }

        var y = 730f
        val rowH = 66f
        tests.take(14).forEach { t ->
            canvas.drawRoundRect(RectF(80f, y, width - 80f, y + rowH), 14f, 14f, rowBg)
            canvas.drawText(t.name, 108f, y + 43f, testNamePaint)
            badgePaint.color = when (t.status) {
                TestStatus.PASSED -> passColor
                TestStatus.FAILED -> failColor
                TestStatus.SKIPPED -> warnColor
                TestStatus.PENDING -> neutralColor
            }
            val statusTxt = when (t.status) {
                TestStatus.PASSED -> "✓ СПРАВНИЙ"
                TestStatus.FAILED -> "✕ ДЕФЕКТ"
                TestStatus.SKIPPED -> "— ПРОПУСК"
                TestStatus.PENDING -> "• ОЧІКУЄ"
            }
            canvas.drawText(statusTxt, width - 108f, y + 43f, badgePaint)
            y += rowH + 10f
        }

        // Footer
        val dateStr = SimpleDateFormat("dd.MM.yyyy HH:mm", Locale.getDefault()).format(Date())
        val footerPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#475569")
            textSize = 28f
        }
        canvas.drawText("Перевірено сервісним інженером МобіМаркет • $dateStr", 84f, 1816f, footerPaint)
        val guaranteePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#1338BE")
            textSize = 28f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        canvas.drawText("Техніка, яка працює на вас • Гарантія 3 місяці", 84f, 1860f, guaranteePaint)

        return bmp
    }
}
