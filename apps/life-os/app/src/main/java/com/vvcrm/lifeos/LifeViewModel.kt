package com.vvcrm.lifeos

import android.app.Application
import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.webkit.CookieManager
import android.webkit.WebStorage
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.vvcrm.lifeos.data.DataEnvelope
import com.vvcrm.lifeos.data.LifeBootstrapResponse
import com.vvcrm.lifeos.data.LifeSession
import com.vvcrm.lifeos.data.LifeStorage
import com.vvcrm.lifeos.data.LifeTask
import com.vvcrm.lifeos.data.needsPostponementReview
import com.vvcrm.lifeos.data.LifeTasksResponse
import com.vvcrm.lifeos.data.LifeTodayResponse
import com.vvcrm.lifeos.data.CachedWallet
import com.vvcrm.lifeos.data.QueuedWalletRecord
import com.vvcrm.lifeos.data.WalletJournal
import com.vvcrm.lifeos.data.TaskFormData
import com.vvcrm.lifeos.data.projectCreateJson
import com.vvcrm.lifeos.data.projectUpdateJson
import com.vvcrm.lifeos.data.taskCreateJson
import com.vvcrm.lifeos.data.taskUpdateJson
import com.vvcrm.lifeos.health.HealthConnectSyncManager
import com.vvcrm.lifeos.health.HealthSyncMeta
import com.vvcrm.lifeos.health.HealthSyncOutcome
import com.vvcrm.lifeos.health.HealthSyncWorker
import com.vvcrm.lifeos.health.SessionCoordinator
import com.vvcrm.lifeos.network.ApiResult
import com.vvcrm.lifeos.network.LifeApiClient
import com.vvcrm.lifeos.reminders.ReminderScheduler
import com.vvcrm.lifeos.util.Money
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.coroutines.resume
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.util.UUID
import java.util.Locale
import com.vvcrm.lifeos.data.Wallet
import com.vvcrm.lifeos.data.WalletDraft

data class WalletQueueItem(val id: String, val label: String, val blocked: String?)

data class LifeUiState(
    val previousTaskId: String? = null,
    val plan: com.vvcrm.lifeos.data.DayPlan? = null,
    val planError: Boolean = false,
    val wallet: Wallet? = null,
    val walletBusy: Boolean = false,
    val walletError: String? = null,
    val walletSaveError: String? = null,
    val walletQueue: List<WalletQueueItem> = emptyList(),
    val walletCacheAt: Long? = null,
    val bootstrapping: Boolean = true,
    val session: LifeSession? = null,
    val email: String = "",
    val today: LifeTodayResponse? = null,
    val bootstrap: LifeBootstrapResponse? = null,
    val tasks: List<LifeTask> = emptyList(),
    val tasksCachedAtMillis: Long? = null,
    val detailTask: LifeTask? = null,
    val detailSubtasks: List<LifeTask> = emptyList(),
    val detailLoading: Boolean = false,
    val cachedAtMillis: Long? = null,
    val offline: Boolean = false,
    val loading: Boolean = false,
    val saving: Boolean = false,
    val error: String? = null,
    val actionMessage: String? = null,
    val webCookiesReady: Boolean = false,
    val webSessionLoading: Boolean = false,
    val webSessionError: String? = null,
    val healthSyncBusy: Boolean = false,
    val healthSyncMeta: HealthSyncMeta? = null,
)

class LifeViewModel(application: Application) : AndroidViewModel(application) {
    private val appContext = application.applicationContext
    private val storage = LifeStorage(application)
    private val sendingInbox=java.util.concurrent.atomic.AtomicBoolean(false)

    suspend fun inboxQueue(add:com.vvcrm.lifeos.data.PendingThought?=null,remove:String?=null):List<com.vvcrm.lifeos.data.PendingThought>{
        val owner=_state.value.session?.email?:error("No session")
        return storage.changeInbox(owner,add,remove)
    }

    suspend fun flushInbox(){
        val current=_state.value.session?:return
        if(!_hasInternet.value||!sendingInbox.compareAndSet(false,true))return
        var sent=false
        try{
            for(row in storage.changeInbox(current.email)){
                val active=_state.value.session?.takeIf { it.email==current.email }?:break
                val payload=kotlinx.serialization.json.buildJsonObject {
                    put("id",kotlinx.serialization.json.JsonPrimitive(row.id))
                    put("title",kotlinx.serialization.json.JsonPrimitive(row.title))
                    put("day",kotlinx.serialization.json.JsonPrimitive(row.day))
                    if (row.text.isNotBlank()) put("text", kotlinx.serialization.json.JsonPrimitive(row.text))
                    if (row.area.isNotBlank()) put("area", kotlinx.serialization.json.JsonPrimitive(row.area))
                }
                val outcome=executeWithAuth(active){api.record(it,"inbox",payload)}?.second
                if(outcome !is ApiResult.Success || outcome.value["id"]!=kotlinx.serialization.json.JsonPrimitive(row.id))break
                storage.changeInbox(current.email,remove=row.id)
                sent=true
            }
        }finally{
            sendingInbox.set(false)
            if(sent&&_state.value.session?.email==current.email)refreshPlan()
        }
    }
    private val api = LifeApiClient()
    private val json = Json { ignoreUnknownKeys = true; isLenient = true; explicitNulls = false }

    private val _state = MutableStateFlow(LifeUiState())
    val state: StateFlow<LifeUiState> = _state.asStateFlow()
    private var walletSessionGeneration = 0
    @Volatile
    private var isLoggingOut = false
    private val connectivity = application.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    private val _hasInternet = MutableStateFlow(
        connectivity.getNetworkCapabilities(connectivity.activeNetwork)
            ?.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) == true,
    )
    val hasInternet: StateFlow<Boolean> = _hasInternet.asStateFlow()

    private val networkCallback = object : ConnectivityManager.NetworkCallback() {
        override fun onCapabilitiesChanged(network: Network, capabilities: NetworkCapabilities) {
            val connected = capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
            val reconnected = connected && !_hasInternet.value
            _hasInternet.value = connected
            if (connected && !isLoggingOut) {
                viewModelScope.launch {
                    if (isLoggingOut) return@launch
                    if (reconnected || _state.value.offline || _state.value.walletQueue.any { it.blocked == null }) {
                        refreshData()
                        flushInbox()
                        if (!_state.value.webCookiesReady) prepareWebSession(force = false)
                    }
                }
            }
        }

        override fun onLost(network: Network) {
            _hasInternet.value = false
        }
    }
    private val networkCallbackRegistered = runCatching { connectivity.registerDefaultNetworkCallback(networkCallback) }.isSuccess

    init {
        restore()
    }

    override fun onCleared() {
        if (networkCallbackRegistered) connectivity.unregisterNetworkCallback(networkCallback)
        super.onCleared()
    }

    private fun walletOwner(email: String) = email.trim().lowercase(Locale.ROOT)

    private fun WalletJournal.itemsFor(owner: String) = records.filter { it.owner == owner }.map {
        WalletQueueItem(it.id, it.label, it.blocked)
    }

    private suspend fun readJournal(): WalletJournal? = try { storage.loadWalletJournal() }
    catch (failure: Exception) { if (failure is CancellationException) throw failure else null }

    private suspend fun editJournal(change: (WalletJournal) -> WalletJournal): WalletJournal? = try {
        storage.updateWalletJournal(change)
    } catch (failure: Exception) { if (failure is CancellationException) throw failure else null }

    private inline fun <reified T> decodeCached(raw: String): T? =
        runCatching { json.decodeFromString<DataEnvelope<T>>(raw).data }.getOrElse {
            runCatching { json.decodeFromString<T>(raw) }.getOrNull()
        }

    private fun restore() {
        viewModelScope.launch {
            val session = storage.loadSession()
            if (session == null) {
                _state.value = LifeUiState(bootstrapping = false)
                return@launch
            }
            val cachedToday = storage.loadToday()
            val cachedBootstrap = storage.loadBootstrap()
            val cachedTasks = storage.loadTasks()
            val owner = walletOwner(session.email)
            val journal = readJournal()
            val cachedWallet = journal?.wallet?.takeIf { it.owner == owner }
            val today = cachedToday?.let { decodeCached<LifeTodayResponse>(it.raw) }
            val bootstrap = cachedBootstrap?.let { decodeCached<LifeBootstrapResponse>(it.raw) }
            val tasksResponse = cachedTasks?.let { decodeCached<LifeTasksResponse>(it.raw) }
            val cachedAt = maxOf(
                cachedToday?.cachedAtMillis ?: 0L,
                cachedBootstrap?.cachedAtMillis ?: 0L,
                cachedTasks?.cachedAtMillis ?: 0L,
            ).takeIf { it > 0L }
            _state.value = LifeUiState(
                bootstrapping = false,
                session = session,
                email = session.email,
                today = today,
                bootstrap = bootstrap,
                tasks = tasksResponse?.tasks.orEmpty(),
                tasksCachedAtMillis = cachedTasks?.cachedAtMillis,
                cachedAtMillis = cachedAt,
                wallet = cachedWallet?.value,
                walletCacheAt = cachedWallet?.cachedAt,
                walletQueue = journal?.itemsFor(owner).orEmpty(),
                offline = true,
                healthSyncMeta = HealthConnectSyncManager.readMeta(appContext),
            )
            refreshData()
            prepareWebSession(force = false)
        }
    }

    fun clearActionMessage() {
        _state.value = _state.value.copy(actionMessage = null)
    }

    fun clearWalletSaveError() {
        _state.value = _state.value.copy(walletSaveError = null)
    }

    fun clearTaskDetail() {
        _state.value = _state.value.copy(detailTask = null, detailSubtasks = emptyList(), detailLoading = false)
    }

    fun login(email: String, password: String) {
        if (!_hasInternet.value) return
        if (email.isBlank() || password.isBlank()) {
            _state.value = _state.value.copy(error = "Вкажіть email і пароль")
            return
        }
        viewModelScope.launch {
            _state.value = _state.value.copy(loading = true, error = null)
            when (val result = api.login(email.trim(), password)) {
                is ApiResult.Success -> {
                    storage.saveSession(result.value)
                    val owner = walletOwner(result.value.email)
                    _state.value = _state.value.copy(
                        session = result.value,
                        email = result.value.email,
                        loading = false,
                        error = null,
                        offline = false,
                        walletQueue = readJournal()?.itemsFor(owner).orEmpty(),
                        healthSyncMeta = HealthConnectSyncManager.readMeta(appContext),
                    )
                    viewModelScope.launch { HealthSyncWorker.scheduleIfPermitted(appContext) }
                    refreshData()
                    prepareWebSession(force = true)
                }
                is ApiResult.Error -> {
                    _state.value = _state.value.copy(loading = false, error = result.message)
                }
            }
        }
    }

    fun refreshData() {
        if (!_hasInternet.value) return
        viewModelScope.launch {
            val current = _state.value
            val initialSession = current.session ?: return@launch
            if (current.loading || current.saving) return@launch
            loadAll(initialSession, showLoading = true)
        }
    }

    private suspend fun loadAll(initial: LifeSession, showLoading: Boolean) {
        if (showLoading) {
            _state.value = _state.value.copy(loading = true, error = null)
        }
        var session = ensureFreshSession(initial) ?: return

        val todayRes = executeWithAuth(session) { api.fetchToday(it) } ?: return
        session = todayRes.first
        val finalToday = todayRes.second
        if (finalToday is ApiResult.Error) {
            handleFetchError(finalToday)
            return
        }
        val todayPair = (finalToday as ApiResult.Success).value
        storage.saveToday(todayPair.second)

        val bootstrapRes = executeWithAuth(session) { api.fetchBootstrap(it) } ?: return
        session = bootstrapRes.first
        val finalBootstrap = bootstrapRes.second
        if (finalBootstrap is ApiResult.Error) {
            _state.value = _state.value.copy(today = todayPair.first, session = session, email = session.email)
            handleFetchError(finalBootstrap)
            return
        }
        val bootstrapPair = (finalBootstrap as ApiResult.Success).value
        storage.saveBootstrap(bootstrapPair.second)

        val tasksRes = executeWithAuth(session) { api.fetchTasks(it) } ?: return
        session = tasksRes.first
        val finalTasks = tasksRes.second
        if (finalTasks is ApiResult.Error) {
            _state.value = _state.value.copy(
                today = todayPair.first,
                bootstrap = bootstrapPair.first,
                session = session,
                email = session.email,
            )
            handleFetchError(finalTasks)
            return
        }
        val tasksPair = (finalTasks as ApiResult.Success).value
        storage.saveTasks(tasksPair.second)

        val now = System.currentTimeMillis()
        _state.value = _state.value.copy(
            today = todayPair.first,
            bootstrap = bootstrapPair.first,
            tasks = tasksPair.first.tasks,
            tasksCachedAtMillis = now,
            cachedAtMillis = now,
            offline = false,
            loading = false,
            error = null,
            session = session,
            email = session.email,
        )
        refreshWallet()
        refreshPlan()
        withContext(Dispatchers.IO) {
            runCatching { ReminderScheduler(appContext).reschedule(tasksPair.first.tasks, now) }
        }
    }

    private var planRequest=0
    fun refreshPlan() {
        val session=_state.value.session ?: return
        val request=++planRequest
        viewModelScope.launch {
            val result=executeWithAuth(session){api.planning(it)}?.second ?: return@launch
            if(request==planRequest && _state.value.session?.email==session.email) {
                val plan=(result as? ApiResult.Success)?.value
                _state.value=_state.value.copy(plan=plan,planError=plan==null)
            }
        }
    }

    suspend fun journalMedia(entry:String,file:com.vvcrm.lifeos.data.JournalFile?,remove:String?):com.vvcrm.lifeos.data.MediaResponse? {
        val current=_state.value.session?:return null
        val result=executeWithAuth(current){api.media(it,entry,file,remove)}?.second
        if(current.email!=_state.value.session?.email)return null
        return (result as? ApiResult.Success)?.value
    }

    fun savePlan(revision:Int,body:com.vvcrm.lifeos.data.Board,done:()->Unit={}) {
        runMutation(onSuccess=done) { token ->
            api.record(token,"plan",body.payload(revision))
        }
    }

    fun schedulePayment(payload:JsonObject,done:()->Unit) {
        runMutation(onSuccess=done) { token -> api.record(token,"recurring",payload) }
    }

    suspend fun pendingPayouts():ApiResult<List<com.vvcrm.lifeos.data.PendingPayout>>? {
        val session=_state.value.session?:return null
        return executeWithAuth(session){api.pendingPayouts(it)}?.second
    }

    fun receivePayout(payout:com.vvcrm.lifeos.data.PendingPayout,account:String,category:String,done:()->Unit) {
        val wallet=_state.value.wallet?:return
        if(wallet.accounts.none { it.id==account } || wallet.categories.none { it.id==category && it.kind=="income" })return
        runMutation(onSuccess=done){token->api.record(token,"payouts",payout.confirmation(account,category))}
    }

    fun reconcileCash(id:String,account:com.vvcrm.lifeos.data.Pocket,actual:Long,done:()->Unit) {
        if(!account.cash || actual<0 || actual==account.balance || _state.value.walletBusy) return
        runMutation(onSuccess=done) { token ->
            api.record(token,"reconcile",buildJsonObject {
                put("id",id)
                put("account_id",account.id)
                put("quoted_minor",account.balance)
                put("actual_minor",actual)
                put("confirmed",true)
            })
        }
    }

    fun renameProject(id: String, name: String, passport: com.vvcrm.lifeos.data.ProjectPassport? = null, done: () -> Unit) {
        runMutation(onSuccess=done) { api.updateProject(it,id,projectUpdateJson(name=name, passport=passport)) }
    }

    fun refreshWallet() {
        val current = _state.value
        val session = current.session ?: return
        if (current.walletBusy || current.offline) return
        val generation = walletSessionGeneration
        _state.value = current.copy(walletBusy = true, walletError = null)
        viewModelScope.launch {
            val owner = walletOwner(session.email)
            if (!current.saving) syncWalletJournal(owner, generation)
            val active = _state.value.session?.takeIf { walletOwner(it.email) == owner } ?: return@launch
            if (walletSessionGeneration != generation) return@launch
            val response = executeWithAuth(active) { api.wallet(it) }
            if (walletSessionGeneration != generation) return@launch
            val res = response?.second
            val cacheAt = System.currentTimeMillis()
            if (res is ApiResult.Success) {
                editJournal { it.copy(wallet = CachedWallet(owner, res.value, cacheAt)) }
            }
            if (walletSessionGeneration != generation) return@launch
            _state.value = _state.value.copy(
                walletBusy = false,
                wallet = (res as? ApiResult.Success)?.value ?: _state.value.wallet,
                walletCacheAt = if (res is ApiResult.Success) cacheAt else _state.value.walletCacheAt,
                walletError = if (res is ApiResult.Success) null else "Фінанси не завантажились. Спробуй ще раз.",
                offline = _state.value.offline || (res is ApiResult.Error && res.isNetwork),
            )
        }
    }

    private suspend fun sendWalletRecord(session: LifeSession, record: QueuedWalletRecord): ApiResult<JsonObject>? =
        executeWithAuth(session) { token ->
            if (record.category != null) {
                val category = api.record(token, "categories", record.category)
                if (category is ApiResult.Error) return@executeWithAuth category
            }
            api.record(token, "transactions", record.body)
        }?.second

    private fun ApiResult.Error.unconfirmed() = isNetwork || httpStatus >= 500 || code == "BAD_RESPONSE"

    private suspend fun syncWalletJournal(owner: String, generation: Int) {
        val journal = readJournal() ?: return
        if (walletSessionGeneration != generation) return
        _state.value = _state.value.copy(walletQueue = journal.itemsFor(owner))
        for (record in journal.records.filter { it.owner == owner && it.blocked == null }) {
            if (walletSessionGeneration != generation) return
            val session = _state.value.session?.takeIf { walletOwner(it.email) == owner } ?: return
            val result = sendWalletRecord(session, record)
            if (walletSessionGeneration != generation) return
            val changed = when (result) {
                is ApiResult.Success -> editJournal { it.remove(owner, record.id) }
                is ApiResult.Error -> if (result.unconfirmed()) return else editJournal { it.block(owner, record.id, result.message) }
                null -> return
            } ?: return
            if (walletSessionGeneration == generation) _state.value = _state.value.copy(walletQueue = changed.itemsFor(owner))
        }
    }

    fun removeBlockedWalletRecord(id: String) {
        val state = _state.value
        val owner = walletOwner(state.session?.email ?: return)
        if (state.walletBusy || state.saving || state.walletQueue.none { it.id == id && it.blocked != null }) return
        val generation = walletSessionGeneration
        _state.value = state.copy(saving = true)
        viewModelScope.launch {
            try {
                val changed = editJournal { it.remove(owner, id) }
                if (walletSessionGeneration != generation) return@launch
                if (changed != null) _state.value = _state.value.copy(walletQueue = changed.itemsFor(owner))
                else _state.value = _state.value.copy(walletSaveError = "Не вдалося оновити локальну чергу.")
            } finally {
                if (walletSessionGeneration == generation) _state.value = _state.value.copy(saving = false)
            }
        }
    }

    fun undoPayment(id:String) {
        val current=_state.value
        if(current.loading || current.saving || current.walletBusy || current.offline) return
        if(current.wallet?.debts?.none { it.lastPayment==id } != false) return
        runMutation(onSuccess={_state.value=_state.value.copy(actionMessage="Платіж скасовано")}) {
            api.undoPayment(it,id)
        }
    }

    suspend fun debtForecast(strategy: String, extraMinor: Long): ApiResult<com.vvcrm.lifeos.data.DebtForecast>? {
        val session = _state.value.session ?: return null
        return executeWithAuth(session) { api.debtForecast(it, strategy, extraMinor) }?.second
    }

    suspend fun debtPaymentHistory(id: String): ApiResult<com.vvcrm.lifeos.data.DebtPaymentHistory>? {
        val session = _state.value.session ?: return null
        return executeWithAuth(session) { api.debtPaymentHistory(it, id) }?.second
    }

    suspend fun budget(): ApiResult<com.vvcrm.lifeos.data.BudgetPlan>? {
        val session = _state.value.session ?: return null
        return executeWithAuth(session) { api.budget(it) }?.second
    }

    suspend fun saveBudget(draft: com.vvcrm.lifeos.data.BudgetDraft): ApiResult<com.vvcrm.lifeos.data.BudgetRevision>? {
        val session = _state.value.session ?: return null
        return executeWithAuth(session) { api.saveBudget(it, draft) }?.second
    }

    suspend fun adaptiveDay(request: com.vvcrm.lifeos.data.AdaptiveDayRequest): ApiResult<com.vvcrm.lifeos.data.AdaptiveDay>? {
        val session = _state.value.session ?: return null
        return executeWithAuth(session) { api.adaptiveDay(it, request) }?.second
    }

    fun recordMoney(draft: WalletDraft, newCategory: String?, debtId: String?, done: () -> Unit) {
        val current = _state.value
        val wallet = current.wallet ?: return
        val session = current.session ?: return
        val transaction = draft.kind == "income" || draft.kind == "expense"
        if (!_hasInternet.value || current.offline || current.walletBusy || current.saving ||
            current.loading || current.walletError != null) return
        val zone = runCatching { java.time.ZoneId.of(current.bootstrap?.settings?.timezone ?: "Europe/Kyiv") }
            .getOrElse { java.time.ZoneId.of("Europe/Kyiv") }
        val today = java.time.LocalDate.now(zone).toString()
        if (wallet.date != today) {
            refreshWallet()
            _state.value = _state.value.copy(walletSaveError = "Дата змінилася. Перевір запис ще раз.")
            return
        }
        val body = draft.payload(today) ?: return
        val path = when (draft.kind) {
            "account" -> "accounts"
            "terms" -> "debt-terms"
            "debt" -> "debts"
            "payment" -> "debts/${debtId ?: return}/payments"
            else -> "transactions"
        }
        val category = newCategory?.takeIf { path == "transactions" }?.let { name ->
            buildJsonObject {
                put("id", draft.category)
                put("kind", draft.kind)
                put("name", name)
            }
        }
        if (transaction) {
            val operation = if (draft.kind == "income") "Надходження" else "Витрата"
            val label = "$operation · ${Money.formatMinor(Money.parseToMinor(draft.amount) ?: return)} · $today"
            submitTransaction(session, QueuedWalletRecord(walletOwner(session.email), draft.id, body, category, label), done)
        } else submitWalletRecord(session, path, body, done)
    }

    private fun submitTransaction(session: LifeSession, record: QueuedWalletRecord, done: () -> Unit) {
        val generation = walletSessionGeneration
        _state.value = _state.value.copy(saving = true, actionMessage = null, walletSaveError = null)
        viewModelScope.launch {
            try {
                val queued = editJournal { it.enqueue(record) }
                if (walletSessionGeneration != generation) return@launch
                if (queued == null) {
                    _state.value = _state.value.copy(walletSaveError = "Не вдалося захистити запис у локальній черзі. Спробуй ще раз.")
                    return@launch
                }
                _state.value = _state.value.copy(walletQueue = queued.itemsFor(record.owner))
                val response = if (_state.value.offline) null else sendWalletRecord(session, record)
                if (walletSessionGeneration != generation) return@launch
                when {
                    response is ApiResult.Success -> {
                        val changed = editJournal { it.remove(record.owner, record.id) }
                        if (walletSessionGeneration != generation) return@launch
                        _state.value = _state.value.copy(actionMessage = "Збережено", walletQueue = changed?.itemsFor(record.owner) ?: _state.value.walletQueue)
                        done()
                        refreshWallet()
                        refreshPlan()
                    }
                    response is ApiResult.Error && !response.unconfirmed() -> {
                        val changed = editJournal {
                            if (response.httpStatus == 409) it.block(record.owner, record.id, response.message)
                            else it.remove(record.owner, record.id)
                        }
                        if (walletSessionGeneration != generation) return@launch
                        _state.value = _state.value.copy(walletSaveError = response.message,
                            walletQueue = changed?.itemsFor(record.owner) ?: _state.value.walletQueue)
                        if (response.httpStatus == 409) done()
                    }
                    else -> {
                        _state.value = _state.value.copy(actionMessage = "Запис у черзі. Баланс оновиться після підтвердження.")
                        done()
                    }
                }
            } finally {
                if (walletSessionGeneration == generation) _state.value = _state.value.copy(saving = false)
            }
        }
    }

    private fun submitWalletRecord(session: LifeSession, path: String, body: JsonObject, done: () -> Unit) {
        val generation = walletSessionGeneration
        _state.value = _state.value.copy(saving = true, actionMessage = null, walletSaveError = null)
        viewModelScope.launch {
            try {
                val result = executeWithAuth(session) { token -> api.record(token, path, body) }
                if (walletSessionGeneration != generation || _state.value.session?.email != session.email) return@launch
                when (val res = result?.second) {
                    is ApiResult.Success -> {
                        _state.value = _state.value.copy(actionMessage = "Збережено")
                        done()
                        refreshWallet()
                        refreshPlan()
                    }
                    is ApiResult.Error -> _state.value = _state.value.copy(
                        walletSaveError = if (res.isNetwork) "Перевір зв’язок і повтори цей запис" else res.message,
                    )
                    null -> Unit
                }
            } finally {
                if (walletSessionGeneration == generation) _state.value = _state.value.copy(saving = false)
            }
        }
    }

    fun loadTaskDetail(id: String) {
        viewModelScope.launch {
            val current = _state.value
            val cached = current.tasks.find { it.id == id }
            if (current.offline) {
                _state.value = current.copy(
                    previousTaskId = cached?.takeIf { it.status == "todo" }?.id ?: current.previousTaskId,
                    detailTask = cached,
                    detailSubtasks = current.tasks.filter { it.parentTaskId == id },
                    detailLoading = false,
                )
                return@launch
            }
            val initialSession = current.session ?: return@launch
            _state.value = current.copy(detailLoading = true, detailTask = cached, error = null)
            val result = executeWithAuth(initialSession) { api.fetchTask(it, id) } ?: return@launch
            when (val res = result.second) {
                is ApiResult.Success -> {
                    _state.value = _state.value.copy(
                        detailTask = res.value.task,
                        previousTaskId = res.value.task.takeIf { it.status == "todo" }?.id ?: _state.value.previousTaskId,
                        detailSubtasks = res.value.subtasks,
                        detailLoading = false,
                        session = result.first,
                        email = result.first.email,
                    )
                }
                is ApiResult.Error -> {
                    _state.value = _state.value.copy(
                        detailLoading = false,
                        offline = res.isNetwork,
                        error = if (res.isNetwork) null else res.message,
                    )
                }
            }
        }
    }

    fun createTask(form: TaskFormData, id: String = UUID.randomUUID().toString(), onDone: (() -> Unit)? = null) {
        runMutation(onSuccess = {
            if (onDone != null) onDone()
        }) { token ->
            api.createTask(token, taskCreateJson(id, form))
        }
    }

    fun updateTask(id: String, form: TaskFormData, status: String? = null, onDone: (() -> Unit)? = null) {
        val previousCount = _state.value.detailTask?.takeIf { it.id == id }?.postponementCount ?: 0
        var showReview = false
        runMutation(reloadDetailId = id, onSuccess = { if (!showReview) onDone?.invoke() }) { token ->
            val result = api.updateTask(token, id, taskUpdateJson(form, status))
            val task = (result as? ApiResult.Success)?.value?.task
            showReview = task != null && task.postponementCount > previousCount && task.needsPostponementReview()
            result
        }
    }

    fun savePostponementReason(task: LifeTask, reason: String) {
        runMutation(reloadDetailId = task.id) { token ->
            api.updateTask(token, task.id, buildJsonObject {
                put("postponement_review", buildJsonObject {
                    put("count", task.postponementCount)
                    put("reason", reason)
                })
            })
        }
    }

    fun setTaskStatus(id: String, status: String, reloadDetailId: String? = null) {
        runMutation(reloadDetailId = reloadDetailId) { token ->
            api.updateTask(token, id, buildJsonObject { put("status", status) })
        }
    }

    fun deleteTask(id: String, onDone: (() -> Unit)? = null) {
        runMutation(onSuccess = {
            clearTaskDetail()
            if (onDone != null) onDone()
        }) { token ->
            api.deleteTask(token, id)
        }
    }

    fun createSubtask(parentId: String, title: String, onDone: (() -> Unit)? = null) {
        val clean = title.trim()
        if (clean.isEmpty()) {
            _state.value = _state.value.copy(actionMessage = "Введіть назву підзадачі")
            return
        }
        val id = UUID.randomUUID().toString()
        runMutation(reloadDetailId = parentId, onSuccess = {
            if (onDone != null) onDone()
        }) { token ->
            api.createTask(token, taskCreateJson(id, TaskFormData(title = clean, parentTaskId = parentId)))
        }
    }

    fun createProject(
        name: String, passport: com.vvcrm.lifeos.data.ProjectPassport? = null,
        id: String = UUID.randomUUID().toString(), onDone: (() -> Unit)? = null,
    ) {
        val clean = name.trim()
        if (clean.isEmpty()) {
            _state.value = _state.value.copy(actionMessage = "Вкажіть назву проєкту")
            return
        }
        runMutation(onSuccess = {
            if (onDone != null) onDone()
        }) { token ->
            api.createProject(token, projectCreateJson(id, clean, passport=passport))
        }
    }

    fun archiveProject(id: String, archived: Boolean) {
        runMutation { token ->
            api.updateProject(token, id, projectUpdateJson(archived = archived))
        }
    }

    fun deleteProject(id: String) {
        runMutation { token ->
            api.deleteProject(token, id)
        }
    }

    private fun <T> runMutation(
        reloadDetailId: String? = null,
        onSuccess: (() -> Unit)? = null,
        block: suspend (token: String) -> ApiResult<T>,
    ) {
        val current = _state.value
        if (!_hasInternet.value || current.offline) {
            _state.value = current.copy(actionMessage = "Немає інтернету")
            return
        }
        val initialSession = current.session ?: return
        if (current.saving) return
        viewModelScope.launch {
            _state.value = current.copy(saving = true, error = null, actionMessage = null)
            val result = executeWithAuth(initialSession, block) ?: return@launch
            when (val res = result.second) {
                is ApiResult.Success -> {
                    _state.value = _state.value.copy(
                        saving = false,
                        session = result.first,
                        email = result.first.email,
                    )
                    loadAll(result.first, showLoading = false)
                    if (reloadDetailId != null) {
                        loadTaskDetail(reloadDetailId)
                    }
                    onSuccess?.invoke()
                }
                is ApiResult.Error -> {
                    val msg = if (res.fieldErrors.isNotEmpty()) {
                        res.fieldErrors.values.joinToString("; ")
                    } else {
                        res.message
                    }
                    _state.value = _state.value.copy(
                        saving = false,
                        offline = res.isNetwork,
                        actionMessage = if (res.isNetwork) "Немає мережі: зміни недоступні" else msg,
                    )
                }
            }
        }
    }

    private suspend fun <T> executeWithAuth(
        initialSession: LifeSession,
        call: suspend (token: String) -> ApiResult<T>,
    ): Pair<LifeSession, ApiResult<T>>? {
        if (!_hasInternet.value) return initialSession to ApiResult.Error("NETWORK", "Немає інтернету")
        var session = ensureFreshSession(initialSession) ?: return null
        var result = call(session.accessToken)
        if (result is ApiResult.Error && result.httpStatus == 401) {
            session = refreshSession(session) ?: return null
            result = call(session.accessToken)
        }
        if (result is ApiResult.Error && result.httpStatus == 401) {
            signOutLocally("Сесія завершилася, увійдіть ще раз")
            return null
        }
        return session to result
    }

    private suspend fun ensureFreshSession(session: LifeSession): LifeSession? {
        if (isLoggingOut) return null
        return when (val result = SessionCoordinator.ensureFresh(storage, api, forceRefresh = false, expectedEmail = session.email)) {
            is ApiResult.Success -> {
                if (isLoggingOut) return null
                if (result.value != _state.value.session) {
                    _state.value = _state.value.copy(session = result.value, email = result.value.email)
                }
                result.value
            }
            is ApiResult.Error -> {
                if (result.isNetwork) {
                    _state.value = _state.value.copy(loading = false, saving = false, offline = true)
                } else {
                    signOutLocally("Сесія завершилася, увійдіть ще раз")
                }
                null
            }
        }
    }

    private suspend fun refreshSession(session: LifeSession): LifeSession? {
        if (isLoggingOut) return null
        return when (val result = SessionCoordinator.ensureFresh(storage, api, forceRefresh = true, expectedEmail = session.email)) {
            is ApiResult.Success -> {
                if (isLoggingOut) return null
                _state.value = _state.value.copy(session = result.value, email = result.value.email)
                result.value
            }
            is ApiResult.Error -> {
                if (result.isNetwork) {
                    _state.value = _state.value.copy(loading = false, saving = false, offline = true)
                } else {
                    signOutLocally("Сесія завершилася, увійдіть ще раз")
                }
                null
            }
        }
    }

    private fun handleFetchError(error: ApiResult.Error) {
        if (error.isNetwork) {
            _state.value = _state.value.copy(loading = false, offline = true, error = null)
        } else {
            _state.value = _state.value.copy(loading = false, offline = false, error = error.message)
        }
    }

    fun prepareWebSession(force: Boolean = false) {
        if (isLoggingOut || !_hasInternet.value) return
        val current = _state.value
        val initialSession = current.session ?: return
        if (!force && (current.webCookiesReady || current.webSessionLoading)) return
        val expectedGen = walletSessionGeneration
        viewModelScope.launch {
            _state.value = _state.value.copy(
                webSessionLoading = true,
                webSessionError = null,
                webCookiesReady = if (force) false else _state.value.webCookiesReady,
            )
            var active = ensureFreshSession(initialSession) ?: run {
                _state.value = _state.value.copy(webSessionLoading = false)
                return@launch
            }
            if (isLoggingOut || walletSessionGeneration != expectedGen) return@launch
            var result = api.createWebSession(active.accessToken, active.refreshToken)
            if (result is ApiResult.Error && result.httpStatus == 401) {
                active = refreshSession(active) ?: run {
                    _state.value = _state.value.copy(webSessionLoading = false)
                    return@launch
                }
                if (isLoggingOut || walletSessionGeneration != expectedGen) return@launch
                result = api.createWebSession(active.accessToken, active.refreshToken)
            }
            if (isLoggingOut || walletSessionGeneration != expectedGen || _state.value.session == null) {
                return@launch
            }
            when (result) {
                is ApiResult.Success -> {
                    val (body, setCookies) = result.value
                    val updatedSession = if (body.accessToken.isNotBlank() && body.refreshToken.isNotBlank()) {
                        active.copy(
                            accessToken = body.accessToken,
                            refreshToken = body.refreshToken,
                            expiresAtSeconds = if (body.expiresAtSeconds > 0L) body.expiresAtSeconds else active.expiresAtSeconds,
                            email = body.email.ifBlank { active.email },
                        )
                    } else active
                    if (updatedSession != active) {
                        SessionCoordinator.persistUpdated(storage, updatedSession)
                    }
                    if (isLoggingOut || walletSessionGeneration != expectedGen || _state.value.session == null) {
                        return@launch
                    }
                    withContext(Dispatchers.Main) {
                        val cm = CookieManager.getInstance()
                        cm.setAcceptCookie(true)
                        val origin = BuildConfig.DEFAULT_LIFE_URL.trimEnd('/')
                        for (cookieHeader in setCookies) {
                            cm.setCookie(origin, cookieHeader)
                        }
                        cm.flush()
                    }
                    _state.value = _state.value.copy(
                        session = updatedSession,
                        email = updatedSession.email,
                        webCookiesReady = true,
                        webSessionLoading = false,
                        webSessionError = null,
                        offline = false,
                    )
                    autoSyncHealthIfDue()
                }
                is ApiResult.Error -> {
                    if (result.httpStatus == 401 || result.httpStatus == 403) {
                        signOutLocally(result.message)
                    } else {
                        _state.value = _state.value.copy(
                            webSessionLoading = false,
                            webSessionError = result.message,
                        )
                    }
                }
            }
        }
    }

    fun syncHealthConnect(
        days: Int = 7,
        silent: Boolean = false,
        onComplete: ((HealthSyncOutcome) -> Unit)? = null,
    ) {
        if (isLoggingOut) {
            onComplete?.invoke(HealthSyncOutcome(false, 0, "Сесія завершена."))
            return
        }
        val session = _state.value.session ?: run {
            onComplete?.invoke(HealthSyncOutcome(false, 0, "Увійди в акаунт для синхронізації."))
            return
        }
        if (!_hasInternet.value) {
            val out = HealthSyncOutcome(false, 0, "Немає інтернету для синхронізації Mi Fitness.")
            if (!silent) _state.value = _state.value.copy(actionMessage = out.message)
            onComplete?.invoke(out)
            return
        }
        if (_state.value.healthSyncBusy) {
            onComplete?.invoke(HealthSyncOutcome(true, 0, "Синхронізація вже триває…"))
            return
        }
        viewModelScope.launch {
            _state.value = _state.value.copy(healthSyncBusy = true)
            val tz = _state.value.bootstrap?.settings?.timezone ?: "Europe/Kyiv"
            val authRes = executeWithAuth(session) { token ->
                HealthConnectSyncManager.syncToServer(appContext, api, token, tz, days)
            }
            val outcome = when (val inner = authRes?.second) {
                is ApiResult.Success -> inner.value
                is ApiResult.Error -> HealthSyncOutcome(
                    ok = false,
                    syncedDays = 0,
                    message = inner.message,
                    isRetryable = inner.isNetwork || inner.httpStatus >= 500,
                )
                null -> HealthSyncOutcome(false, 0, "Не вдалося виконати синхронізацію Mi Fitness.")
            }
            val meta = HealthConnectSyncManager.readMeta(appContext)
            if (outcome.ok) HealthSyncWorker.scheduleIfPermitted(appContext)
            _state.value = _state.value.copy(
                healthSyncBusy = false,
                healthSyncMeta = meta,
                actionMessage = if (silent) _state.value.actionMessage else outcome.message,
            )
            onComplete?.invoke(outcome)
        }
    }

    fun autoSyncHealthIfDue() {
        if (isLoggingOut || !_hasInternet.value || _state.value.healthSyncBusy) return
        if (_state.value.session == null) return
        viewModelScope.launch {
            if (isLoggingOut) return@launch
            if (!HealthConnectSyncManager.shouldAutoSync(appContext, 20L)) return@launch
            if (!HealthConnectSyncManager.hasAnyReadPermission(appContext)) return@launch
            syncHealthConnect(days = 7, silent = true)
        }
    }

    fun enqueueOfflineTransaction(
        kind: String,
        amountText: String,
        accountId: String,
        categoryId: String,
        note: String,
        done: () -> Unit,
    ) {
        val current = _state.value
        val session = current.session ?: return
        val wallet = current.wallet ?: return
        if (kind != "expense" && kind != "income") return
        if (wallet.accounts.none { it.id == accountId }) return
        if (wallet.categories.none { it.id == categoryId && it.kind == kind }) {
            _state.value = current.copy(walletSaveError = "Обрана категорія не відповідає типу операції.")
            return
        }
        val minor = Money.parseToMinor(amountText) ?: return
        if (minor <= 0L || current.saving) return
        val zone = runCatching { java.time.ZoneId.of(current.bootstrap?.settings?.timezone ?: "Europe/Kyiv") }
            .getOrElse { java.time.ZoneId.of("Europe/Kyiv") }
        val today = java.time.LocalDate.now(zone).toString()
        val id = UUID.randomUUID().toString()
        val draft = WalletDraft(
            id = id,
            kind = kind,
            account = accountId,
            category = categoryId,
            amount = amountText,
            note = note,
        )
        val body = draft.payload(today) ?: return
        val operation = if (kind == "income") "Надходження" else "Витрата"
        val label = "$operation · ${Money.formatMinor(minor)} · $today"
        submitTransaction(
            session = session,
            record = QueuedWalletRecord(walletOwner(session.email), id, body, null, label),
            done = done,
        )
    }

    fun logout() {
        if (isLoggingOut) return
        isLoggingOut = true
        val session = _state.value.session
        discardWalletSession()
        // Immediately clear in-memory session so WebView/network callbacks can never race auto-relogin
        _state.value = LifeUiState(bootstrapping = false)
        viewModelScope.launch {
            try {
                clearNativeStateOnSignOut()
                if (session != null) {
                    withTimeoutOrNull(4_000L) {
                        runCatching { api.logout(session.accessToken, session.refreshToken) }
                    }
                }
            } finally {
                isLoggingOut = false
            }
        }
    }

    private suspend fun signOutLocally(message: String) {
        if (isLoggingOut) return
        isLoggingOut = true
        discardWalletSession()
        _state.value = LifeUiState(bootstrapping = false, error = message)
        try {
            clearNativeStateOnSignOut()
        } finally {
            isLoggingOut = false
        }
    }

    private suspend fun clearNativeStateOnSignOut() {
        runCatching { ReminderScheduler(appContext).cancelAll() }
        runCatching { HealthSyncWorker.cancel(appContext) }
        runCatching { HealthConnectSyncManager.clearMeta(appContext) }
        runCatching { com.vvcrm.lifeos.system.WidgetSyncWorker.cancel(appContext) }
        runCatching { com.vvcrm.lifeos.system.WidgetSnapshotStore(appContext).clear() }
        runCatching { com.vvcrm.lifeos.system.WidgetUpdater.refreshAll(appContext) }
        withContext(Dispatchers.Main) {
            runCatching {
                val cm = CookieManager.getInstance()
                suspendCancellableCoroutine<Unit> { cont ->
                    cm.removeAllCookies {
                        cm.flush()
                        if (cont.isActive) cont.resume(Unit)
                    }
                }
            }
            runCatching { WebStorage.getInstance().deleteAllData() }
        }
        storage.clearSession()
        storage.clearCache()
        editJournal { it.copy(wallet = null) }
    }

    private fun discardWalletSession() {
        walletSessionGeneration++
    }
}
