import { createRouter, createWebHistory } from 'vue-router'
import LoginView from '@/views/auth/LoginView.vue'
import RoleLayout from '@/views/home/RoleLayout.vue'
import RoleHomeView from '@/views/home/RoleHomeView.vue'
import OwnerLayout from '@/views/owner/OwnerLayout.vue'
import OwnerHomeView from '@/views/owner/OwnerHomeView.vue'
import DefectFormView from '@/views/owner/DefectFormView.vue'
import DefectDetailView from '@/views/owner/DefectDetailView.vue'
import OwnerDocumentsView from '@/views/doc/OwnerDocumentsView.vue'
import CsoDocumentsView from '@/views/doc/CsoDocumentsView.vue'
import { hasToken } from '@/api/session'
import { HOME_BY_ROLE } from './homes'

// meta.requiresAuth：已登录页面（REQ-004 第 5 章登录守卫），子路由继承父路由；meta.title：顶栏标题
const routes = [
  { path: '/', redirect: '/login' },
  { path: '/login', name: 'login', component: LoginView },
  // 屋主端：首页 + REQ-002 提交、详情、修改（首页路径取自 HOME_BY_ROLE.OWNER）
  {
    path: '/owner',
    component: OwnerLayout,
    meta: { requiresAuth: true },
    children: [
      { path: 'home', name: HOME_BY_ROLE.OWNER.name, component: OwnerHomeView, meta: { title: HOME_BY_ROLE.OWNER.title } },
      {
        path: 'defects/new',
        name: 'defect-new',
        component: DefectFormView,
        props: { mode: 'create' },
        meta: { title: '提交缺陷' },
      },
      {
        path: 'defects/:defectId',
        name: 'defect-detail',
        component: DefectDetailView,
        props: true,
        meta: { title: '缺陷详情' },
      },
      {
        path: 'defects/:defectId/edit',
        name: 'defect-edit',
        component: DefectFormView,
        props: (route) => ({ mode: 'edit', defectId: route.params.defectId }),
        meta: { title: '修改缺陷' },
      },
      // REQ-005 屋主交房文件页；角色不符由页面显示「无权限执行此操作」（D2）
      { path: 'documents', name: 'owner-documents', component: OwnerDocumentsView, meta: { title: '交房文件' } },
    ],
  },
  // CSO、分包占位首页，外壳带顶栏
  ...Object.entries(HOME_BY_ROLE)
    .filter(([role]) => role !== 'OWNER')
    .map(([role, home]) => ({
      path: home.path,
      component: RoleLayout,
      props: { homeName: home.name },
      meta: { requiresAuth: true },
      children: [
        { path: '', name: home.name, component: RoleHomeView, props: { role, title: home.title }, meta: { title: home.title } },
      ],
    })),
  // REQ-005 CSO 交房文件管理页，外壳同 CSO 首页；角色不符由页面显示「无权限执行此操作」（D2）
  {
    path: '/cso/documents',
    component: RoleLayout,
    props: { homeName: HOME_BY_ROLE.CSO.name },
    meta: { requiresAuth: true },
    children: [{ path: '', name: 'cso-documents', component: CsoDocumentsView, meta: { title: '交房文件管理' } }],
  },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
})

export function requiresAuth(route) {
  return route.matched.some((r) => r.meta.requiresAuth)
}

// 登录守卫（REQ-004 第 5 章，AC-003、AC-005）：本机无令牌时不渲染已登录页面，替换到登录路由。
// 地址栏打开、刷新、「后退」都经过此处。
router.beforeEach((to) => {
  if (requiresAuth(to) && !hasToken()) return { name: 'login', replace: true }
})

export default router
