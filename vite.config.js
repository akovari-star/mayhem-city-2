import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    assetsInlineLimit: 65536,
    // Rapier compat includes its WASM payload. The offline release is self-contained.
    chunkSizeWarningLimit: 3600,
    modulePreload: false,
  },
})
