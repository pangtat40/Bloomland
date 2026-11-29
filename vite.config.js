import { defineConfig } from 'vite';

const allowedHosts = (process.env.PREVIEW_HOST || '')
  .split(',')
  .map((h) => h.trim())
  .filter(Boolean);

export default defineConfig({
  server: { host: '0.0.0.0', port: 3000, strictPort: true, allowedHosts },
  preview: { host: '0.0.0.0', port: 3000, strictPort: true, allowedHosts },
});
