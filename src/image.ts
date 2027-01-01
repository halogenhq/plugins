import { disableTypes, imageSize, types } from 'image-size';

// A pull request's file reaches this parser alone.
disableTypes(types.filter((type) => type !== 'webp'));

export type Media = 'cover' | 'desktop' | 'phone' | 'avatar';

// Without a height, `width` is the least and any height goes.
export const MEDIA = {
    cover: { name: 'a cover', width: 1600, height: 1000, bytes: 200_000 },
    desktop: { name: 'a desktop screenshot', width: 1440, height: undefined, bytes: 600_000 },
    phone: { name: 'a phone screenshot', width: 1170, height: undefined, bytes: 400_000 },
    avatar: { name: 'an avatar', width: 512, height: 512, bytes: 100_000 },
} satisfies Record<Media, { name: string; width: number; height: number | undefined; bytes: number }>;

// The format comes from the file's bytes and the size from its header, whatever its name says.
export function imageProblems(media: Media, size: number, file: () => Buffer): string[] {
    const { name, width, height, bytes } = MEDIA[media];
    if (size > bytes) {
        return [`it has ${size} bytes, over the ${bytes} of ${name}: save it at a lower quality`];
    }
    const found = sizeOf(file());
    if (!found) {
        return ["it isn't a WebP image: convert it to WebP"];
    }
    if (height === undefined) {
        return found.width < width ? [`it is ${found.width} pixels wide, and ${name} has at least ${width}`] : [];
    }
    if (found.width !== width || found.height !== height) {
        return [`it is ${found.width}×${found.height}, and ${name} is ${width}×${height}`];
    }
    return [];
}

export function sizeOf(file: Buffer): { width: number; height: number } | undefined {
    try {
        const { width, height } = imageSize(file);
        return { width, height };
    } catch {
        return undefined;
    }
}
