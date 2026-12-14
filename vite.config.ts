import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // Caminhos relativos: o build funciona em GitHub Pages (subpasta) ou Vercel sem ajuste.
  base: './',
})
