import assert from 'node:assert/strict';
import { test } from 'node:test';

import { imageProblems, MEDIA, type Media } from '../src/image.ts';
import { mediaFile, png, webp } from './support.ts';

function problemsOf(media: Media, file: Buffer, size = file.length): string[] {
    return imageProblems(media, size, () => file);
}

test('each kind of image passes at its exact size', () => {
    for (const media of Object.keys(MEDIA) as Media[]) {
        assert.deepEqual(problemsOf(media, mediaFile(media)), [], media);
    }
});

test('another size is refused, the right one for another kind too', () => {
    assert.deepEqual(problemsOf('cover', webp(1600, 900)), ['it is 1600×900, and a cover is 1600×1000']);
    assert.deepEqual(problemsOf('cover', webp(3200, 2000)), ['it is 3200×2000, and a cover is 1600×1000']);
    assert.match(problemsOf('phone', mediaFile('desktop')).join(), /a phone screenshot is 1170×2532/);
    assert.match(problemsOf('avatar', webp(256, 256)).join(), /an avatar is 512×512/);
});

test('the format is read from the bytes, whatever the name says', () => {
    assert.deepEqual(problemsOf('cover', png(1600, 1000)), ["it isn't a WebP image"]);
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000"/>');
    assert.deepEqual(problemsOf('cover', svg), ["it isn't a WebP image"]);
    assert.deepEqual(problemsOf('cover', Buffer.alloc(0)), ["it isn't a WebP image"]);
});

test('a file over its kind of limit is refused before it is read', () => {
    const unread = () => assert.fail('it was read');
    assert.deepEqual(imageProblems('cover', 200_001, unread), ['it has 200001 bytes, over the 200000 of a cover']);
    assert.match(imageProblems('avatar', 100_001, unread).join(), /over the 100000 of an avatar/);
    assert.deepEqual(problemsOf('desktop', mediaFile('desktop'), 600_000), []);
});
