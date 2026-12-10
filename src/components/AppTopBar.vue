<script setup>
// 已登录页面顶栏：当前账号显示名、角色与「退出登录」（REQ-004 AC-001、AC-006，第 8 章）。
// 显示名与角色只取自 GET /auth/me，不写入 localStorage，也不取 history.state。
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ERROR_CODES, fetchMe } from '@/api/auth'
import { logout } from '@/api/session'
import UiButton from './UiButton.vue'

defineProps({
  title: { type: String, default: '' },
})

// 角色名见需求第 3 章
const ROLE_LABELS = { OWNER: '屋主', CSO: 'CSO', SUBCONTRACTOR: '分包' }

const router = useRouter()
const me = ref(null)

const roleLabel = computed(() => (me.value ? ROLE_LABELS[me.value.role] : ''))
const avatar = computed(() => (me.value ? Array.from(me.value.displayName)[0] || '' : ''))

onMounted(async () => {
  try {
    const res = await fetchMe()
    // 无法识别的角色或缺字段：按失败处理，隐藏账号信息
    if (res && typeof res.displayName === 'string' && res.displayName && ROLE_LABELS[res.role]) me.value = res
  } catch (err) {
    // 401：按未登录处理，清令牌回登录页；网络失败、超时、5xx、无法识别的 code：隐藏账号信息，不提示
    if (err?.code === ERROR_CODES.AUTH_UNAUTHENTICATED) logout(router)
  }
})

function onLogout() {
  logout(router)
}
</script>

<template>
  <header class="topbar" data-testid="topbar">
    <span class="crumb" data-testid="crumb">{{ title }}</span>
    <div class="user">
      <template v-if="me">
        <span class="avatar" aria-hidden="true">{{ avatar }}</span>
        <div class="who">
          <div class="name" data-testid="top-name">{{ me.displayName }}</div>
          <div class="role" data-testid="top-role">{{ roleLabel }}</div>
        </div>
      </template>
      <UiButton data-testid="btn-logout" @click="onLogout">退出登录</UiButton>
    </div>
  </header>
</template>

<style scoped>
.topbar {
  position: sticky;
  top: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  height: 60px;
  padding: 0 32px;
  border-bottom: 1px solid var(--brand-border);
  background: var(--brand-surface);
  box-shadow: var(--brand-shadow-sm);
}

.crumb {
  min-width: 0;
  overflow: hidden;
  color: var(--brand-text-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user {
  display: flex;
  flex: none;
  align-items: center;
  gap: 12px;
  white-space: nowrap;
}

.avatar {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: var(--brand-accent-tint);
  color: var(--brand-accent);
  font-size: 14px;
  font-weight: 600;
}

.who {
  max-width: 240px;
}

.name,
.role {
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.3;
}

.name {
  color: var(--brand-text-primary);
  font-size: 13.5px;
  font-weight: 600;
}

.role {
  color: var(--brand-text-muted);
  font-size: 12px;
}
</style>
