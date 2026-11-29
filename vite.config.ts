import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Относительные пути (base: './') гарантируют корректную работу на GitHub Pages
// по адресу https://<username>.github.io/<repo>/ без ошибок 404 и поломанных ассетов.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          firebase: ['firebase/app', 'firebase/firestore'],
          vendor: ['react', 'react-dom', 'react-router-dom', 'lucide-react'],
        },
      },
    },
  },
});
