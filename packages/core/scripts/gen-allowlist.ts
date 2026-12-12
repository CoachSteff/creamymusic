// Writes src/allowlist.json from the schema and PARAMS. Run: npm run gen:allowlist -w @creamymusic/core
import { writeFileSync } from 'node:fs';
import schema from '../schema/pattern-tree.v1.json' with { type: 'json' };
import { buildAllowlist, serialiseAllowlist } from '../src/allowlist-build.ts';
import { PARAMS } from '../src/ops.ts';

const a = buildAllowlist(schema, PARAMS);
const out = new URL('../src/allowlist.json', import.meta.url);
writeFileSync(out, serialiseAllowlist(a));
console.log(`wrote ${out.pathname}: ${a.nodeTypes.length} node types, ${a.operations.length} operations, ${Object.values(a.params).flat().length} params`);
