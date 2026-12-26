package com.vvcrm.diagnostics.client

import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.FactCheck
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vvcrm.diagnostics.ui.theme.*

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ClientServiceTab(
    passport: ClientPassportPayload,
    prefilledReport: SelfCheckReport?,
    onConsumePrefill: () -> Unit,
    onSubmit: (
        category: String,
        description: String,
        phone: String?,
        selfCheck: String?,
        name: String?,
        cb: (Boolean, String) -> Unit
    ) -> Unit,
    onUpdate: (description: String, phone: String?, cb: (Boolean, String) -> Unit) -> Unit,
    onCancel: (cb: (Boolean, String) -> Unit) -> Unit,
) {
    val context = LocalContext.current
    val openReq = passport.openServiceRequest

    // Check if the sale already recorded the customer's phone & name
    val saleCustomerPhone = passport.customerPhone?.takeIf { it.count(Char::isDigit) >= 9 }
    val saleCustomerName = passport.customerName?.takeIf { it.isNotBlank() }
    val hasSaleCustomerPhone = saleCustomerPhone != null

    val categories = remember {
        listOf(
            "battery" to "Батарея",
            "screen" to "Екран",
            "touch" to "Сенсор",
            "audio" to "Звук",
            "camera" to "Камера",
            "connectivity" to "Зв'язок",
            "other" to "Інше",
        )
    }

    var selectedCategory by remember(openReq?.id) {
        mutableStateOf(openReq?.issueCategory ?: "other")
    }
    var description by remember(openReq?.id) {
        mutableStateOf(openReq?.description ?: "")
    }
    var contactPhone by remember(openReq?.id, saleCustomerPhone) {
        mutableStateOf(openReq?.contactPhone ?: saleCustomerPhone ?: "")
    }
    var contactName by remember(saleCustomerName) {
        mutableStateOf(saleCustomerName ?: "")
    }
    var overrideSalePhone by remember { mutableStateOf(false) }
    var attachedSelfCheck by remember { mutableStateOf<String?>(null) }
    var isBusy by remember { mutableStateOf(false) }
    var showCancelDialog by remember { mutableStateOf(false) }

    LaunchedEffect(prefilledReport) {
        if (prefilledReport != null) {
            if (openReq == null) {
                selectedCategory = prefilledReport.primaryCategory
            }
            attachedSelfCheck = prefilledReport.summaryText
            description = if (description.isBlank()) {
                prefilledReport.summaryText
            } else if (!description.contains(prefilledReport.summaryText)) {
                "$description\n${prefilledReport.summaryText}"
            } else {
                description
            }
            onConsumePrefill()
        }
    }

    if (showCancelDialog) {
        AlertDialog(
            onDismissRequest = { showCancelDialog = false },
            containerColor = BgSurface,
            title = { Text("Скасувати заявку?", fontWeight = FontWeight.Bold, color = TextPrimary) },
            text = {
                Text(
                    "Ваше активне звернення буде закрито. Якщо проблема залишиться — ви зможете створити нове.",
                    color = TextSecondary,
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        showCancelDialog = false
                        isBusy = true
                        onCancel { _, msg ->
                            isBusy = false
                            Toast.makeText(context, msg, Toast.LENGTH_SHORT).show()
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = StatusFail),
                ) {
                    Text("Скасувати заявку", maxLines = 1, softWrap = false)
                }
            },
            dismissButton = {
                TextButton(onClick = { showCancelDialog = false }) {
                    Text("Залишити", color = TextSecondary, maxLines = 1, softWrap = false)
                }
            },
        )
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(BgPrimary)
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Column {
            Text(
                text = "Сервіс та підтримка",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.ExtraBold,
                color = TextPrimary,
            )
            Text(
                text = "Прямий зв'язок із менеджером та офіційні гарантійні звернення",
                style = MaterialTheme.typography.bodySmall,
                color = TextSecondary,
            )
        }

        // 1. Direct Support Card
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, BorderSubtle, RoundedCornerShape(18.dp)),
            shape = RoundedCornerShape(18.dp),
            color = BgSurface,
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Box(
                            modifier = Modifier
                                .size(34.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(AccentCobaltSubtle),
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(Icons.Rounded.HeadsetMic, contentDescription = null, tint = AccentCobalt, modifier = Modifier.size(18.dp))
                        }
                        Text(
                            text = "Швидкий зв'язок",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                            color = TextPrimary,
                        )
                    }
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = StatusPassBg,
                    ) {
                        Text(
                            text = passport.support.workingHours,
                            style = MaterialTheme.typography.labelSmall,
                            color = StatusPass,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                            maxLines = 1,
                            softWrap = false,
                        )
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Button(
                        onClick = {
                            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(passport.support.telegramUrl))
                            runCatching { context.startActivity(intent) }
                                .onFailure { Toast.makeText(context, "Не вдалося відкрити Telegram", Toast.LENGTH_SHORT).show() }
                        },
                        modifier = Modifier
                            .weight(1f)
                            .height(48.dp),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = AccentCobalt),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
                    ) {
                        Icon(Icons.AutoMirrored.Rounded.Send, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Telegram", maxLines = 1, softWrap = false, fontWeight = FontWeight.Bold)
                    }
                    if (passport.support.phone.isNotBlank()) {
                        OutlinedButton(
                            onClick = {
                                val intent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:${passport.support.phone}"))
                                runCatching { context.startActivity(intent) }
                            },
                            modifier = Modifier
                                .weight(1f)
                                .height(48.dp),
                            shape = RoundedCornerShape(12.dp),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
                        ) {
                            Icon(Icons.Rounded.Call, contentDescription = null, modifier = Modifier.size(18.dp), tint = AccentCobalt)
                            Spacer(Modifier.width(6.dp))
                            Text("Подзвонити", color = AccentCobalt, maxLines = 1, softWrap = false, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }

        // 2. Active Repairs from CRM
        if (passport.activeRepairs.isNotEmpty()) {
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, BorderSubtle, RoundedCornerShape(18.dp)),
                shape = RoundedCornerShape(18.dp),
                color = BgSurface,
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text(
                        text = "Історія ремонтів по гарантії",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        color = TextPrimary,
                    )
                    passport.activeRepairs.forEach { repair ->
                        Surface(
                            shape = RoundedCornerShape(11.dp),
                            color = BgPrimary,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 12.dp, vertical = 10.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text(
                                    text = repair.issue ?: "Сервісне обслуговування",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = TextPrimary,
                                    fontWeight = FontWeight.Medium,
                                    modifier = Modifier.weight(1f),
                                )
                                Surface(
                                    shape = RoundedCornerShape(6.dp),
                                    color = AccentCobaltSubtle,
                                ) {
                                    Text(
                                        text = when (repair.status) {
                                            "received" -> "ПРИЙНЯТО"
                                            "diagnostics" -> "ДІАГНОСТИКА"
                                            "awaiting_parts" -> "ЧЕКАЄ ДЕТАЛЬ"
                                            "in_progress" -> "У РОБОТІ"
                                            "ready" -> "ГОТОВИЙ"
                                            "handed_over", "completed" -> "ВИДАНО"
                                            "cancelled" -> "СКАСОВАНО"
                                            else -> repair.status.uppercase()
                                        },
                                        style = MaterialTheme.typography.labelSmall,
                                        color = AccentCobalt,
                                        fontWeight = FontWeight.ExtraBold,
                                        modifier = Modifier.padding(horizontal = 7.dp, vertical = 3.dp),
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        if (passport.status == "revoked") {
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp),
                color = StatusFailBg,
            ) {
                Text(
                    text = "Подача гарантійних заявок недоступна для анульованого паспорта. Зв'яжіться з підтримкою вище.",
                    color = StatusFail,
                    style = MaterialTheme.typography.bodySmall,
                    modifier = Modifier.padding(14.dp),
                )
            }
            return
        }

        // 3. Service Request Intake / Active Request Card
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, BorderSubtle, RoundedCornerShape(20.dp)),
            shape = RoundedCornerShape(20.dp),
            color = BgSurface,
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = when {
                            openReq != null -> "Активна заявка в сервіс"
                            passport.status == "expired" -> "Постгарантійне звернення в сервіс"
                            else -> "Оформити звернення в сервіс"
                        },
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.ExtraBold,
                        color = TextPrimary,
                    )
                    if (openReq != null) {
                        val statusLabel = when (openReq.status) {
                            "in_progress" -> "В РОБОТІ"
                            "resolved" -> "ВИРІШЕНО"
                            else -> "ПРИЙНЯТО"
                        }
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = AccentCobaltSubtle,
                        ) {
                            Text(
                                text = statusLabel,
                                color = AccentCobalt,
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.ExtraBold,
                                maxLines = 1,
                                softWrap = false,
                                modifier = Modifier.padding(horizontal = 9.dp, vertical = 4.dp),
                            )
                        }
                    }
                }

                // 3-Step Visual Timeline when there is an active request
                if (openReq != null) {
                    val activeStep = when (openReq.status) {
                        "in_progress" -> 2
                        "resolved" -> 3
                        else -> 1
                    }
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = BgPrimary,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(12.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            RequestStepPill("1. Прийнято", activeStep >= 1)
                            Box(
                                modifier = Modifier
                                    .weight(1f)
                                    .height(2.dp)
                                    .padding(horizontal = 6.dp)
                                    .background(if (activeStep >= 2) AccentCobalt else BorderSubtle),
                            )
                            RequestStepPill("2. Діагностика", activeStep >= 2)
                            Box(
                                modifier = Modifier
                                    .weight(1f)
                                    .height(2.dp)
                                    .padding(horizontal = 6.dp)
                                    .background(if (activeStep >= 3) StatusPass else BorderSubtle),
                            )
                            RequestStepPill("3. Готово", activeStep >= 3)
                        }
                    }
                }

                // Smart Customer Data Section
                if (hasSaleCustomerPhone && !overrideSalePhone) {
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, StatusPass.copy(alpha = 0.35f), RoundedCornerShape(14.dp)),
                        shape = RoundedCornerShape(14.dp),
                        color = StatusPassBg,
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(36.dp)
                                    .clip(CircleShape)
                                    .background(StatusPass.copy(alpha = 0.15f)),
                                contentAlignment = Alignment.Center,
                            ) {
                                Icon(
                                    Icons.Rounded.VerifiedUser,
                                    contentDescription = null,
                                    tint = StatusPass,
                                    modifier = Modifier.size(19.dp),
                                )
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = listOfNotNull(saleCustomerName, saleCustomerPhone).joinToString(" • "),
                                    style = MaterialTheme.typography.bodyMedium,
                                    fontWeight = FontWeight.Bold,
                                    color = TextPrimary,
                                )
                                Text(
                                    text = "Дані покупця та модель передаються автоматично",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = TextSecondary,
                                )
                            }
                            if (openReq == null) {
                                TextButton(
                                    onClick = { overrideSalePhone = true },
                                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
                                ) {
                                    Text(
                                        text = "Змінити",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = AccentCobalt,
                                        fontWeight = FontWeight.Bold,
                                        maxLines = 1,
                                        softWrap = false,
                                    )
                                }
                            }
                        }
                    }
                } else {
                    // Sale did NOT have customer phone OR user clicked "Змінити"
                    val phoneDigitsCount = contactPhone.count { it.isDigit() }
                    val isPhoneValid = phoneDigitsCount >= 9

                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        if (!hasSaleCustomerPhone && openReq == null) {
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = AccentCobaltSubtle,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Icon(
                                        Icons.Rounded.ContactPhone,
                                        contentDescription = null,
                                        tint = AccentCobalt,
                                        modifier = Modifier.size(18.dp),
                                    )
                                    Text(
                                        text = "При покупці номер не вказувався — будь ласка, залиште телефон для зв'язку з майстром",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = AccentCobalt,
                                        fontWeight = FontWeight.SemiBold,
                                    )
                                }
                            }

                            OutlinedTextField(
                                value = contactName,
                                onValueChange = { if (it.length <= 60) contactName = it },
                                modifier = Modifier.fillMaxWidth(),
                                singleLine = true,
                                label = { Text("Ваше ім'я") },
                                placeholder = { Text("Як до вас звертатися?") },
                                leadingIcon = {
                                    Icon(Icons.Rounded.Person, contentDescription = null, modifier = Modifier.size(18.dp))
                                },
                                shape = RoundedCornerShape(12.dp),
                            )
                        }

                        OutlinedTextField(
                            value = contactPhone,
                            onValueChange = { if (it.length <= 32) contactPhone = it },
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                            label = {
                                Text(
                                    if (!hasSaleCustomerPhone) {
                                        "Контактний телефон (обов'язково) *"
                                    } else {
                                        "Контактний телефон"
                                    }
                                )
                            },
                            placeholder = { Text("+380...") },
                            leadingIcon = {
                                Icon(Icons.Rounded.Phone, contentDescription = null, modifier = Modifier.size(18.dp))
                            },
                            supportingText = {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                ) {
                                    Text(
                                        text = if (isPhoneValid) {
                                            "Номер коректний ✓"
                                        } else {
                                            "Введіть номер телефону (мінімум 9 цифр)"
                                        },
                                        color = if (isPhoneValid) StatusPass else StatusWarn,
                                    )
                                    if (hasSaleCustomerPhone && overrideSalePhone) {
                                        Text(
                                            text = "Повернути номер з покупки",
                                            color = AccentCobalt,
                                            fontWeight = FontWeight.Bold,
                                            modifier = Modifier.clickable {
                                                contactPhone = saleCustomerPhone ?: ""
                                                overrideSalePhone = false
                                            },
                                        )
                                    }
                                }
                            },
                            shape = RoundedCornerShape(12.dp),
                        )
                    }
                }

                if (attachedSelfCheck != null && openReq == null) {
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, AccentCobalt.copy(alpha = 0.25f), RoundedCornerShape(12.dp)),
                        shape = RoundedCornerShape(12.dp),
                        color = AccentCobaltSubtle,
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(Icons.AutoMirrored.Rounded.FactCheck, contentDescription = null, tint = AccentCobalt, modifier = Modifier.size(18.dp))
                            Text(
                                text = "Прикріплено звіт самоперевірки пристрою",
                                style = MaterialTheme.typography.labelMedium,
                                color = AccentCobalt,
                                fontWeight = FontWeight.Bold,
                            )
                        }
                    }
                }

                if (openReq == null) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            text = "Оберіть категорію звернення",
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.Bold,
                            color = TextPrimary,
                        )
                        FlowRow(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            categories.forEach { (key, label) ->
                                val selected = selectedCategory == key
                                FilterChip(
                                    selected = selected,
                                    onClick = { selectedCategory = key },
                                    label = {
                                        Text(
                                            text = label,
                                            style = MaterialTheme.typography.labelMedium,
                                            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                            maxLines = 1,
                                            softWrap = false,
                                        )
                                    },
                                    colors = FilterChipDefaults.filterChipColors(
                                        selectedContainerColor = AccentCobalt,
                                        selectedLabelColor = Color.White,
                                        containerColor = BgPrimary,
                                        labelColor = TextPrimary,
                                    ),
                                    border = FilterChipDefaults.filterChipBorder(
                                        enabled = true,
                                        selected = selected,
                                        borderColor = BorderSubtle,
                                        selectedBorderColor = AccentCobalt,
                                    ),
                                )
                            }
                        }
                    }
                }

                val trimmedDescLen = description.trim().length
                val effectivePhoneToSubmit = if (hasSaleCustomerPhone && !overrideSalePhone) {
                    saleCustomerPhone
                } else {
                    contactPhone.trim().ifBlank { null }
                }
                val isPhoneReady = (effectivePhoneToSubmit?.count { it.isDigit() } ?: 0) >= 9
                val isFormValid = trimmedDescLen >= 5 && isPhoneReady

                OutlinedTextField(
                    value = description,
                    onValueChange = { if (it.length <= 1500) description = it },
                    modifier = Modifier.fillMaxWidth(),
                    minLines = 3,
                    maxLines = 6,
                    label = { Text("Опис проблеми *") },
                    placeholder = { Text("Опишіть, що саме працює некоректно...") },
                    supportingText = {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Text(
                                text = when {
                                    trimmedDescLen < 5 -> "Опишіть проблему (мінімум 5 символів)"
                                    !isPhoneReady -> "Вкажіть контактний номер телефону вище"
                                    else -> "Готово до відправки ✓"
                                },
                                color = if (isFormValid) StatusPass else TextSecondary,
                            )
                            Text("$trimmedDescLen / 1500", color = TextSecondary)
                        }
                    },
                    shape = RoundedCornerShape(12.dp),
                )

                if (openReq != null) {
                    if (openReq.status == "in_progress") {
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = AccentCobaltSubtle,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text(
                                text = "Заявку вже взято в роботу майстром. Ви можете доповнити опис або зв'язатися з сервісом напряму.",
                                style = MaterialTheme.typography.labelSmall,
                                color = AccentCobalt,
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp),
                            )
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Button(
                            onClick = {
                                isBusy = true
                                onUpdate(description.trim(), effectivePhoneToSubmit) { _, msg ->
                                    isBusy = false
                                    Toast.makeText(context, msg, Toast.LENGTH_SHORT).show()
                                }
                            },
                            enabled = !isBusy && isFormValid,
                            modifier = Modifier
                                .weight(1f)
                                .height(48.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = AccentCobalt),
                            shape = RoundedCornerShape(12.dp),
                        ) {
                            if (isBusy) {
                                CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp, color = Color.White)
                            } else {
                                Text("Зберегти зміни", maxLines = 1, softWrap = false, fontWeight = FontWeight.Bold)
                            }
                        }
                        if (openReq.status == "open") {
                            OutlinedButton(
                                onClick = { showCancelDialog = true },
                                enabled = !isBusy,
                                modifier = Modifier
                                    .weight(1f)
                                    .height(48.dp),
                                shape = RoundedCornerShape(12.dp),
                            ) {
                                Text("Скасувати", color = StatusFail, maxLines = 1, softWrap = false, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                } else {
                    Button(
                        onClick = {
                            isBusy = true
                            onSubmit(
                                selectedCategory,
                                description.trim(),
                                effectivePhoneToSubmit,
                                attachedSelfCheck,
                                contactName.trim().ifBlank { saleCustomerName },
                            ) { ok, msg ->
                                isBusy = false
                                if (ok) {
                                    attachedSelfCheck = null
                                }
                                Toast.makeText(context, msg, Toast.LENGTH_SHORT).show()
                            }
                        },
                        enabled = !isBusy && isFormValid,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = AccentCobalt),
                        shape = RoundedCornerShape(13.dp),
                    ) {
                        if (isBusy) {
                            CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp, color = Color.White)
                        } else {
                            Icon(Icons.AutoMirrored.Rounded.Send, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("Надіслати заявку в сервіс", fontWeight = FontWeight.Bold, maxLines = 1, softWrap = false)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun RequestStepPill(label: String, reached: Boolean) {
    Surface(
        shape = RoundedCornerShape(8.dp),
        color = if (reached) AccentCobaltSubtle else BgSurface,
    ) {
        Text(
            text = label,
            fontSize = 10.sp,
            fontWeight = if (reached) FontWeight.ExtraBold else FontWeight.Medium,
            color = if (reached) AccentCobalt else TextSecondary,
            maxLines = 1,
            softWrap = false,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
        )
    }
}
