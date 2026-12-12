import { readFileSync } from 'node:fs';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';
import schema from '../schema/pattern-tree.v1.json' with { type: 'json' };
import { generateValidators, OUTPUT } from './gen-validators.ts';

describe('precompiled validators', () => {
  it('match the schema: regenerate with npm run gen:validators -w @creamymusic/core', () => {
    expect(generateValidators() === readFileSync(OUTPUT, 'utf8')).toBe(true);
  });

  it('are built from a valid JSON Schema 2020-12', () => {
    const meta = new Ajv2020({ strict: true, allowUnionTypes: true });
    expect(schema.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
    expect(meta.validateSchema(schema)).toBe(true);
    expect(meta.errors).toBeNull();
    expect(() => meta.compile(schema)).not.toThrow();
  });

  it('never compile code at run time', () => {
    const src = readFileSync(OUTPUT, 'utf8');
    expect(src).not.toMatch(/new Function|\beval\(|require\(/);
  });
});
