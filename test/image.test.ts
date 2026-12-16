import assert from 'node:assert/strict';
import { test } from 'node:test';

import { imageProblems } from '../src/image.ts';
import { png, webp } from './support.ts';

test('a 16:9 image of at least 1600×900 passes', () => {
    assert.deepEqual(imageProblems('listings/a.png', png(1600, 900)), []);
    assert.deepEqual(imageProblems('listings/a.webp', webp(3200, 1800)), []);
});

test('another size is refused', () => {
    for (const [width, height] of [
        [1280, 720],
        [1600, 901],
        [900, 1600],
    ] as const) {
        assert.match(imageProblems('listings/a.png', png(width, height)).join(), /not 16:9/);
    }
});

test('the content is what the extension says', () => {
    assert.deepEqual(imageProblems('listings/a.png', webp(1600, 900)), ['it is a webp image']);
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"/>');
    assert.deepEqual(imageProblems('listings/a.png', svg), ["it isn't a PNG or a WebP image"]);
    assert.deepEqual(imageProblems('listings/a.png', Buffer.alloc(0)), ["it isn't a PNG or a WebP image"]);
});
