/// <reference lib="dom" />
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Browser } from 'playwright';

import { imageProblems, MEDIA } from '../../src/image.ts';

export type Variant = 'light' | 'dark';

// Draws the template over a crop of the screen in each mode and writes `cover-light.webp` and `cover-dark.webp`.
export async function writeCover(
    browser: Browser,
    crops: Record<Variant, Buffer>,
    folder: string,
    official: boolean,
): Promise<void> {
    const { width, height } = MEDIA.cover;
    const page = await browser.newPage({ viewport: { width: width / 2, height: height / 2 }, deviceScaleFactor: 2 });
    await page.goto(new URL('./cover.html', import.meta.url).href);
    for (const variant of ['light', 'dark'] as const) {
        const screen = `data:image/png;base64,${crops[variant].toString('base64')}`;
        await page.evaluate(
            async ({ variant, screen, official }) => {
                document.documentElement.classList.toggle('dark', variant === 'dark');
                document.getElementById('lit')!.hidden = !official;
                const image = document.getElementById('screen') as HTMLImageElement;
                image.src = screen;
                await image.decode();
            },
            { variant, screen, official },
        );
        const png = await page.locator('#cover').screenshot();
        // Chromium encodes WebP itself, so the tool needs no other encoder.
        const webp = await page.evaluate(async (png) => {
            const image = new Image();
            image.src = `data:image/png;base64,${png}`;
            await image.decode();
            const canvas = document.createElement('canvas');
            [canvas.width, canvas.height] = [image.width, image.height];
            canvas.getContext('2d')!.drawImage(image, 0, 0);
            return canvas.toDataURL('image/webp', 0.86).split(',')[1]!;
        }, png.toString('base64'));
        const file = Buffer.from(webp, 'base64');
        const problems = imageProblems('cover', file.length, () => file);
        if (problems.length > 0) {
            throw new Error(`the ${variant} cover: ${problems.join(', ')}`);
        }
        writeFileSync(join(folder, `cover-${variant}.webp`), file);
    }
    await page.close();
}
