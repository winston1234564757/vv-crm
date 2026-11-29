package com.vvcrm.diagnostics.client

import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.vvcrm.diagnostics.ui.theme.*

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ClientServiceTab(
    passport: ClientPassportPayload,
    prefilledReport: SelfCheckReport?,
    onConsumePrefill: () -> Unit,
    onSubmit: (category: String, description: String, phone: String?, selfCheck: String?, cb: (Boolean, String) -> Unit) -> Unit,
    onUpdate: (description: String, phone: String?, cb: (Boolean, String) -> Unit) -> Unit,
    onCancel: (cb: (Boolean, String) -> Unit) -> Unit,
) {
    val context = LocalContext.current
    val openReq = passport.openServiceRequest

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
    var contactPhone by remember(openReq?.id) {
        mutableStateOf(openReq?.contactPhone ?: "")
    }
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
                fontWeight = FontWeight.Bold,
                color = TextPrimary,
            )
            Text(
                text = "Прямий зв'язок із менеджером та гарантійні звернення",
                style = MaterialTheme.typography.bodySmall,
                color = TextSecondary,
            )
        }

        // Direct Support Card
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, BorderSubtle, RoundedCornerShape(16.dp)),
            shape = RoundedCornerShape(16.dp),
            color = BgSurface,
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = "Швидкий зв'язок",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        color = TextPrimary,
                    )
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = StatusPassBg,
                    ) {
                        Text(
                            text = passport.support.workingHours,
                            style = MaterialTheme.typography.labelSmall,
                            color = StatusPass,
                            fontWeight = FontWeight.SemiBold,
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
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = AccentCobalt),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
                    ) {
                        Icon(Icons.AutoMirrored.Rounded.Send, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Telegram", maxLines = 1, softWrap = false, fontWeight = FontWeight.SemiBold)
                    }
                    OutlinedButton(
                        onClick = {
                            val intent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:${passport.support.phone}"))
                            runCatching { context.startActivity(intent) }
                        },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(12.dp),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
                    ) {
                        Icon(Icons.Rounded.Call, contentDescription = null, modifier = Modifier.size(18.dp), tint = AccentCobalt)
                        Spacer(Modifier.width(6.dp))
                        Text("Подзвонити", color = AccentCobalt, maxLines = 1, softWrap = false, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }

        // Active Repairs from CRM
        if (passport.activeRepairs.isNotEmpty()) {
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, BorderSubtle, RoundedCornerShape(16.dp)),
                shape = RoundedCornerShape(16.dp),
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
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = repair.issue ?: "Сервісне обслуговування",
                                style = MaterialTheme.typography.bodySmall,
                                color = TextPrimary,
                                modifier = Modifier.weight(1f),
                            )
                            Text(
                                text = repair.status.uppercase(),
                                style = MaterialTheme.typography.labelSmall,
                                color = AccentCobalt,
                                fontWeight = FontWeight.Bold,
                            )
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

        // Service Request Card
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, BorderSubtle, RoundedCornerShape(16.dp)),
            shape = RoundedCornerShape(16.dp),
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
                    Text(
                        text = if (openReq != null) "Активна заявка в сервіс" else "Оформити звернення в сервіс",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        color = TextPrimary,
                    )
                    if (openReq != null) {
                        val statusLabel = when (openReq.status) {
                            "in_progress" -> "В РОБОТІ"
                            "resolved" -> "ВИРІШЕНО"
                            else -> "ОЧІКУЄ"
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
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                            )
                        }
                    }
                }

                Text(
                    text = if (openReq != null) {
                        "Категорія: ${categories.firstOrNull { it.first == openReq.issueCategory }?.second ?: "Інше"}. Ви можете доповнити опис або скасувати звернення."
                    } else {
                        "Модель та IMEI пристрою передаються автоматично. Заявка одразу надходить менеджеру в сервісний відділ."
                    },
                    style = MaterialTheme.typography.bodySmall,
                    color = TextSecondary,
                )

                if (attachedSelfCheck != null && openReq == null) {
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, AccentCobalt.copy(alpha = 0.25f), RoundedCornerShape(10.dp)),
                        shape = RoundedCornerShape(10.dp),
                        color = AccentCobaltSubtle,
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(Icons.AutoMirrored.Rounded.FactCheck, contentDescription = null, tint = AccentCobalt, modifier = Modifier.size(18.dp))
                            Text(
                                text = "Додано результати самоперевірки пристрою",
                                style = MaterialTheme.typography.labelMedium,
                                color = AccentCobalt,
                                fontWeight = FontWeight.SemiBold,
                            )
                        }
                    }
                }

                if (openReq == null) {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(
                            text = "Що саме турбує?",
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.SemiBold,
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
                                        containerColor = BgSecondary,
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
                OutlinedTextField(
                    value = description,
                    onValueChange = { if (it.length <= 1500) description = it },
                    modifier = Modifier.fillMaxWidth(),
                    minLines = 3,
                    maxLines = 6,
                    label = { Text("Опис проблеми") },
                    placeholder = { Text("Наприклад: швидко розряджається або мерехтить екран") },
                    supportingText = {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Text(
                                text = if (trimmedDescLen < 5) "Мінімум 5 символів" else "Готово до відправки",
                                color = if (trimmedDescLen < 5) TextSecondary else StatusPass,
                            )
                            Text("$trimmedDescLen / 1500", color = TextSecondary)
                        }
                    },
                    shape = RoundedCornerShape(12.dp),
                )

                OutlinedTextField(
                    value = contactPhone,
                    onValueChange = { if (it.length <= 32) contactPhone = it },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                    label = { Text("Контактний телефон (необов'язково)") },
                    placeholder = { Text("+380...") },
                    leadingIcon = {
                        Icon(Icons.Rounded.Phone, contentDescription = null, modifier = Modifier.size(18.dp))
                    },
                    shape = RoundedCornerShape(12.dp),
                )

                if (openReq != null) {
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Button(
                            onClick = {
                                isBusy = true
                                onUpdate(description.trim(), contactPhone.trim().ifBlank { null }) { _, msg ->
                                    isBusy = false
                                    Toast.makeText(context, msg, Toast.LENGTH_SHORT).show()
                                }
                            },
                            enabled = !isBusy && trimmedDescLen >= 5,
                            modifier = Modifier.weight(1f).height(46.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = AccentCobalt),
                            shape = RoundedCornerShape(12.dp),
                        ) {
                            if (isBusy) {
                                CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp, color = Color.White)
                            } else {
                                Text("Оновити", maxLines = 1, softWrap = false, fontWeight = FontWeight.SemiBold)
                            }
                        }
                        OutlinedButton(
                            onClick = { showCancelDialog = true },
                            enabled = !isBusy,
                            modifier = Modifier.weight(1f).height(46.dp),
                            shape = RoundedCornerShape(12.dp),
                        ) {
                            Text("Скасувати", color = StatusFail, maxLines = 1, softWrap = false, fontWeight = FontWeight.SemiBold)
                        }
                    }
                } else {
                    Button(
                        onClick = {
                            isBusy = true
                            onSubmit(
                                selectedCategory,
                                description.trim(),
                                contactPhone.trim().ifBlank { null },
                                attachedSelfCheck,
                            ) { ok, msg ->
                                isBusy = false
                                if (ok) {
                                    attachedSelfCheck = null
                                }
                                Toast.makeText(context, msg, Toast.LENGTH_SHORT).show()
                            }
                        },
                        enabled = !isBusy && trimmedDescLen >= 5,
                        modifier = Modifier.fillMaxWidth().height(48.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = AccentCobalt),
                        shape = RoundedCornerShape(12.dp),
                    ) {
                        if (isBusy) {
                            CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp, color = Color.White)
                        } else {
                            Icon(Icons.AutoMirrored.Rounded.Send, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("Надіслати заявку", fontWeight = FontWeight.SemiBold, maxLines = 1, softWrap = false)
                        }
                    }
                }
            }
        }
    }
}
