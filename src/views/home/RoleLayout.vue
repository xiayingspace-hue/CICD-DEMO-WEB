<script setup>
// CSO、分包占位首页的外壳：侧栏（首页）+ 顶栏 + 内容区。顶栏见 REQ-004 AC-001、AC-006。
// CSO 另有「交房文件管理」入口（REQ-005 AC-001）；分包不显示（AC-017）。入口按当前登录角色显示。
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

defineProps({
  homeName: { type: String, required: true },
})
</script>

<template>
  <div class="shell">
    <aside class="sidebar">
      <div class="brand">缺陷管理平台</div>
      <nav class="nav" aria-label="导航">
        <RouterLink :to="{ name: homeName }" class="nav-item" data-testid="nav-home">首页</RouterLink>
        <RouterLink v-if="role === 'CSO'" :to="{ name: 'cso-documents' }" class="nav-item" data-testid="nav-docs">交房文件管理</RouterLink>
      </nav>
    </aside>
    <div class="main">
      <AppTopBar :title="$route.meta.title" />
      <main class="content">
        <RouterView />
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
