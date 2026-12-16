import { disableTypes, imageSize, types } from 'image-size';

// A pull request's file reaches these two parsers alone.
disableTypes(types.filter((type) => type !== 'png' && type !== 'webp'));

export function imageProblems(path: string, file: Buffer): string[] {
    let size: ReturnType<typeof imageSize>;
    try {
        size = imageSize(file);
    } catch {
        return ["it isn't a PNG or a WebP image"];
    }
    const { type, width, height } = size;
    if (!path.endsWith(`.${type}`)) {
        return [`it is a ${type} image`];
    }
    if (width * 9 !== height * 16 || width < 1600) {
        return [`it is ${width}×${height}, not 16:9 of at least 1600×900`];
    }
    return [];
}
