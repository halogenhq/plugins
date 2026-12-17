import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

// A Worker of static assets serves the site at halogenhq.dev/plugins and finds a page by its full path, so the pages
// are built under `plugins/` and Pagefind indexes `dist`.
export default defineConfig({
    site: 'https://halogenhq.dev',
    base: '/plugins',
    trailingSlash: 'always',
    outDir: './dist/plugins',
    vite: { plugins: [tailwindcss()] },
});
