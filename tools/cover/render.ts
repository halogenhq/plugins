// Writes a listing's cover from a crop of its screen in each mode, as CONTRIBUTING.md says:
// `node tools/cover/render.ts <crop-light.png> <crop-dark.png> <listing's folder>`.
import { readFileSync } from 'node:fs';

import { chromium } from 'playwright';

import { writeCover } from './cover.ts';

const [light, dark, folder] = process.argv.slice(2);
if (!light || !dark || !folder) {
    throw new Error('usage: node tools/cover/render.ts <crop-light.png> <crop-dark.png> <listing folder>');
}
const browser = await chromium.launch();
try {
    await writeCover(browser, { light: readFileSync(light), dark: readFileSync(dark) }, folder, false);
    console.log(`Wrote ${folder}/cover-light.webp and cover-dark.webp.`);
} finally {
    await browser.close();
}
