package com.vvcrm.lifeos.ui

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.view.WindowManager
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.MainActivity
import com.vvcrm.lifeos.data.LifeSession
import com.vvcrm.lifeos.data.LifeStorage
import com.vvcrm.lifeos.data.PendingThought
import com.vvcrm.lifeos.data.QueuedWalletRecord
import com.vvcrm.lifeos.data.WalletDraft
import com.vvcrm.lifeos.data.WidgetCategoryItem
import com.vvcrm.lifeos.data.WidgetLogic
import com.vvcrm.lifeos.data.WidgetRefItem
import com.vvcrm.lifeos.health.SessionCoordinator
import com.vvcrm.lifeos.network.ApiResult
import com.vvcrm.lifeos.network.LifeApiClient
import com.vvcrm.lifeos.system.QuickCapturePreferences
import com.vvcrm.lifeos.system.WidgetSnapshotStore
import com.vvcrm.lifeos.system.WidgetSyncWorker
import com.vvcrm.lifeos.system.WidgetUpdater
import com.vvcrm.lifeos.ui.theme.LifeOsTheme
import com.vvcrm.lifeos.ui.theme.Rhythm
import com.vvcrm.lifeos.util.Money
import kotlinx.coroutines.launch
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.LocalDate
import java.time.ZoneId
import java.util.Locale
import java.util.UUID

/**
 * Translucent Craft Edition bottom sheet overlay launched directly from Android home-screen widgets.
 * Supports instant 2-3 second Expense/Income capture and Inbox (Thought/Idea/Note or Task) entry
 * without booting MainActivity WebView, with full Keystore offline queue fallback.
 */
class QuickWidgetSheetActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
        val initialMode = intent?.getStringExtra(EXTRA_MODE) ?: MODE_EXPENSE

        setContent {
            LifeOsTheme {
                QuickWidgetSheetHost(
                    initialMode = initialMode,
                    onClose = { finish() },
                    onOpenMainApp = {
                        startActivity(
                            Intent(this, MainActivity::class.java).apply {
                                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
                            },
                        )
                        finish()
                    },
                )
            }
        }
    }

    companion object {
        const val EXTRA_MODE = "sheet_mode"
        const val MODE_EXPENSE = "expense"
        const val MODE_INCOME = "income"
        const val MODE_INBOX = "inbox"
        const val MODE_TASK = "task"

        fun intent(context: Context, mode: String): Intent =
            Intent(context, QuickWidgetSheetActivity::class.java).apply {
                putExtra(EXTRA_MODE, mode)
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }

        fun pendingIntent(context: Context, mode: String, requestCode: Int): PendingIntent =
            PendingIntent.getActivity(
                context,
                requestCode,
                intent(context, mode),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
    }
}

private val INBOX_AREAS = listOf(
    "personal" to "Особисте",
    "shop" to "Магазин",
    "money" to "Фінанси",
    "health" to "Здоров’я",
    "home" to "Дім",
    "car" to "Авто",
    "growth" to "Розвиток",
)

@Composable
private fun QuickWidgetSheetHost(
    initialMode: String,
    onClose: () -> Unit,
    onOpenMainApp: () -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val storage = remember(context) { LifeStorage(context) }
    val store = remember(context) { WidgetSnapshotStore(context) }
    val capturePrefs = remember(context) { QuickCapturePreferences(context) }

    var loading by remember { mutableStateOf(true) }
    var session by remember { mutableStateOf<LifeSession?>(null) }
    var timezone by remember { mutableStateOf("Europe/Kyiv") }
    var accounts by remember { mutableStateOf<List<WidgetRefItem>>(emptyList()) }
    var expenseCategories by remember { mutableStateOf<List<WidgetCategoryItem>>(emptyList()) }
    var incomeCategories by remember { mutableStateOf<List<WidgetCategoryItem>>(emptyList()) }

    var activeTab by remember {
        mutableStateOf(
            when (initialMode) {
                QuickWidgetSheetActivity.MODE_INCOME -> QuickWidgetSheetActivity.MODE_INCOME
                QuickWidgetSheetActivity.MODE_INBOX -> QuickWidgetSheetActivity.MODE_INBOX
                QuickWidgetSheetActivity.MODE_TASK -> QuickWidgetSheetActivity.MODE_TASK
                else -> QuickWidgetSheetActivity.MODE_EXPENSE
            },
        )
    }

    LaunchedEffect(Unit) {
        val loaded = storage.loadSession()
        session = loaded
        if (loaded != null) {
            val snap = store.read(loaded.email)
            if (snap != null) {
                timezone = snap.data.timezone.ifBlank { "Europe/Kyiv" }
                accounts = snap.data.quickCapture.accounts
                expenseCategories = snap.data.quickCapture.expenseCategories
                incomeCategories = snap.data.quickCapture.incomeCategories
            }
            if (accounts.isEmpty() || expenseCategories.isEmpty()) {
                val wallet = runCatching { storage.loadWalletJournal().wallet?.value }.getOrNull()
                if (wallet != null) {
                    if (accounts.isEmpty()) {
                        accounts = wallet.accounts.map { WidgetRefItem(it.id, it.name) }
                    }
                    if (expenseCategories.isEmpty()) {
                        expenseCategories = wallet.categories
                            .filter { it.kind == "expense" }
                            .map { WidgetCategoryItem(it.id, it.name) }
                    }
                    if (incomeCategories.isEmpty()) {
                        incomeCategories = wallet.categories
                            .filter { it.kind == "income" }
                            .map { WidgetCategoryItem(it.id, it.name) }
                    }
                }
            }
            if (accounts.isEmpty()) {
                WidgetSyncWorker.syncOnce(context)
                store.read(loaded.email)?.let { fresh ->
                    timezone = fresh.data.timezone.ifBlank { "Europe/Kyiv" }
                    accounts = fresh.data.quickCapture.accounts
                    expenseCategories = fresh.data.quickCapture.expenseCategories
                    incomeCategories = fresh.data.quickCapture.incomeCategories
                }
            }
            expenseCategories = WidgetLogic.mergeCategoriesWithCatalog("expense", expenseCategories)
            incomeCategories = WidgetLogic.mergeCategoriesWithCatalog("income", incomeCategories)
        }
        loading = false
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .clickable(
                indication = null,
                interactionSource = remember { MutableInteractionSource() },
                onClick = onClose,
            ),
        contentAlignment = Alignment.BottomCenter,
    ) {
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .imePadding()
                .navigationBarsPadding()
                .clickable(
                    indication = null,
                    interactionSource = remember { MutableInteractionSource() },
                    onClick = {},
                ),
            shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
            color = Color(0xFFF5F5F3),
            shadowElevation = 16.dp,
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 20.dp, vertical = 16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                // Drag handle
                Box(
                    modifier = Modifier
                        .align(Alignment.CenterHorizontally)
                        .width(40.dp)
                        .height(4.dp)
                        .background(Color(0xFFD2D4D8), RoundedCornerShape(999.dp)),
                )

                // Segmented top switcher (all 4 fast actions 1 tap away)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    val tabs = listOf(
                        QuickWidgetSheetActivity.MODE_EXPENSE to "− Витрата",
                        QuickWidgetSheetActivity.MODE_INBOX to "+ Думка",
                        QuickWidgetSheetActivity.MODE_TASK to "+ Задача",
                        QuickWidgetSheetActivity.MODE_INCOME to "+ Дохід",
                    )
                    for ((key, label) in tabs) {
                        val selected = activeTab == key
                        FilterChip(
                            selected = selected,
                            onClick = { activeTab = key },
                            label = {
                                Text(
                                    label,
                                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                )
                            },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = Rhythm.obsidian,
                                selectedLabelColor = Rhythm.onAccent,
                                containerColor = Color.White,
                                labelColor = Rhythm.obsidian,
                            ),
                            border = null,
                            shape = RoundedCornerShape(999.dp),
                        )
                    }
                }

                when {
                    loading -> {
                        Text(
                            "Завантажую швидку форму…",
                            style = MaterialTheme.typography.bodyMedium,
                            color = Color(0xFF5A5F68),
                            modifier = Modifier.padding(vertical = 20.dp),
                        )
                    }

                    session == null -> {
                        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            Text(
                                "Увійди в Life OS",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold,
                                color = Rhythm.obsidian,
                            )
                            Text(
                                "Щоб додавати витрати й думки прямо з робочого столу, спершу відкрий Life OS та увійди в акаунт.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = Color(0xFF5A5F68),
                            )
                            Button(
                                onClick = onOpenMainApp,
                                modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                                shape = RoundedCornerShape(999.dp),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = Rhythm.obsidian,
                                    contentColor = Rhythm.onAccent,
                                ),
                            ) {
                                Text("Відкрити Life OS")
                            }
                        }
                    }

                    activeTab == QuickWidgetSheetActivity.MODE_EXPENSE ||
                        activeTab == QuickWidgetSheetActivity.MODE_INCOME -> {
                        MoneyCaptureForm(
                            kind = activeTab,
                            session = session!!,
                            timezone = timezone,
                            accounts = accounts,
                            categories = if (activeTab == QuickWidgetSheetActivity.MODE_INCOME) incomeCategories else expenseCategories,
                            preset = remember(capturePrefs) { capturePrefs.read() },
                            storage = storage,
                            store = store,
                            onDone = { msg ->
                                Toast.makeText(context, msg, Toast.LENGTH_SHORT).show()
                                onClose()
                            },
                            onOpenApp = onOpenMainApp,
                        )
                    }

                    activeTab == QuickWidgetSheetActivity.MODE_INBOX -> {
                        InboxThoughtForm(
                            session = session!!,
                            timezone = timezone,
                            storage = storage,
                            store = store,
                            onDone = { msg ->
                                Toast.makeText(context, msg, Toast.LENGTH_SHORT).show()
                                onClose()
                            },
                        )
                    }

                    else -> {
                        QuickTaskForm(
                            session = session!!,
                            timezone = timezone,
                            storage = storage,
                            store = store,
                            onDone = { msg ->
                                Toast.makeText(context, msg, Toast.LENGTH_SHORT).show()
                                onClose()
                            },
                        )
                    }
                }

                Spacer(Modifier.height(2.dp))
            }
        }
    }
}

@Composable
private fun MoneyCaptureForm(
    kind: String,
    session: LifeSession,
    timezone: String,
    accounts: List<WidgetRefItem>,
    categories: List<WidgetCategoryItem>,
    preset: com.vvcrm.lifeos.system.QuickCapturePreset,
    storage: LifeStorage,
    store: WidgetSnapshotStore,
    onDone: (String) -> Unit,
    onOpenApp: () -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val focusRequester = remember { FocusRequester() }

    val draftId = remember(kind) { UUID.randomUUID().toString() }
    val newCategoryDraftId = remember(kind) { UUID.randomUUID().toString() }
    var amount by remember(kind) { mutableStateOf("") }
    var note by remember(kind) { mutableStateOf("") }
    var showCustomCategory by remember(kind) { mutableStateOf(false) }
    var customCategoryName by remember(kind) { mutableStateOf("") }
    var selectedAccountId by remember(kind, accounts) {
        mutableStateOf(
            preset.accountId.takeIf { id -> accounts.any { it.id == id } }
                ?: accounts.firstOrNull()?.id.orEmpty(),
        )
    }
    var selectedCategoryName by remember(kind, categories) {
        val byPreset = categories.firstOrNull { it.id != null && it.id == preset.category(kind) }?.name
        mutableStateOf(byPreset ?: categories.firstOrNull()?.name.orEmpty())
    }
    var saving by remember { mutableStateOf(false) }
    var errorText by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(kind) {
        runCatching { focusRequester.requestFocus() }
    }

    val chosenOption = remember(categories, selectedCategoryName, showCustomCategory, customCategoryName) {
        if (showCustomCategory && customCategoryName.trim().isNotEmpty()) {
            val clean = customCategoryName.trim()
            categories.firstOrNull { it.name.equals(clean, ignoreCase = true) }
                ?: WidgetCategoryItem(id = null, name = clean)
        } else {
            categories.firstOrNull { it.name == selectedCategoryName } ?: categories.firstOrNull()
        }
    }

    val parsedMinor = Money.parseToMinor(amount)?.takeIf { it in 1L..9_007_199_254_740_991L }
    val canSubmit = !saving && parsedMinor != null && selectedAccountId.isNotBlank() && chosenOption != null

    fun submit() {
        val minor = parsedMinor ?: return
        val option = chosenOption ?: return
        if (!canSubmit) return
        saving = true
        errorText = null
        scope.launch {
            val zone = runCatching { ZoneId.of(timezone) }.getOrElse { ZoneId.of("Europe/Kyiv") }
            val today = LocalDate.now(zone).toString()

            val effectiveCategoryId = option.id ?: newCategoryDraftId
            val categoryPayload = if (option.id == null) {
                buildJsonObject {
                    put("id", effectiveCategoryId)
                    put("name", option.name.trim())
                    put("kind", kind)
                }
            } else {
                null
            }

            val draft = WalletDraft(
                kind = kind,
                id = draftId,
                amount = amount,
                account = selectedAccountId,
                category = effectiveCategoryId,
                note = note.trim(),
            )
            val body = draft.payload(today)
            if (body == null) {
                errorText = "Перевір суму, рахунок і категорію."
                saving = false
                return@launch
            }

            val api = LifeApiClient()
            val networkResult: ApiResult<*> = SessionCoordinator.ensureFresh(storage, api).let { fresh ->
                when (fresh) {
                    is ApiResult.Success -> {
                        suspend fun sendWith(token: String): ApiResult<*> {
                            if (categoryPayload != null) {
                                val catRes = api.record(token, "categories", categoryPayload)
                                if (catRes is ApiResult.Error) return catRes
                            }
                            return api.record(token, "transactions", body)
                        }
                        var res = sendWith(fresh.value.accessToken)
                        if (res is ApiResult.Error && res.httpStatus == 401) {
                            val retry = SessionCoordinator.ensureFresh(storage, api, forceRefresh = true, expectedEmail = fresh.value.email)
                            if (retry is ApiResult.Success) {
                                res = sendWith(retry.value.accessToken)
                            }
                        }
                        res
                    }
                    is ApiResult.Error -> fresh
                }
            }

            when (networkResult) {
                is ApiResult.Success -> {
                    WidgetSyncWorker.enqueueImmediate(context)
                    val label = if (kind == "income") "Дохід збережено" else "Витрату збережено"
                    onDone("$label · ${Money.formatMinor(minor)}")
                }
                is ApiResult.Error -> {
                    if (networkResult.isNetwork || networkResult.httpStatus >= 500 || networkResult.httpStatus == 0) {
                        val owner = session.email.trim().lowercase(Locale.ROOT)
                        val opLabel = if (kind == "income") "Надходження" else "Витрата"
                        val record = QueuedWalletRecord(
                            owner = owner,
                            id = draftId,
                            body = body,
                            category = categoryPayload,
                            label = "$opLabel · ${option.name} · ${Money.formatMinor(minor)} · $today",
                        )
                        val queued = runCatching {
                            storage.updateWalletJournal { it.enqueue(record) }
                            val count = WidgetSyncWorker.countOfflineQueue(storage, session.email)
                            store.updateOfflineQueueCount(session.email, count)
                            WidgetUpdater.refreshAll(context)
                            true
                        }.getOrDefault(false)
                        if (queued) {
                            onDone("У зашифрованій черзі (офлайн)")
                        } else {
                            errorText = "Не вдалося зберегти в офлайн-чергу."
                            saving = false
                        }
                    } else {
                        errorText = networkResult.message
                        saving = false
                    }
                }
            }
        }
    }

    if (accounts.isEmpty()) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(
                "Спершу додай рахунок в Life OS",
                style = MaterialTheme.typography.titleSmall,
                color = Rhythm.obsidian,
            )
            OutlinedButton(
                onClick = onOpenApp,
                modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                shape = RoundedCornerShape(999.dp),
            ) {
                Text("Відкрити Фінанси")
            }
        }
        return
    }

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            OutlinedTextField(
                value = amount,
                onValueChange = { amount = it.take(18); errorText = null },
                label = { Text(if (kind == "income") "Сума доходу, ₴" else "Сума витрати, ₴") },
                singleLine = true,
                enabled = !saving,
                keyboardOptions = KeyboardOptions(
                    keyboardType = KeyboardType.Decimal,
                    imeAction = ImeAction.Next,
                ),
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.weight(1f).focusRequester(focusRequester),
            )
            LocalDictation(money = true, enabled = !saving) { dictated ->
                amount = dictated.take(18)
                errorText = null
            }
        }

        // Account chips
        Row(
            modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            for (acc in accounts) {
                val sel = acc.id == selectedAccountId
                FilterChip(
                    selected = sel,
                    onClick = { selectedAccountId = acc.id },
                    label = { Text(acc.name, maxLines = 1) },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = Color(0xFFC8DFFE),
                        selectedLabelColor = Rhythm.obsidian,
                        containerColor = Color.White,
                        labelColor = Color(0xFF424752),
                    ),
                    border = null,
                    shape = RoundedCornerShape(999.dp),
                )
            }
        }

        // 2-row category palette (all 20+ presets + existing categories + "+ Своя")
        val splitIndex = (categories.size + 1) / 2
        val row1 = categories.take(splitIndex)
        val row2 = categories.drop(splitIndex)
        val activeCatBg = if (kind == "income") Color(0xFFC9F0C4) else Color(0xFFFFDF91)

        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                for (cat in row1) {
                    val sel = !showCustomCategory && cat.name == selectedCategoryName
                    FilterChip(
                        selected = sel,
                        onClick = {
                            showCustomCategory = false
                            selectedCategoryName = cat.name
                            errorText = null
                        },
                        label = { Text(cat.name, maxLines = 1) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = activeCatBg,
                            selectedLabelColor = Rhythm.obsidian,
                            containerColor = Color.White,
                            labelColor = Color(0xFF424752),
                        ),
                        border = null,
                        shape = RoundedCornerShape(999.dp),
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                for (cat in row2) {
                    val sel = !showCustomCategory && cat.name == selectedCategoryName
                    FilterChip(
                        selected = sel,
                        onClick = {
                            showCustomCategory = false
                            selectedCategoryName = cat.name
                            errorText = null
                        },
                        label = { Text(cat.name, maxLines = 1) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = activeCatBg,
                            selectedLabelColor = Rhythm.obsidian,
                            containerColor = Color.White,
                            labelColor = Color(0xFF424752),
                        ),
                        border = null,
                        shape = RoundedCornerShape(999.dp),
                    )
                }
                FilterChip(
                    selected = showCustomCategory,
                    onClick = {
                        showCustomCategory = !showCustomCategory
                        errorText = null
                    },
                    label = { Text("+ Своя", fontWeight = FontWeight.SemiBold) },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = Rhythm.obsidian,
                        selectedLabelColor = Rhythm.onAccent,
                        containerColor = Color(0xFFEAECE8),
                        labelColor = Rhythm.obsidian,
                    ),
                    border = null,
                    shape = RoundedCornerShape(999.dp),
                )
            }
        }

        if (showCustomCategory) {
            OutlinedTextField(
                value = customCategoryName,
                onValueChange = { customCategoryName = it.take(60); errorText = null },
                label = { Text("Назва нової категорії") },
                singleLine = true,
                enabled = !saving,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth(),
            )
        }

        OutlinedTextField(
            value = note,
            onValueChange = { note = it.take(120) },
            label = { Text("Коментар (необов’язково)") },
            singleLine = true,
            enabled = !saving,
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
            keyboardActions = KeyboardActions(onDone = { if (canSubmit) submit() }),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth(),
        )

        errorText?.let {
            Text(it, color = Color(0xFFB62539), style = MaterialTheme.typography.bodySmall)
        }

        Button(
            onClick = ::submit,
            enabled = canSubmit,
            modifier = Modifier.fillMaxWidth().heightIn(min = 50.dp),
            shape = RoundedCornerShape(999.dp),
            colors = ButtonDefaults.buttonColors(
                containerColor = Rhythm.obsidian,
                contentColor = Rhythm.onAccent,
            ),
        ) {
            Text(
                when {
                    saving -> "Зберігаю…"
                    parsedMinor != null && kind == "income" -> "Записати +${Money.formatMinor(parsedMinor)}"
                    parsedMinor != null -> "Записати −${Money.formatMinor(parsedMinor)}"
                    kind == "income" -> "Зберегти дохід"
                    else -> "Зберегти витрату"
                },
                fontWeight = FontWeight.SemiBold,
            )
        }
    }
}

@Composable
private fun InboxThoughtForm(
    session: LifeSession,
    timezone: String,
    storage: LifeStorage,
    store: WidgetSnapshotStore,
    onDone: (String) -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val focusRequester = remember { FocusRequester() }

    val draftId = remember { UUID.randomUUID().toString() }
    var title by remember { mutableStateOf("") }
    var details by remember { mutableStateOf("") }
    var area by remember { mutableStateOf("personal") }
    var saving by remember { mutableStateOf(false) }
    var errorText by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) {
        runCatching { focusRequester.requestFocus() }
    }

    val canSubmit = !saving && title.trim().isNotEmpty()

    fun submit() {
        val cleanTitle = title.trim()
        if (cleanTitle.isEmpty() || saving) return
        saving = true
        errorText = null
        scope.launch {
            val zone = runCatching { ZoneId.of(timezone) }.getOrElse { ZoneId.of("Europe/Kyiv") }
            val today = LocalDate.now(zone).toString()
            val cleanText = details.trim()

            val api = LifeApiClient()
            val res: ApiResult<*> = SessionCoordinator.ensureFresh(storage, api).let { fresh ->
                when (fresh) {
                    is ApiResult.Success -> {
                        var out = api.submitInboxThought(fresh.value.accessToken, draftId, today, cleanTitle, cleanText, area)
                        if (out is ApiResult.Error && out.httpStatus == 401) {
                            val retry = SessionCoordinator.ensureFresh(storage, api, forceRefresh = true, expectedEmail = fresh.value.email)
                            if (retry is ApiResult.Success) {
                                out = api.submitInboxThought(retry.value.accessToken, draftId, today, cleanTitle, cleanText, area)
                            }
                        }
                        out
                    }
                    is ApiResult.Error -> fresh
                }
            }

            when (res) {
                is ApiResult.Success -> {
                    WidgetSyncWorker.enqueueImmediate(context)
                    onDone("Додано у Вхідні")
                }
                is ApiResult.Error -> {
                    if (res.isNetwork || res.httpStatus >= 500 || res.httpStatus == 0) {
                        val queued = runCatching {
                            storage.changeInbox(
                                session.email,
                                add = PendingThought(draftId, today, cleanTitle, cleanText, area),
                            )
                            val count = WidgetSyncWorker.countOfflineQueue(storage, session.email)
                            store.updateOfflineQueueCount(session.email, count)
                            WidgetUpdater.refreshAll(context)
                            true
                        }.getOrDefault(false)
                        if (queued) {
                            onDone("Думку збережено в офлайн-чергу")
                        } else {
                            errorText = "Не вдалося зберегти чернетку."
                            saving = false
                        }
                    } else {
                        errorText = res.message
                        saving = false
                    }
                }
            }
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            OutlinedTextField(
                value = title,
                onValueChange = { title = it.take(140); errorText = null },
                label = { Text("Думка, ідея або нотатка") },
                singleLine = true,
                enabled = !saving,
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.weight(1f).focusRequester(focusRequester),
            )
            LocalDictation(money = false, enabled = !saving) { dictated ->
                title = (if (title.isBlank()) dictated else "$title $dictated").take(140)
                errorText = null
            }
        }

        OutlinedTextField(
            value = details,
            onValueChange = { details = it.take(600) },
            label = { Text("Деталі (необов’язково)") },
            minLines = 2,
            maxLines = 4,
            enabled = !saving,
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth(),
        )

        Row(
            modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            for ((key, label) in INBOX_AREAS) {
                val sel = area == key
                FilterChip(
                    selected = sel,
                    onClick = { area = key },
                    label = { Text(label) },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = Color(0xFFDFD4FF),
                        selectedLabelColor = Rhythm.obsidian,
                        containerColor = Color.White,
                        labelColor = Color(0xFF424752),
                    ),
                    border = null,
                    shape = RoundedCornerShape(999.dp),
                )
            }
        }

        errorText?.let {
            Text(it, color = Color(0xFFB62539), style = MaterialTheme.typography.bodySmall)
        }

        Button(
            onClick = ::submit,
            enabled = canSubmit,
            modifier = Modifier.fillMaxWidth().heightIn(min = 50.dp),
            shape = RoundedCornerShape(999.dp),
            colors = ButtonDefaults.buttonColors(
                containerColor = Rhythm.obsidian,
                contentColor = Rhythm.onAccent,
            ),
        ) {
            Text(if (saving) "Зберігаю…" else "У Вхідні", fontWeight = FontWeight.SemiBold)
        }
    }
}

@Composable
private fun QuickTaskForm(
    session: LifeSession,
    timezone: String,
    storage: LifeStorage,
    store: WidgetSnapshotStore,
    onDone: (String) -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val focusRequester = remember { FocusRequester() }

    val draftId = remember { UUID.randomUUID().toString() }
    var title by remember { mutableStateOf("") }
    var dueMode by remember { mutableStateOf("today") } // today | tomorrow | none
    var minutes by remember { mutableIntStateOf(20) } // 10 | 20 | 60
    var important by remember { mutableStateOf(false) }
    var saving by remember { mutableStateOf(false) }
    var offlineFallbackAvailable by remember { mutableStateOf(false) }
    var errorText by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) {
        runCatching { focusRequester.requestFocus() }
    }

    val canSubmit = !saving && title.trim().isNotEmpty()

    fun saveAsOfflineThought() {
        val cleanTitle = title.trim()
        if (cleanTitle.isEmpty() || saving) return
        saving = true
        scope.launch {
            val zone = runCatching { ZoneId.of(timezone) }.getOrElse { ZoneId.of("Europe/Kyiv") }
            val today = LocalDate.now(zone).toString()
            runCatching {
                storage.changeInbox(
                    session.email,
                    add = PendingThought(draftId, today, cleanTitle, "Чернетка задачі (офлайн)", "personal"),
                )
                val count = WidgetSyncWorker.countOfflineQueue(storage, session.email)
                store.updateOfflineQueueCount(session.email, count)
                WidgetUpdater.refreshAll(context)
            }
            onDone("Збережено у Вхідні (офлайн)")
        }
    }

    fun submit() {
        val cleanTitle = title.trim()
        if (cleanTitle.isEmpty() || saving) return
        saving = true
        errorText = null
        offlineFallbackAvailable = false
        scope.launch {
            val zone = runCatching { ZoneId.of(timezone) }.getOrElse { ZoneId.of("Europe/Kyiv") }
            val todayDate = LocalDate.now(zone)
            val dueDate = when (dueMode) {
                "today" -> todayDate.toString()
                "tomorrow" -> todayDate.plusDays(1).toString()
                else -> null
            }
            val body = buildJsonObject {
                put("id", draftId)
                put("title", cleanTitle)
                if (dueDate != null) put("due_date", dueDate)
                put("estimated_minutes", minutes)
                put("interruptible", minutes <= 20)
                put("priority", if (important) 3 else 1)
                put("complexity_tier", if (minutes >= 60) 2 else 1)
            }

            val api = LifeApiClient()
            val res: ApiResult<*> = SessionCoordinator.ensureFresh(storage, api).let { fresh ->
                when (fresh) {
                    is ApiResult.Success -> {
                        var out = api.createTask(fresh.value.accessToken, body)
                        if (out is ApiResult.Error && out.httpStatus == 401) {
                            val retry = SessionCoordinator.ensureFresh(storage, api, forceRefresh = true, expectedEmail = fresh.value.email)
                            if (retry is ApiResult.Success) {
                                out = api.createTask(retry.value.accessToken, body)
                            }
                        }
                        out
                    }
                    is ApiResult.Error -> fresh
                }
            }

            when (res) {
                is ApiResult.Success -> {
                    WidgetSyncWorker.enqueueImmediate(context)
                    onDone("Задачу створено")
                }
                is ApiResult.Error -> {
                    if (res.isNetwork) {
                        offlineFallbackAvailable = true
                        errorText = "Немає інтернету. Можна зберегти у Вхідні офлайн, щоб не загубити."
                    } else {
                        errorText = res.message
                    }
                    saving = false
                }
            }
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            OutlinedTextField(
                value = title,
                onValueChange = { title = it.take(180); errorText = null },
                label = { Text("Назва задачі") },
                singleLine = true,
                enabled = !saving,
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                keyboardActions = KeyboardActions(onDone = { if (canSubmit) submit() }),
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.weight(1f).focusRequester(focusRequester),
            )
            LocalDictation(money = false, enabled = !saving) { dictated ->
                title = (if (title.isBlank()) dictated else "$title $dictated").take(180)
                errorText = null
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            listOf("today" to "Сьогодні", "tomorrow" to "Завтра", "none" to "Без дати").forEach { (k, lbl) ->
                FilterChip(
                    selected = dueMode == k,
                    onClick = { dueMode = k },
                    label = { Text(lbl) },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = Color(0xFFC8DFFE),
                        selectedLabelColor = Rhythm.obsidian,
                        containerColor = Color.White,
                    ),
                    border = null,
                    shape = RoundedCornerShape(999.dp),
                )
            }
            listOf(10 to "10 хв", 20 to "20 хв", 60 to "1 год").forEach { (m, lbl) ->
                FilterChip(
                    selected = minutes == m,
                    onClick = { minutes = m },
                    label = { Text(lbl) },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = Color(0xFFC9F0C4),
                        selectedLabelColor = Rhythm.obsidian,
                        containerColor = Color.White,
                    ),
                    border = null,
                    shape = RoundedCornerShape(999.dp),
                )
            }
            FilterChip(
                selected = important,
                onClick = { important = !important },
                label = { Text("Важлива") },
                colors = FilterChipDefaults.filterChipColors(
                    selectedContainerColor = Color(0xFFFFD6C4),
                    selectedLabelColor = Rhythm.obsidian,
                    containerColor = Color.White,
                ),
                border = null,
                shape = RoundedCornerShape(999.dp),
            )
        }

        errorText?.let {
            Text(it, color = Color(0xFFB62539), style = MaterialTheme.typography.bodySmall)
        }

        if (offlineFallbackAvailable) {
            TextButton(
                onClick = ::saveAsOfflineThought,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text("Зберегти у Вхідні офлайн")
            }
        }

        Button(
            onClick = ::submit,
            enabled = canSubmit,
            modifier = Modifier.fillMaxWidth().heightIn(min = 50.dp),
            shape = RoundedCornerShape(999.dp),
            colors = ButtonDefaults.buttonColors(
                containerColor = Rhythm.obsidian,
                contentColor = Rhythm.onAccent,
            ),
        ) {
            Text(if (saving) "Створюю…" else "Створити задачу", fontWeight = FontWeight.SemiBold)
        }
    }
}
