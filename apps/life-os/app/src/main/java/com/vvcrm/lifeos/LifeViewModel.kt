package com.vvcrm.lifeos

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.vvcrm.lifeos.data.DataEnvelope
import com.vvcrm.lifeos.data.LifeBootstrapResponse
import com.vvcrm.lifeos.data.LifeSession
import com.vvcrm.lifeos.data.LifeStorage
import com.vvcrm.lifeos.data.LifeTask
import com.vvcrm.lifeos.data.LifeTasksResponse
import com.vvcrm.lifeos.data.LifeTodayResponse
import com.vvcrm.lifeos.data.TaskFormData
import com.vvcrm.lifeos.data.projectCreateJson
import com.vvcrm.lifeos.data.projectUpdateJson
import com.vvcrm.lifeos.data.taskCreateJson
import com.vvcrm.lifeos.data.taskUpdateJson
import com.vvcrm.lifeos.network.ApiResult
import com.vvcrm.lifeos.network.LifeApiClient
import com.vvcrm.lifeos.reminders.ReminderScheduler
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.util.UUID
import com.vvcrm.lifeos.data.Wallet
import com.vvcrm.lifeos.data.WalletDraft

data class LifeUiState(
    val plan: com.vvcrm.lifeos.data.DayPlan? = null,
    val planError: Boolean = false,
    val wallet: Wallet? = null,
    val walletBusy: Boolean = false,
    val walletError: String? = null,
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
)

class LifeViewModel(application: Application) : AndroidViewModel(application) {
    private val appContext = application.applicationContext
    private val storage = LifeStorage(application)
    private val api = LifeApiClient()
    private val json = Json { ignoreUnknownKeys = true; isLenient = true; explicitNulls = false }

    private val _state = MutableStateFlow(LifeUiState())
    val state: StateFlow<LifeUiState> = _state.asStateFlow()

    init {
        restore()
    }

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
                offline = today != null || bootstrap != null || tasksResponse != null,
            )
            refreshData()
        }
    }

    fun clearActionMessage() {
        _state.value = _state.value.copy(actionMessage = null)
    }

    fun clearTaskDetail() {
        _state.value = _state.value.copy(detailTask = null, detailSubtasks = emptyList(), detailLoading = false)
    }

    fun login(email: String, password: String) {
        if (email.isBlank() || password.isBlank()) {
            _state.value = _state.value.copy(error = "Вкажіть email і пароль")
            return
        }
        viewModelScope.launch {
            _state.value = _state.value.copy(loading = true, error = null)
            when (val result = api.login(email.trim(), password)) {
                is ApiResult.Success -> {
                    storage.saveSession(result.value)
                    _state.value = _state.value.copy(
                        session = result.value,
                        email = result.value.email,
                        loading = false,
                        error = null,
                        offline = false,
                    )
                    refreshData()
                }
                is ApiResult.Error -> {
                    _state.value = _state.value.copy(loading = false, error = result.message)
                }
            }
        }
    }

    fun refreshData() {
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

    fun savePlan(revision:Int,body:com.vvcrm.lifeos.data.Board,done:()->Unit={}) {
        runMutation(onSuccess=done) { token ->
            api.record(token,"plan",body.payload(revision))
        }
    }

    fun renameProject(id:String,name:String,done:()->Unit) {
        runMutation(onSuccess=done) { api.updateProject(it,id,projectUpdateJson(name=name)) }
    }

    fun refreshWallet() {
        val current = _state.value
        val session = current.session ?: return
        if (current.walletBusy || current.offline) return
        _state.value = current.copy(walletBusy = true, walletError = null)
        viewModelScope.launch {
            val response = executeWithAuth(session) { api.wallet(it) }
            if (_state.value.session?.email != session.email) return@launch
            val res = response?.second
            _state.value = _state.value.copy(
                walletBusy = false,
                wallet = (res as? ApiResult.Success)?.value,
                walletError = if (res is ApiResult.Success) null else "Фінанси не завантажились. Спробуй ще раз.",
            )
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

    fun recordMoney(draft: WalletDraft, newCategory: String?, debtId: String?, done: () -> Unit) {
        val current = _state.value
        val wallet = current.wallet ?: return
        val session = current.session ?: return
        if (current.walletBusy || current.offline || current.saving || current.loading) return
        val zone = java.time.ZoneId.of(current.bootstrap?.settings?.timezone ?: "Europe/Kyiv")
        if (wallet.date != java.time.LocalDate.now(zone).toString()) {
            refreshWallet()
            _state.value = _state.value.copy(actionMessage = "Дата змінилася. Перевір запис ще раз.")
            return
        }
        val body = draft.payload(wallet.date) ?: return
        val path = when (draft.kind) {
            "account" -> "accounts"
            "terms" -> "debt-terms"
            "debt" -> "debts"
            "payment" -> "debts/${debtId ?: return}/payments"
            else -> "transactions"
        }
        _state.value = current.copy(saving = true, actionMessage = null)
        viewModelScope.launch {
            try {
                val result = executeWithAuth(session) { token ->
                    if (newCategory != null && path == "transactions") {
                        val category = api.record(token,"categories",buildJsonObject {
                            put("id",draft.category)
                            put("kind",draft.kind)
                            put("name",newCategory)
                        })
                        if (category is ApiResult.Error) return@executeWithAuth category
                    }
                    api.record(token, path, body)
                } ?: return@launch
                if (_state.value.session?.email != session.email) return@launch
                when (val res = result.second) {
                    is ApiResult.Success -> {
                        _state.value = _state.value.copy(wallet = null, actionMessage = "Збережено")
                        done()
                        refreshWallet()
                        refreshPlan()
                    }
                    is ApiResult.Error -> _state.value = _state.value.copy(
                        actionMessage = if (res.isNetwork) "Перевір зв’язок і повтори цей запис" else res.message
                    )
                }
            } finally {
                _state.value = _state.value.copy(saving = false)
            }
        }
    }

    fun loadTaskDetail(id: String) {
        viewModelScope.launch {
            val current = _state.value
            val cached = current.tasks.find { it.id == id }
            if (current.offline) {
                _state.value = current.copy(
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
        runMutation(reloadDetailId = id, onSuccess = {
            if (onDone != null) onDone()
        }) { token ->
            api.updateTask(token, id, taskUpdateJson(form, status))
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

    fun createProject(name: String, onDone: (() -> Unit)? = null) {
        val clean = name.trim()
        if (clean.isEmpty()) {
            _state.value = _state.value.copy(actionMessage = "Вкажіть назву проєкту")
            return
        }
        val id = UUID.randomUUID().toString()
        runMutation(onSuccess = {
            if (onDone != null) onDone()
        }) { token ->
            api.createProject(token, projectCreateJson(id, clean))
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
        if (current.offline) {
            _state.value = current.copy(actionMessage = "Немає мережі: зміни недоступні")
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
        val nowSeconds = System.currentTimeMillis() / 1000
        if (session.expiresAtSeconds - nowSeconds > 60) return session
        return refreshSession(session)
    }

    private suspend fun refreshSession(session: LifeSession): LifeSession? =
        when (val result = api.refresh(session.refreshToken)) {
            is ApiResult.Success -> {
                val updated = result.value.copy(email = result.value.email.ifBlank { session.email })
                storage.saveSession(updated)
                _state.value = _state.value.copy(session = updated, email = updated.email)
                updated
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

    private fun handleFetchError(error: ApiResult.Error) {
        if (error.isNetwork) {
            _state.value = _state.value.copy(loading = false, offline = true, error = null)
        } else {
            _state.value = _state.value.copy(loading = false, offline = false, error = error.message)
        }
    }

    fun logout() {
        viewModelScope.launch {
            val session = _state.value.session
            if (session != null) {
                api.logout(session.accessToken, session.refreshToken)
            }
            runCatching { ReminderScheduler(appContext).cancelAll() }
            storage.clearSession()
            storage.clearCache()
            _state.value = LifeUiState(bootstrapping = false)
        }
    }

    private suspend fun signOutLocally(message: String) {
        runCatching { ReminderScheduler(appContext).cancelAll() }
        storage.clearSession()
        storage.clearCache()
        _state.value = LifeUiState(bootstrapping = false, error = message)
    }
}
