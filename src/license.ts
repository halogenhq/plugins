import parse from 'spdx-expression-parse';
import licenses from 'spdx-license-list';

export function isOpenSource(expression: string): boolean {
    try {
        return isApproved(parse(expression));
    } catch {
        return false;
    }
}

function isApproved(info: parse.Info): boolean {
    if ('conjunction' in info) {
        const [left, right] = [isApproved(info.left), isApproved(info.right)];
        return info.conjunction === 'or' ? left || right : left && right;
    }
    return licenses[info.license]?.osiApproved === true;
}
