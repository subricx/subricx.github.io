import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const here = dirname(fileURLToPath(import.meta.url));
export const fixtureBytes = (name: string) => new Uint8Array(readFileSync(join(here, '..', 'fixtures', name)));
export const fixtureText = (name: string) => readFileSync(join(here, '..', 'fixtures', name), 'utf8');
