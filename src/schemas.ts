import { Ajv2020, type ValidateFunction } from 'ajv/dist/2020.js';

import advisorySchema from '../schema/advisory.schema.json' with { type: 'json' };
import authorSchema from '../schema/author.schema.json' with { type: 'json' };
import builtInSchema from '../schema/built-in.schema.json' with { type: 'json' };
import checksSchema from '../schema/checks.schema.json' with { type: 'json' };
import directorySchema from '../schema/directory.schema.json' with { type: 'json' };
import listingSchema from '../schema/listing.schema.json' with { type: 'json' };

// The schemas refer to each other's definitions, and `verbose` gives an error the schema that refused it.
const ajv = new Ajv2020({ allErrors: true, verbose: true })
    .addSchema(listingSchema, 'listing.schema.json')
    .addSchema(directorySchema, 'directory.schema.json');

export const schemas = {
    listing: ajv.getSchema('listing.schema.json')!,
    author: ajv.compile(authorSchema),
    advisories: ajv.compile(advisorySchema),
    builtIns: ajv.compile(builtInSchema),
    directory: ajv.getSchema('directory.schema.json')!,
    checks: ajv.compile(checksSchema),
};

export { directorySchema };

// What a value lacks to match a schema, in a sentence each.
export function problemsOf(validate: ValidateFunction, value: unknown): string[] {
    if (validate(value)) {
        return [];
    }
    // An `if` only says which branch failed, and that branch's own errors say why.
    const errors = (validate.errors ?? []).filter((error) => error.keyword !== 'if');
    return [...new Set(errors.map(describe))];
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
