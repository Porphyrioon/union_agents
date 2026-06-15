import { defineConfig } from 'vite'

export default defineConfig(({ command }) => {
  const isProd = command === 'build'
  return {
    define: {
      __ORC_BASE__: JSON.stringify(isProd ? 'http://111.228.42.18:8000' : '/api/orchestrator'),
      __GW_BASE__:  JSON.stringify(isProd ? 'http://111.228.42.18:8001' : '/api/gateway'),
    },
    server: {
      port: 1420,
      proxy: {
        '/api/orchestrator': {
          target: 'http://111.228.42.18:8000',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/orchestrator/, '')
        },
        '/api/gateway': {
          target: 'http://111.228.42.18:8001',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/gateway/, '')
        }
      }
    }
  }
})
