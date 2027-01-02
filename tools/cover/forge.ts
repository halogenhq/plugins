/// <reference lib="dom" />
// Writes the covers of Halogen's own listings from their pages in The Forge, with the lit corner:
// `node tools/cover/forge.ts [id]`. It reads the public demo, or the Forge at `FORGE`, such as `http://localhost:8001`,
// whose login starts filled in as the demo's does (`DEMO_LOGIN_EMAIL` and `DEMO_LOGIN_PASSWORD`). A crop is 640 × 400
// of the panel at 3x, or a smaller part of the same shape, from the page's heading, or from a field's label for a plugin
// that draws a field. Nothing is saved on the Forge: a scene changes the page in the browser alone.
import { mkdirSync } from 'node:fs';

import { chromium, type Page } from 'playwright';

import { writeCover, type Variant } from './cover.ts';

const DEMO = process.env.FORGE ?? 'https://demo.halogenhq.dev';

interface Scene {
    path: string;
    // The page's heading, the label of the field that the plugin draws, or a line above the part that it changes.
    heading?: string;
    label?: string;
    text?: string;
    // The crop's width, where 640 would leave what the plugin draws too small.
    width?: number;
    run?: () => void;
}

const scenes: Record<string, Scene> = {
    // Documents has no scene: its cover is a page of a PDF.
    backup: { path: '/admin/forge/backups', heading: 'Backups' },
    barcodes: { path: '/admin/forge/meetups/5', text: 'Watch the stream', width: 460 },
    'email-texts': { path: '/admin/forge/confirm-subscription/en/edit', label: 'Subject' },
    health: { path: '/admin/forge/health', heading: 'Health' },
    'media-library': { path: '/admin/forge/media-library', heading: 'Photos' },
    operations: { path: '/admin/forge/operations/batches', heading: 'Batches' },
    permissions: { path: '/admin/forge/roles', heading: 'Roles' },
    redirects: { path: '/admin/forge/website/redirects', text: 'Kept from renames' },
    settings: { path: '/admin/forge/website/settings', heading: 'Settings' },
    signature: { path: '/admin/forge/meetups/1', text: 'Room accepted by' },
    tags: {
        path: '/admin/forge/posts/58/edit',
        label: 'Tags',
        // The post has one tag, so the scene adds three, one in Vietnamese, as the plugin's input draws them.
        run: () => {
            const chip = [...document.querySelectorAll('main span, main div')]
                .filter((element) => element.textContent?.trim() === 'DevOps' && element.querySelector('button, svg'))
                .at(-1)!;
            for (const name of ['Go', 'Rust', 'Vận hành']) {
                const copy = chip.cloneNode(true) as Element;
                const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
                while (walker.nextNode()) {
                    if (walker.currentNode.textContent?.trim() === 'DevOps') {
                        walker.currentNode.textContent = name;
                    }
                }
                chip.after(copy);
            }
            // The form's action bar sticks to the window's foot, which a crop of the page doesn't have.
            const save = [...document.querySelectorAll('main button')].find(
                (button) => button.textContent?.trim() === 'Save changes',
            );
            let bar = save?.parentElement;
            while (bar && !['sticky', 'fixed'].includes(getComputedStyle(bar).position)) {
                bar = bar.parentElement;
            }
            bar?.style.setProperty('display', 'none');
        },
    },
    // The switcher of the issue's form, whose dot marks the language that the preheader has a line in, down to the field.
    translatable: { path: '/admin/forge/issues/6/edit', text: 'Content language' },
    webhooks: { path: '/admin/forge/operations/webhook-deliveries', heading: 'Deliveries' },
};

async function crop(page: Page, scene: Scene): Promise<Buffer> {
    await page.goto(`${DEMO}${scene.path}`, { waitUntil: 'networkidle' });
    if (scene.run) {
        await page.evaluate(scene.run);
    }
    const main = await page.locator('main').first().boundingBox();
    const anchor = scene.label
        ? await page
              .locator('label', { hasText: new RegExp(`^${scene.label}$`) })
              .first()
              .boundingBox()
        : scene.text
          ? await page.getByText(scene.text, { exact: true }).first().boundingBox()
          : await page.getByRole('heading', { level: 1, name: scene.heading }).boundingBox();
    if (!main || !anchor) {
        throw new Error(`${scene.path} has no ${scene.label ?? scene.text ?? scene.heading}`);
    }
    const y = Math.max(0, anchor.y - (scene.label ? 22 : 18));
    const width = scene.width ?? 640;
    return page.screenshot({ clip: { x: main.x, y, width, height: width / 1.6 } });
}

const only = process.argv[2];
const browser = await chromium.launch();
try {
    const crops = new Map<string, Record<Variant, Buffer>>();
    for (const variant of ['light', 'dark'] as const) {
        const context = await browser.newContext({
            // Taller than any page, since a crop ends at the window's foot.
            viewport: { width: 640, height: 3000 },
            deviceScaleFactor: 3,
            colorScheme: variant,
            reducedMotion: 'reduce',
        });
        const page = await context.newPage();
        await page.goto(`${DEMO}/admin/login`, { waitUntil: 'networkidle' });
        await page.getByRole('button', { name: 'Log in' }).click();
        await page.waitForURL((url) => !url.pathname.endsWith('/login'));
        for (const [id, scene] of Object.entries(scenes)) {
            if (!only || only === id) {
                const found = crops.get(id) ?? ({} as Record<Variant, Buffer>);
                crops.set(id, { ...found, [variant]: await crop(page, scene) });
            }
        }
        await context.close();
    }
    for (const [id, variants] of crops) {
        const folder = `listings/${id}`;
        mkdirSync(folder, { recursive: true });
        await writeCover(browser, variants, folder, true);
        console.log(`Wrote ${folder}/cover-light.webp and cover-dark.webp.`);
    }
} finally {
    await browser.close();
}
