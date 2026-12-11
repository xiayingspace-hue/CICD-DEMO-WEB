<script setup>
// 屋主端外壳：侧栏（首页、提交缺陷、交房文件）+ 顶栏 + 内容区。REQ-002 AC-001；顶栏见 REQ-004 AC-001、AC-006。
// 「交房文件」入口只对 OWNER 显示（REQ-005 AC-010、AC-017）：其他角色直接打开屋主页面地址时不显示该入口。
import { onMounted, ref } from 'vue'
import { RouterLink, RouterView } from 'vue-router'
import AppTopBar from '@/components/AppTopBar.vue'
import { fetchMyRole } from '@/api/doc'

const role = ref(null)
onMounted(async () => {
  try {
    role.value = await fetchMyRole()
  } catch {
    // 取不到角色：不显示交房文件入口；401 由顶栏回登录页
  }
})
</script>

<template>
  <div class="shell">
    <aside class="sidebar">
      <div class="brand">缺陷管理平台</div>
      <nav class="nav" aria-label="屋主导航">
        <RouterLink :to="{ name: 'home-owner' }" class="nav-item" data-testid="nav-home">首页</RouterLink>
        <RouterLink :to="{ name: 'defect-new' }" class="nav-item" data-testid="nav-new">提交缺陷</RouterLink>
        <RouterLink v-if="role === 'OWNER'" :to="{ name: 'owner-documents' }" class="nav-item" data-testid="nav-docs">交房文件</RouterLink>
      </nav>
    </aside>
    <div class="main">
      <AppTopBar :title="$route.meta.title" />
      <main class="content">
        <RouterView :key="$route.fullPath" />
      </main>
    </div>
  </div>
</template>

<style scoped>
.shell {
  display: flex;
  min-height: 100vh;
  min-width: 1280px;
}

.sidebar {
  flex: none;
  width: 220px;
  padding: 24px 12px;
  background: var(--brand-sidebar);
  color: var(--brand-sidebar-text);
}

.brand {
  margin: 0 12px 24px;
  color: var(--brand-sidebar-text-active);
  font-size: 16px;
  font-weight: 600;
}

.nav {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.nav-item {
  padding: 8px 12px;
  border-radius: var(--brand-radius);
  color: var(--brand-sidebar-text);
  text-decoration: none;
  transition: background var(--brand-ease);
}

.nav-item:hover {
  background: var(--brand-sidebar-hover-bg);
}

.nav-item.router-link-exact-active {
  background: var(--brand-sidebar-active-bg);
  color: var(--brand-sidebar-text-active);
}

.main {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.content {
  flex: 1;
  min-width: 0;
  padding: 32px 40px;
}
</style>
