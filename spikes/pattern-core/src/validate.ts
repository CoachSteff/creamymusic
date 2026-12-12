// Checks an untrusted JSON value (for example an agent's edit) against the tree schema before it is used.

import { parseRational } from './rational.ts';
import { NODE_TYPES, type PatternNode } from './tree.ts';

const isInt = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x);

function positiveRational(x: unknown, path: string, errors: string[]): void {
  if (typeof x !== 'string') return void errors.push(`${path}: factor must be a rational string`);
  try {
    if (parseRational(x).n <= 0n) errors.push(`${path}: factor must be > 0`);
  } catch {
    errors.push(`${path}: "${x}" is not a rational`);
  }
}

export function validate(input: unknown): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();

  const visit = (x: unknown, path: string): void => {
    if (typeof x !== 'object' || x === null || Array.isArray(x)) return void errors.push(`${path}: not a node`);
    const node = x as Record<string, unknown>;
    if (typeof node.id !== 'string' || node.id === '') errors.push(`${path}: missing id`);
    else if (seen.has(node.id)) errors.push(`${path}: duplicate id ${node.id}`);
    else seen.add(node.id);
    if (!NODE_TYPES.includes(node.type as never)) return void errors.push(`${path}: unknown type ${String(node.type)}`);

    const kids = (min: number) => {
      if (!Array.isArray(node.children) || node.children.length < min) {
        return void errors.push(`${path}: needs at least ${min} children`);
      }
      node.children.forEach((c, i) => visit(c, `${path}.children[${i}]`));
    };

    switch (node.type) {
      case 'atom':
        if (typeof node.value !== 'string' && typeof node.value !== 'number') errors.push(`${path}: bad value`);
        break;
      case 'silence':
        break;
      case 'seq':
        kids(1);
        if (node.weights !== undefined) {
          if (!Array.isArray(node.weights) || node.weights.length !== (node.children as unknown[])?.length) {
            errors.push(`${path}: weights must match children`);
          } else node.weights.forEach((w, i) => positiveRational(w, `${path}.weights[${i}]`, errors));
        }
        break;
      case 'stack':
      case 'alternate':
        kids(1);
        break;
      case 'euclid':
        if (!isInt(node.steps) || node.steps < 1) errors.push(`${path}: steps must be an integer >= 1`);
        if (!isInt(node.pulses) || node.pulses < 0 || node.pulses > (node.steps as number)) {
          errors.push(`${path}: pulses must be an integer in 0..steps`);
        }
        if (!isInt(node.rotation)) errors.push(`${path}: rotation must be an integer`);
        visit(node.child, `${path}.child`);
        break;
      case 'fast':
      case 'slow':
        positiveRational(node.factor, `${path}.factor`, errors);
        visit(node.child, `${path}.child`);
        break;
      case 'rev':
        visit(node.child, `${path}.child`);
        break;
      case 'every': {
        if (!isInt(node.n) || node.n < 1) errors.push(`${path}: n must be an integer >= 1`);
        const t = node.transform as Record<string, unknown> | undefined;
        if (!t || !['fast', 'slow', 'rev'].includes(t.op as string)) errors.push(`${path}: bad transform`);
        else if (t.op !== 'rev') positiveRational(t.factor, `${path}.transform.factor`, errors);
        visit(node.child, `${path}.child`);
        break;
      }
    }
  };

  visit(input, '$');
  return errors;
}

export function assertValid(input: unknown): asserts input is PatternNode {
  const errors = validate(input);
  if (errors.length) throw new TypeError(`Invalid pattern tree:\n${errors.join('\n')}`);
}
