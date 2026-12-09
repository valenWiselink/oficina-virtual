import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [tailwindcss(), react()],
  server: {
    // Dev-only: allow reaching `vite --host` from another device on a
    // Tailscale network (Vite rejects non-localhost Host headers by default).
    allowedHosts: ['.ts.net'],
  },
  build: {
    outDir: '../dist/webview',
    emptyOutDir: true,
  },
  base: './',
});
