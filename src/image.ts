import { disableTypes, imageSize, types } from 'image-size';

// A pull request's file reaches this parser alone.
disableTypes(types.filter((type) => type !== 'webp'));

export type Media = 'cover' | 'desktop' | 'phone' | 'avatar';

export const MEDIA: Record<Media, { name: string; width: number; height: number; bytes: number }> = {
    cover: { name: 'a cover', width: 1600, height: 1000, bytes: 200_000 },
    desktop: { name: 'a desktop screenshot', width: 2880, height: 1800, bytes: 600_000 },
    phone: { name: 'a phone screenshot', width: 1170, height: 2532, bytes: 400_000 },
    avatar: { name: 'an avatar', width: 512, height: 512, bytes: 100_000 },
};

// The format comes from the file's bytes and the size from its header, whatever its name says.
export function imageProblems(media: Media, size: number, file: () => Buffer): string[] {
    const { name, width, height, bytes } = MEDIA[media];
    if (size > bytes) {
        return [`it has ${size} bytes, over the ${bytes} of ${name}`];
    }
    let found: ReturnType<typeof imageSize>;
    try {
        found = imageSize(file());
    } catch {
        return ["it isn't a WebP image"];
    }
    if (found.width !== width || found.height !== height) {
        return [`it is ${found.width}×${found.height}, and ${name} is ${width}×${height}`];
    }
    return [];
}
