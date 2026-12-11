<script setup>
// 屋主交房文件页（REQ-005 AC-009~AC-020）。关键字与页码放在路由 query（keyword、page），
// 刷新、后退都能回到原位；列表是快照，不自动刷新。角色不是 OWNER 时不请求列表，显示「无权限执行此操作」（D2）。
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ApiError } from '@/api/http'
import { logout } from '@/api/session'
import {
  ERROR_CODES,
  MESSAGES,
  PAGE_SIZE,
  fetchDocuments,
  fetchMyRole,
  flattenDescription,
  normalizeKeyword,
  openDocumentFile,
} from '@/api/doc'
import { formatDateTime, formatFileSize } from '@/utils/format'
import UiButton from '@/components/UiButton.vue'
import DocToast from './DocToast.vue'
import { useNotice } from './useNotice'
import './doc-page.css'

const ROUTE_NAME = 'owner-documents'
const route = useRoute()
const router = useRouter()
const { notice, show } = useNotice()

// 路由 query：keyword 去首尾空格；page 不合法按 1
const keywordState = computed(() => normalizeKeyword(route.query.keyword ?? ''))
const pageNo = computed(() => {
  const n = Number(route.query.page)
  return Number.isInteger(n) && n >= 1 && n <= 2147483647 ? n : 1
})

const keywordInput = ref(keywordState.value.keyword)
const keywordError = ref(keywordState.value.error)

// loading | error | noperm | empty | emptySearch | ready | idle
const phase = ref('loading')
const items = ref([])
const total = ref(0)
const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))
let seq = 0

function queryOf(keyword, page) {
  const query = {}
  if (keyword) query.keyword = keyword
  if (page > 1) query.page = String(page)
  return query
}

async function load() {
  const mine = ++seq
  phase.value = 'loading'
  try {
    const role = await fetchMyRole()
    if (mine !== seq) return
    if (role !== 'OWNER') {
      phase.value = 'noperm' // AC-017：角色不符不请求列表
      return
    }
    if (keywordState.value.error) {
      phase.value = 'idle' // 地址栏里的关键字超过 50 个字符：只提示，不请求
      return
    }
    const keyword = keywordState.value.keyword
    const res = await fetchDocuments({ keyword, pageNo: pageNo.value })
    if (mine !== seq) return
    const lastPage = Math.ceil(res.total / PAGE_SIZE)
    // AC-020：页码超过最后一页时回到最后一页，关键字保持，不显示空表
    if (res.items.length === 0 && res.total > 0 && pageNo.value > lastPage) {
      router.replace({ name: ROUTE_NAME, query: queryOf(keyword, lastPage) })
      return
    }
    items.value = res.items
    total.value = res.total
    if (res.total === 0) phase.value = keyword ? 'emptySearch' : 'empty' // AC-014
    else phase.value = 'ready'
  } catch (err) {
    if (mine !== seq) return
    const code = err instanceof ApiError ? err.code : null
    if (code === ERROR_CODES.AUTH_UNAUTHENTICATED) {
      logout(router) // /auth/me 的 401 不经统一处理，这里回登录页
      return
    }
    phase.value = code === ERROR_CODES.AUTH_FORBIDDEN ? 'noperm' : 'error' // AC-017、AC-019
  }
}

onMounted(load)
onBeforeUnmount(() => seq++)

// 地址不变（例如再次搜索同一关键字）时直接重新加载，否则改路由（页面随路由重建后加载）
function navigate(keyword, page) {
  const target = router.resolve({ name: ROUTE_NAME, query: queryOf(keyword, page) })
  if (target.fullPath === route.fullPath) load()
  else router.push(target)
}

// AC-012、AC-013：点「搜索」或回车回到第 1 页；超过 50 个字符提示，不发请求
function search(raw) {
  const { keyword, error } = normalizeKeyword(raw)
  if (error) {
    keywordError.value = error
    return
  }
  keywordError.value = ''
  keywordInput.value = keyword
  navigate(keyword, 1)
}

function onClear() {
  keywordInput.value = ''
  search('')
}

async function open(item) {
  const { message, reload } = await openDocumentFile(item.documentId)
  if (message) show(message, 'error')
  if (reload) load() // AC-009：文件刚被下架，重新加载列表
}
</script>

<template>
  <section class="doc-page" data-testid="owner-docs">
    <DocToast :notice="notice" />

    <div class="card">
      <h2 class="page-title" data-testid="page-title">交房文件</h2>
      <p class="page-subtitle" data-testid="page-subtitle">开发商提供的交房相关文件，点击标题或「查看」在新标签页打开。</p>
    </div>

    <div class="card">
      <template v-if="phase !== 'noperm'">
        <form class="search" data-testid="search-form" @submit.prevent="search(keywordInput)">
          <label for="keyword">关键字</label>
          <input id="keyword" v-model="keywordInput" placeholder="搜索标题或说明" autocomplete="off" data-testid="keyword" />
          <UiButton type="submit" variant="primary" data-testid="btn-search">搜索</UiButton>
          <UiButton data-testid="btn-clear-kw" @click="onClear">清空</UiButton>
        </form>
        <div v-if="keywordError" class="field-error" role="alert" data-testid="e-keyword">{{ keywordError }}</div>
      </template>

      <div v-if="phase === 'loading'" class="state" aria-busy="true" data-testid="owner-list-loading">加载中…</div>

      <div v-else-if="phase === 'error'" class="state error" role="alert" data-testid="owner-list-error">
        <span data-testid="list-error-text">{{ MESSAGES.loadFailed }}</span>
        <UiButton data-testid="btn-owner-retry" @click="load">重试</UiButton>
      </div>

      <div v-else-if="phase === 'noperm'" class="state error" role="alert" data-testid="owner-list-noperm">
        {{ MESSAGES.AUTH_FORBIDDEN }}
      </div>

      <div v-else-if="phase === 'empty'" class="state" data-testid="owner-list-empty">{{ MESSAGES.empty }}</div>

      <div v-else-if="phase === 'emptySearch'" class="state" data-testid="owner-list-empty-search">
        <span>{{ MESSAGES.emptySearch }}</span>
        <UiButton data-testid="btn-show-all" @click="onClear">查看全部</UiButton>
      </div>

      <template v-else-if="phase === 'ready'">
        <table class="table" data-testid="owner-table">
          <thead>
            <tr>
              <th class="col-title">标题</th>
              <th>说明</th>
              <th class="col-size">大小</th>
              <th class="col-time">上传时间</th>
              <th class="col-ops">操作</th>
            </tr>
          </thead>
          <tbody data-testid="owner-rows">
            <tr v-for="item in items" :key="item.documentId" data-testid="doc-row" :data-document-id="item.documentId">
              <!-- 标题、说明按纯文本渲染（AC-018） -->
              <td class="cell-title" :title="item.title" data-testid="cell-title">
                <button type="button" class="title-link" :title="item.title" data-testid="btn-open-title" @click="open(item)">
                  {{ item.title }}
                </button>
              </td>
              <td class="cell-desc" :title="item.description" data-testid="cell-desc">{{ flattenDescription(item.description) }}</td>
              <td class="nowrap" data-testid="cell-size">{{ formatFileSize(item.fileSize) }}</td>
              <td class="nowrap" data-testid="cell-time">{{ formatDateTime(item.uploadedAt) }}</td>
              <td>
                <button type="button" class="op-link" data-testid="btn-view" @click="open(item)">查看</button>
              </td>
            </tr>
          </tbody>
        </table>

        <div class="pager">
          <span data-testid="owner-total">共 {{ total }} 条</span>
          <UiButton data-testid="owner-prev" :disabled="pageNo <= 1" @click="navigate(keywordState.keyword, pageNo - 1)">上一页</UiButton>
          <span data-testid="owner-page">第 {{ pageNo }} / {{ totalPages }} 页</span>
          <UiButton data-testid="owner-next" :disabled="pageNo >= totalPages" @click="navigate(keywordState.keyword, pageNo + 1)">
            下一页
          </UiButton>
        </div>
      </template>
    </div>
  </section>
</template>

<style scoped>
.search {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--brand-text-secondary);
}

.search input {
  width: 320px;
  height: 36px;
  padding: 0 10px;
  border: 1px solid var(--brand-border-strong);
  border-radius: var(--brand-radius);
  background: var(--brand-surface);
  color: var(--brand-text-primary);
  font: inherit;
}

.search input:focus-visible {
  outline: none;
  box-shadow: var(--brand-focus-ring);
}

.field-error {
  margin-top: 6px;
  color: var(--brand-danger);
  font-size: 12.5px;
}

.table {
  margin-top: 16px;
}

.col-title {
  width: 34%;
}

.col-size {
  width: 90px;
}

.col-time {
  width: 140px;
}

.col-ops {
  width: 70px;
}
</style>
