import type { ValidateFunction } from 'ajv/dist/2020.js';
import { parse } from 'smol-toml';

import type { Language } from './names.ts';
import { problemsOf, schemas } from './schemas.ts';

export type ListingType = 'plugin' | 'theme' | 'icon-set' | 'kit';

export interface Package {
    level?: 'partial';
    notes?: string;
}

export interface Crate extends Package {
    crate: string;
    features?: string[];
    source?: string;
}

export interface Module extends Package {
    module: string;
}

// A package of Packagist, by its vendor and its name.
export interface ComposerPackage extends Package {
    package: string;
}

// A kit's application, which isn't a package.
export interface Starter extends Package {
    starter: string;
}

export type Price =
    | { model: 'free' }
    | { model: 'paid'; amount: number; currency: string; period: 'once' | 'year' | 'month'; url: string };

export interface Screenshot {
    name: string;
    viewport: 'desktop' | 'phone';
    alt: string;
    caption?: string;
}

export interface Listing {
    id: string;
    type: ListingType;
    name: string;
    description: string;
    categories?: string[];
    repository: string;
    docs: string;
    authors: string[];
    price: Price;
    languages: { rust?: Crate | Starter; go?: Module | Starter; php?: ComposerPackage | Starter };
    disclosures: { network: boolean; external_services: string[]; telemetry: boolean };
    cover?: { alt: string };
    screenshots: Screenshot[];
    theme?: { contract: number };
    abandoned?: true;
    successor?: string;
}

export interface Author {
    login: string;
    name: string;
    bio: string;
    links?: { label: string; url: string }[];
}

export interface Range {
    introduced?: string;
    fixed?: string;
}

export interface Advisory {
    id: string;
    plugin: string;
    summary: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    url: string;
    languages?: Language[];
    affected: Range[];
}

export interface Advisories {
    advisory?: Advisory[];
}

export interface BuiltIn {
    id: string;
    name: string;
    categories: string[];
    description: string;
    docs: string;
    languages: Language[];
}

export interface BuiltIns {
    feature: BuiltIn[];
}

export type Read<T> = { value: T; problems: [] } | { value?: undefined; problems: string[] };

export function readListing(file: Uint8Array): Read<Listing> {
    return read(file, schemas.listing);
}

export function readAuthor(file: Uint8Array): Read<Author> {
    return read(file, schemas.author);
}

export function readAdvisories(file: Uint8Array): Read<Advisories> {
    return read(file, schemas.advisories);
}

export function readBuiltIns(file: Uint8Array): Read<BuiltIns> {
    const found = read<BuiltIns>(file, schemas.builtIns);
    if (!found.value) {
        return found;
    }
    const ids = found.value.feature.map((feature) => feature.id);
    const repeated = ids.filter((id, index) => ids.indexOf(id) !== index);
    return repeated.length === 0 ? found : { problems: repeated.map((id) => `feature \`${id}\` is there twice`) };
}

function read<T>(file: Uint8Array, validate: ValidateFunction): Read<T> {
    let value: unknown;
    try {
        // Both doctors refuse a file that isn't UTF-8.
        value = parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(file));
    } catch (error) {
        return { problems: [`it isn't TOML: ${error instanceof Error ? error.message : String(error)}`] };
    }
    const problems = problemsOf(validate, value);
    return problems.length === 0 ? { value: value as T, problems: [] } : { problems };
}
