import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://subrick.com',
  trailingSlash: 'always',
  build: { format: 'directory', inlineStylesheets: 'auto' },
  vite: { worker: { format: 'es' } },
  devToolbar: { enabled: false },
});
