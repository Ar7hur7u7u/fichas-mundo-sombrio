/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/**
 * Guarda da skill guardiao-de-spoiler: conteúdo de data/privado/ (mestre) nunca pode
 * entrar no build publicado. Se algum módulo dali aparecer no bundle, o build falha.
 */
function bloquearPrivado(): Plugin {
  return {
    name: 'bloquear-privado',
    apply: 'build',
    generateBundle(_, bundle) {
      for (const saida of Object.values(bundle)) {
        if (saida.type !== 'chunk') continue
        const vazou = Object.keys(saida.modules).filter((id) => id.replaceAll('\\', '/').includes('/data/privado/'))
        if (vazou.length) {
          this.error(`Conteúdo de mestre (data/privado/) entrou no build: ${vazou.join(', ')}`)
        }
      }
    },
  }
}

export default defineConfig({
  plugins: [react(), bloquearPrivado()],
  // Caminhos relativos: o build funciona em GitHub Pages (subpasta) ou Vercel sem ajuste.
  base: './',
  test: { include: ['src/**/*.test.ts', 'scripts/**/*.test.ts', 'supabase/**/*.test.ts'] },
})
