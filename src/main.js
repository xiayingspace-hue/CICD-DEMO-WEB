import './assets/tokens.css'

import { createApp } from 'vue'
import App from './App.vue'
import router, { requiresAuth } from './router'
import { TOKEN_KEY, setUnauthenticatedHandler } from './api/http'
import { hasToken, logout } from './api/session'

// 登录态失效（账号停用、过期）：按未登录处理，清令牌回登录页（与退出登录同一处理）
setUnauthenticatedHandler(() => logout(router))

// 往返缓存恢复的已登录页面（REQ-004 AC-005）：本机无令牌时先隐藏内容，再替换到登录路由
window.addEventListener('pageshow', (event) => {
  if (!event.persisted || hasToken() || !requiresAuth(router.currentRoute.value)) return
  const root = document.getElementById('app')
  root.style.visibility = 'hidden'
  logout(router).finally(() => {
    root.style.visibility = ''
  })
})

// 其他标签页退出（不作为验收项，API-auth-004-admin 第 1 章）：本页令牌被删除后回到登录路由
window.addEventListener('storage', (event) => {
  if (event.storageArea !== localStorage || (event.key !== TOKEN_KEY && event.key !== null)) return
  if (!hasToken() && requiresAuth(router.currentRoute.value)) logout(router)
})

async function enableMocking() {
  if (import.meta.env.VITE_USE_MOCK !== 'true') return
  const { startMock } = await import('./mocks/browser')
  await startMock()
}

enableMocking().then(() => {
  createApp(App).use(router).mount('#app')
})
