<script setup>
// CSO 交房文件管理页（REQ-005 AC-001~AC-009、AC-015、AC-019、AC-021、AC-022）。页码放在路由 query（page）。
// 角色不是 CSO 时不请求列表，显示「无权限执行此操作」（D2）。可见范围不展示、不可改（AC-022）。
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ApiError } from '@/api/http'
import { logout } from '@/api/session'
import {
  ERROR_CODES,
  MESSAGES,
  PAGE_SIZE,
  STATUS,
  fetchDocuments,
  fetchMyRole,
  flattenDescription,
  openDocumentFile,
  takeDownDocument,
} from '@/api/doc'
import { formatDateTime, formatFileSize } from '@/utils/format'
import UiButton from '@/components/UiButton.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import DocToast from './DocToast.vue'
import UploadDialog from './UploadDialog.vue'
import EditDialog from './EditDialog.vue'
import { useNotice } from './useNotice'
import './doc-page.css'

const ROUTE_NAME = 'cso-documents'
const route = useRoute()
const router = useRouter()
const { notice, show } = useNotice()

const pageNo = computed(() => {
  const n = Number(route.query.page)
  return Number.isInteger(n) && n >= 1 && n <= 2147483647 ? n : 1
})

// loading | error | noperm | empty | ready
const phase = ref('loading')
const items = ref([])
const total = ref(0)
const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))
let seq = 0

const uploadOpen = ref(false)
const editDoc = ref(null)
const takeDownDoc = ref(null)
const takingDown = ref(false)

function statusOf(status) {
  return STATUS[status] ?? { label: status, tone: 'neutral' }
}

function queryOf(page) {
  return page > 1 ? { page: String(page) } : {}
}

async function load() {
  const mine = ++seq
  phase.value = 'loading'
  try {
    const role = await fetchMyRole()
    if (mine !== seq) return
    if (role !== 'CSO') {
      phase.value = 'noperm' // AC-017：角色不符不请求列表
      return
    }
    const res = await fetchDocuments({ pageNo: pageNo.value })
    if (mine !== seq) return
    const lastPage = Math.ceil(res.total / PAGE_SIZE)
    if (res.items.length === 0 && res.total > 0 && pageNo.value > lastPage) {
      router.replace({ name: ROUTE_NAME, query: queryOf(lastPage) }) // AC-020 口径同屋主页
      return
    }
    items.value = res.items
    total.value = res.total
    phase.value = res.total === 0 ? 'empty' : 'ready'
  } catch (err) {
    if (mine !== seq) return
    const code = err instanceof ApiError ? err.code : null
    if (code === ERROR_CODES.AUTH_UNAUTHENTICATED) {
      logout(router)
      return
    }
    phase.value = code === ERROR_CODES.AUTH_FORBIDDEN ? 'noperm' : 'error' // AC-019
  }
}

onMounted(load)
onBeforeUnmount(() => seq++)
// 翻页只改 query，组件复用（提示条不因翻页消失），这里随 query 重新加载
watch(
  () => route.fullPath,
  () => {
    if (route.name === ROUTE_NAME) load()
  },
)

function gotoPage(page) {
  const target = router.resolve({ name: ROUTE_NAME, query: queryOf(page) })
  if (target.fullPath === route.fullPath) load()
  else router.push(target)
}

async function open(item) {
  const { message, reload } = await openDocumentFile(item.documentId)
  if (message) show(message, 'error')
  if (reload) load()
}

// 上传（AC-002、AC-005）
function onUploadClose(canceled) {
  uploadOpen.value = false
  if (canceled) show(MESSAGES.uploadCanceled)
}

function onUploaded() {
  uploadOpen.value = false
  show(MESSAGES.uploaded)
  gotoPage(1) // 新文件出现在列表最前
}

// 修改（AC-007、AC-021）
function onEditDone({ message, tone }) {
  editDoc.value = null
  show(message, tone)
  load()
}

// 下架（AC-008、AC-021）：确认后按钮禁用，弹窗保持到接口返回（D4）
async function onTakeDownConfirm() {
  if (takingDown.value || !takeDownDoc.value) return
  takingDown.value = true
  try {
    await takeDownDocument(takeDownDoc.value.documentId)
    show(MESSAGES.takenDown)
    load()
  } catch (err) {
    const code = err instanceof ApiError ? err.code : null
    if (code === ERROR_CODES.DOC_TAKEN_DOWN || code === ERROR_CODES.DOC_NOT_FOUND) {
      show(MESSAGES[code], 'error')
      load()
    } else if (code === ERROR_CODES.AUTH_FORBIDDEN) {
      show(MESSAGES.AUTH_FORBIDDEN, 'error')
    } else if (code !== ERROR_CODES.AUTH_UNAUTHENTICATED) {
      show(MESSAGES.network, 'error')
    }
  } finally {
    takingDown.value = false
    takeDownDoc.value = null
  }
}
</script>

<template>
  <section class="doc-page" data-testid="cso-docs">
    <DocToast :notice="notice" />

    <div class="card head">
      <div>
        <h2 class="page-title" data-testid="page-title">交房文件管理</h2>
        <p class="page-subtitle" data-testid="page-subtitle">上传后立即对所有屋主可见；下架后屋主看不到，且不能恢复。</p>
      </div>
      <UiButton v-if="phase !== 'noperm'" variant="primary" data-testid="btn-upload" @click="uploadOpen = true">上传文件</UiButton>
    </div>

    <div class="card">
      <div v-if="phase === 'loading'" class="state" aria-busy="true" data-testid="cso-list-loading">加载中…</div>

      <div v-else-if="phase === 'error'" class="state error" role="alert" data-testid="cso-list-error">
        <span data-testid="list-error-text">{{ MESSAGES.loadFailed }}</span>
        <UiButton data-testid="btn-cso-retry" @click="load">重试</UiButton>
      </div>

      <div v-else-if="phase === 'noperm'" class="state error" role="alert" data-testid="cso-list-noperm">
        {{ MESSAGES.AUTH_FORBIDDEN }}
      </div>

      <div v-else-if="phase === 'empty'" class="state" data-testid="cso-list-empty">
        <span>{{ MESSAGES.empty }}</span>
        <UiButton variant="primary" data-testid="btn-upload-empty" @click="uploadOpen = true">上传文件</UiButton>
      </div>

      <template v-else>
        <table class="table" data-testid="cso-table">
          <thead>
            <tr>
              <th class="col-title">标题</th>
              <th>说明</th>
              <th class="col-size">大小</th>
              <th class="col-status">状态</th>
              <th class="col-uploader">上传人</th>
              <th class="col-time">上传时间</th>
              <th class="col-ops">操作</th>
            </tr>
          </thead>
          <tbody data-testid="cso-rows">
            <tr
              v-for="item in items"
              :key="item.documentId"
              data-testid="doc-row"
              :data-document-id="item.documentId"
              :data-status="item.status"
            >
              <td class="cell-title" :title="item.title" data-testid="cell-title">
                <button type="button" class="title-link" :title="item.title" data-testid="btn-open-title" @click="open(item)">
                  {{ item.title }}
                </button>
              </td>
              <td class="cell-desc" :title="item.description" data-testid="cell-desc">{{ flattenDescription(item.description) }}</td>
              <td class="nowrap" data-testid="cell-size">{{ formatFileSize(item.fileSize) }}</td>
              <td data-testid="cell-status">
                <span class="tag" :class="statusOf(item.status).tone">{{ statusOf(item.status).label }}</span>
              </td>
              <td class="cell-desc" :title="item.uploadedBy" data-testid="cell-uploader">{{ item.uploadedBy }}</td>
              <td class="nowrap" data-testid="cell-time">{{ formatDateTime(item.uploadedAt) }}</td>
              <td class="nowrap" data-testid="cell-ops">
                <template v-if="item.status === 'PUBLISHED'">
                  <button type="button" class="op-link" data-testid="btn-edit" @click="editDoc = item">修改</button>
                  <button type="button" class="op-link danger" data-testid="btn-takedown" @click="takeDownDoc = item">下架</button>
                </template>
                <span v-else class="muted">—</span>
              </td>
            </tr>
          </tbody>
        </table>

        <div class="pager">
          <span data-testid="cso-total">共 {{ total }} 条</span>
          <UiButton data-testid="cso-prev" :disabled="pageNo <= 1" @click="gotoPage(pageNo - 1)">上一页</UiButton>
          <span data-testid="cso-page">第 {{ pageNo }} / {{ totalPages }} 页</span>
          <UiButton data-testid="cso-next" :disabled="pageNo >= totalPages" @click="gotoPage(pageNo + 1)">下一页</UiButton>
        </div>
      </template>
    </div>

    <UploadDialog :open="uploadOpen" @close="onUploadClose" @uploaded="onUploaded" />
    <EditDialog :open="!!editDoc" :doc="editDoc" @close="editDoc = null" @done="onEditDone" />
    <ConfirmDialog
      :open="!!takeDownDoc"
      title="确认下架该文件？"
      text="下架后屋主将看不到该文件，且不能恢复。"
      cancel-text="取消"
      confirm-text="确认下架"
      danger
      :busy="takingDown"
      testid="m-takedown"
      @cancel="takeDownDoc = null"
      @confirm="onTakeDownConfirm"
    />
  </section>
</template>

<style scoped>
.col-title {
  width: 26%;
}

.col-size {
  width: 84px;
}

.col-status {
  width: 84px;
}

.col-uploader {
  width: 100px;
}

.col-time {
  width: 136px;
}

.col-ops {
  width: 100px;
}

.muted {
  color: var(--brand-text-muted);
}
</style>
