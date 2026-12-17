import { Ajv2020, type ValidateFunction } from 'ajv/dist/2020.js';
import { parse } from 'smol-toml';

import advisorySchema from '../schema/advisory.schema.json' with { type: 'json' };
import authorSchema from '../schema/author.schema.json' with { type: 'json' };
import builtInSchema from '../schema/built-in.schema.json' with { type: 'json' };
import listingSchema from '../schema/listing.schema.json' with { type: 'json' };

// The other schemas take the listings' definitions, and `verbose` gives an error the schema that refused it.
const ajv = new Ajv2020({ allErrors: true, verbose: true }).addSchema(listingSchema, 'listing.schema.json');

const listing = ajv.getSchema<Listing>('listing.schema.json')!;
const author = ajv.compile<Author>(authorSchema);
const advisories = ajv.compile<Advisories>(advisorySchema);
const builtIns = ajv.compile<BuiltIns>(builtInSchema);

export type ListingType = 'plugin' | 'theme' | 'icon-set' | 'kit';

export interface Package {
    level?: 'partial';
    notes?: string;
}

export interface Crate extends Package {
    crate: string;
}

export interface Module extends Package {
    module: string;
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
    editions: { rust?: Crate | Starter; go?: Module | Starter };
    disclosures: { network: boolean; external_services: string[]; telemetry: boolean };
    cover: { alt: string };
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
    editions?: ('rust' | 'go')[];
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
    editions: ('rust' | 'go')[];
}

export interface BuiltIns {
    feature: BuiltIn[];
}

export type Read<T> = { value: T; problems: [] } | { value?: undefined; problems: string[] };

export function readListing(file: Uint8Array): Read<Listing> {
    return read(file, listing);
}

export function readAuthor(file: Uint8Array): Read<Author> {
    return read(file, author);
}

export function readAdvisories(file: Uint8Array): Read<Advisories> {
    return read(file, advisories);
}

export function readBuiltIns(file: Uint8Array): Read<BuiltIns> {
    const found = read(file, builtIns);
    if (!found.value) {
        return found;
    }
    const ids = found.value.feature.map((feature) => feature.id);
    const repeated = ids.filter((id, index) => ids.indexOf(id) !== index);
    return repeated.length === 0 ? found : { problems: repeated.map((id) => `feature \`${id}\` is there twice`) };
}

function read<T>(file: Uint8Array, validate: ValidateFunction<T>): Read<T> {
    let value: unknown;
    try {
        // Both doctors refuse a file that isn't UTF-8.
        value = parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(file));
    } catch (error) {
        return { problems: [`it isn't TOML: ${error instanceof Error ? error.message : String(error)}`] };
    }
    if (validate(value)) {
        return { value, problems: [] };
    }
    // An `if` only says which branch failed, and that branch's own errors say why.
    const errors = (validate.errors ?? []).filter((error) => error.keyword !== 'if');
    return { problems: [...new Set(errors.map(describe))] };
}

function describe(error: NonNullable<ValidateFunction['errors']>[number]): string {
    const at = error.instancePath.slice(1).replaceAll('/', '.') || 'the file';
    const { additionalProperty, allowedValues, allowedValue } = error.params as Record<string, unknown>;
    const { description } = (error.parentSchema ?? {}) as { description?: string };
    if (error.keyword === 'not' && description) {
        return `${at}: ${description.charAt(0).toLowerCase()}${description.slice(1).replace(/\.$/, '')}`;
    }
    if (typeof additionalProperty === 'string') {
        return `${at} has an unknown key, \`${additionalProperty}\``;
    }
    if (Array.isArray(allowedValues)) {
        return `${at} must be one of ${allowedValues.join(', ')}`;
    }
    if (allowedValue !== undefined) {
        return `${at} must be ${JSON.stringify(allowedValue)}`;
    }
    return `${at} ${error.message}`;
}
