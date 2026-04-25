import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RULES_FILE = path.resolve(__dirname, '..', '..', 'config', 'rules.json');

let cached = null;
let cachedMtime = 0;

export function getRules() {
  const stat = fs.statSync(RULES_FILE);
  if (!cached || stat.mtimeMs !== cachedMtime) {
    cached = JSON.parse(fs.readFileSync(RULES_FILE, 'utf8'));
    cachedMtime = stat.mtimeMs;
  }
  return cached;
}

export const rulesPath = RULES_FILE;
