import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base './' ensures the app works both at root and on GitHub Pages (/repo-name/)
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
