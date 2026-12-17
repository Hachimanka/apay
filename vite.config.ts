import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

import { cloudflare } from "@cloudflare/vite-plugin";

export default defineConfig(({ mode, command }) => {
  // Dev / prod separation: a production build must target the live HTTP API
  // (never mock mode or localhost) and must not be built with a dev env flag.
  if (command === 'build' && mode === 'production') {
    const env = loadEnv(mode, process.cwd(), 'VITE_')
    const appEnv = (process.env.VITE_APP_ENV ?? env.VITE_APP_ENV ?? '').trim().toLowerCase()
    const apiMode = (process.env.VITE_API_MODE ?? env.VITE_API_MODE ?? '').trim().toLowerCase()
    const apiUrl = (process.env.VITE_API_URL ?? env.VITE_API_URL ?? '').trim()

    if (appEnv && appEnv !== 'production' && appEnv !== 'prod') {
      throw new Error(`Production build has VITE_APP_ENV="${appEnv}". Use "npm run build:dev" for non-production builds.`)
    }
    if (apiMode !== 'http') {
      throw new Error(`Production build requires VITE_API_MODE="http" (got "${apiMode || 'unset'}").`)
    }
    if (!apiUrl || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(apiUrl)) {
      throw new Error(`Production build requires a non-localhost VITE_API_URL (got "${apiUrl || 'unset'}").`)
    }
  }

  return {
    // 5173 is AZONE — run both side by side
    server: { port: 5174 },
    preview: { port: 4174 },
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    plugins: [react(), tailwindcss(), VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      pwaAssets: { config: true, overrideManifestIcons: true },
      manifest: {
        id: '/',
        name: 'APAY',
        short_name: 'APAY',
        description: 'Attendance, payroll computation, deductions, payslips and government reports.',
        start_url: '/app',
        scope: '/',
        display: 'standalone',
        background_color: '#F5F8FE',
        theme_color: '#0F1B3D',
        categories: ['business', 'finance', 'productivity'],
        shortcuts: [
          { name: 'Payroll periods', url: '/app/periods' },
          { name: 'Employees', url: '/app/employees' },
          { name: 'Reports', url: '/app/reports' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        navigateFallback: '/index.html',
        // Payroll data is never served from cache — only the app shell and fonts are
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.gstatic.com' || url.origin === 'https://fonts.googleapis.com',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts' },
          },
        ],
      },
      devOptions: { enabled: false },
    }), cloudflare()],
  }
})