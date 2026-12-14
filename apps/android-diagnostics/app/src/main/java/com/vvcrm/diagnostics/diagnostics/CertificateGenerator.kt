package com.vvcrm.diagnostics.diagnostics

import android.content.ContentValues
import android.content.Context
import android.graphics.*
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import com.vvcrm.diagnostics.model.DiagnosticTestItem
import com.vvcrm.diagnostics.model.SystemInfoSnapshot
import com.vvcrm.diagnostics.model.TestStatus
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

object CertificateGenerator {

    fun generateCertificateBase64(
        systemInfo: SystemInfoSnapshot,
        tests: List<DiagnosticTestItem>,
        ramLabel: String,
        storageLabel: String,
        batteryHealthPct: String,
        imei: String,
        salePrice: String
    ): String? = runCatching {
        val bitmap = renderBitmap(
            systemInfo = systemInfo,
            tests = tests,
            ramLabel = ramLabel,
            storageLabel = storageLabel,
            batteryHealthPct = batteryHealthPct,
            imei = imei,
            salePrice = salePrice
        )
        val out = ByteArrayOutputStream()
        bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
        bitmap.recycle()
        Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    }.getOrNull()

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

        val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.parseColor("#EEF2F9") }
        canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), bgPaint)

        // Deep Navy Header Slab
        val headerPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.parseColor("#0B1D6B") }
        canvas.drawRoundRect(RectF(44f, 44f, width - 44f, 336f), 32f, 32f, headerPaint)

        // Lime accent bar at bottom of header
        val limeBarPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.parseColor("#93C901") }
        canvas.drawRoundRect(RectF(80f, 304f, 320f, 314f), 5f, 5f, limeBarPaint)

        // MM White Capsule
        val whitePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE }
        val limeStroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#93C901")
            style = Paint.Style.STROKE
            strokeWidth = 4.5f
        }
        val logoRect = RectF(80f, 80f, 200f, 152f)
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
        canvas.drawText("M", 100f, 132f, mLimePaint)
        canvas.drawText("M", 142f, 132f, mBluePaint)

        val tagPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#A4DC0B")
            textSize = 27f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        canvas.drawText("MOBIMARKET DIAG • СЕРТИФІКАТ ПЕРЕВІРКИ", 224f, 124f, tagPaint)

        val titlePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.WHITE
            textSize = 56f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        canvas.drawText("${systemInfo.brand} ${systemInfo.model}", 80f, 224f, titlePaint)

        val subHeaderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#D8E4FF")
            textSize = 30f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        val cfg = listOfNotNull(
            ramLabel.ifBlank { null },
            storageLabel.ifBlank { null },
            "Android ${systemInfo.androidVersion}"
        ).joinToString(" • ")
        canvas.drawText(cfg, 80f, 276f, subHeaderPaint)

        // Specs Card (High contrast, NO Безпека field)
        val cardBorder = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#C7D3E8")
            style = Paint.Style.STROKE
            strokeWidth = 3f
        }
        val specsRect = RectF(44f, 360f, width - 44f, 520f)
        canvas.drawRoundRect(specsRect, 26f, 26f, whitePaint)
        canvas.drawRoundRect(specsRect, 26f, 26f, cardBorder)

        val labelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#475569")
            textSize = 26f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        val valuePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#0B1220")
            textSize = 36f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }

        val batPct = batteryHealthPct.ifBlank { systemInfo.batteryHealthPct?.toString() ?: "—" }
        canvas.drawText("АКУМУЛЯТОР", 80f, 412f, labelPaint)
        canvas.drawText(if (batPct == "—") "—" else "$batPct% ємності", 80f, 464f, valuePaint)
        val gradeTag = when (systemInfo.batteryConfidenceGrade) {
            "A+" -> "Еталон A+"
            "A" -> "Точність A"
            "B" -> "BMS B"
            "C" -> "DCIR C"
            else -> ""
        }
        if (gradeTag.isNotBlank() && batPct != "—") {
            val gradePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.parseColor("#15803D")
                textSize = 22f
                typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            }
            canvas.drawText(gradeTag, 80f, 498f, gradePaint)
        }

        canvas.drawText("IMEI / СЕРІЙНИЙ", 380f, 412f, labelPaint)
        canvas.drawText(imei.ifBlank { "Перевірено" }, 380f, 464f, valuePaint)

        if (salePrice.isNotBlank()) {
            val priceBox = RectF(width - 290f, 384f, width - 72f, 496f)
            val cobaltPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.parseColor("#1338BE") }
            canvas.drawRoundRect(priceBox, 18f, 18f, cobaltPaint)
            val priceLbl = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.parseColor("#C7D6FA")
                textSize = 22f
                typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
                textAlign = Paint.Align.CENTER
            }
            val priceVal = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.WHITE
                textSize = 38f
                typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
                textAlign = Paint.Align.CENTER
            }
            val cx = priceBox.centerX()
            canvas.drawText("ЦІНА", cx, 422f, priceLbl)
            canvas.drawText("$salePrice ₴", cx, 472f, priceVal)
        }

        // Tests List Card
        val passedCount = tests.count { it.status == TestStatus.PASSED }
        val testsRect = RectF(44f, 544f, width - 44f, 1744f)
        canvas.drawRoundRect(testsRect, 28f, 28f, whitePaint)
        canvas.drawRoundRect(testsRect, 28f, 28f, cardBorder)

        val secTitlePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#0B1220")
            textSize = 36f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        canvas.drawText("Результати діагностики ($passedCount/${tests.size} справні)", 80f, 610f, secTitlePaint)

        val rowBg = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.parseColor("#F4F7FC") }
        val rowBorder = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#E2E8F0")
            style = Paint.Style.STROKE
            strokeWidth = 2f
        }

        val passText = Color.parseColor("#15803D")
        val passBg = Color.parseColor("#DCFCE7")
        val failText = Color.parseColor("#B91C1C")
        val failBg = Color.parseColor("#FEE2E2")
        val warnText = Color.parseColor("#B45309")
        val warnBg = Color.parseColor("#FEF3C7")
        val neutralText = Color.parseColor("#475569")
        val neutralBg = Color.parseColor("#E2E8F0")

        val testNamePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#0B1220")
            textSize = 31f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        val pillPaint = Paint(Paint.ANTI_ALIAS_FLAG)
        val badgeTextPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            textSize = 24f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            textAlign = Paint.Align.CENTER
        }

        var y = 648f
        val rowH = 70f
        tests.take(14).forEach { t ->
            val rRect = RectF(76f, y, width - 76f, y + rowH)
            canvas.drawRoundRect(rRect, 14f, 14f, rowBg)
            canvas.drawRoundRect(rRect, 14f, 14f, rowBorder)
            canvas.drawText(t.name, 104f, y + 45f, testNamePaint)

            val (bColor, tColor, statusTxt) = when (t.status) {
                TestStatus.PASSED -> Triple(passBg, passText, "✓ СПРАВНИЙ")
                TestStatus.FAILED -> Triple(failBg, failText, "✕ ДЕФЕКТ")
                TestStatus.SKIPPED -> Triple(warnBg, warnText, "— ПРОПУСК")
                TestStatus.PENDING -> Triple(neutralBg, neutralText, "• ОЧІКУЄ")
            }
            val pillRect = RectF(width - 310f, y + 12f, width - 96f, y + rowH - 12f)
            pillPaint.color = bColor
            canvas.drawRoundRect(pillRect, 22f, 22f, pillPaint)
            badgeTextPaint.color = tColor
            canvas.drawText(statusTxt, pillRect.centerX(), y + 43f, badgeTextPaint)
            y += rowH + 10f
        }

        // High-contrast Footer
        val dateStr = SimpleDateFormat("dd.MM.yyyy HH:mm", Locale.getDefault()).format(Date())
        val footerPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#334155")
            textSize = 27f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        canvas.drawText("Перевірено сервісним інженером МобіМаркет • $dateStr", 76f, 1814f, footerPaint)
        val guaranteePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#1338BE")
            textSize = 30f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        canvas.drawText("Техніка, яка працює на вас • Гарантія 3 місяці", 76f, 1862f, guaranteePaint)

        return bmp
    }
}
