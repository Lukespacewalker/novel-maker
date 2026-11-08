import { defineConfig } from 'vite';
import { sveltekit } from '@sveltejs/kit/vite';
import adapter from '@sveltejs/adapter-bun';
export default defineConfig({
  plugins: [
    sveltekit({
      adapter: adapter({ serverOptions: { hostname: '127.0.0.1', port: 4173 } }),
      paths: { origin: 'http://127.0.0.1:4173' },
      csp: {
        directives: {
          'default-src': ['self'],
          'script-src': ['self'],
          'style-src': ['self', 'unsafe-inline'],
          'connect-src': ['self'],
          'img-src': ['self', 'data:'],
          'object-src': ['none'],
          'base-uri': ['none'],
          'frame-ancestors': ['none'],
          'form-action': ['self'],
        },
      },
    }),
  ],
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
});
