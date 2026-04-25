// Lightweight JSON-file-backed datastore.
// Trade-off: keeps the prototype zero-native-deps and easy to read; swap for
// SQLite / PostgreSQL by replacing the body of `loadStore` and the per-table helpers.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'idia.json');

const EMPTY_STORE = {
  cases: [],
  documents: [],
  events: [],
  users: []
};

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

export function loadStore() {
  ensureDataDir();
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(EMPTY_STORE, null, 2));
  }
  const raw = fs.readFileSync(DB_FILE, 'utf8');
  try {
    const parsed = JSON.parse(raw);
    return { ...EMPTY_STORE, ...parsed };
  } catch {
    return { ...EMPTY_STORE };
  }
}

export function saveStore(store) {
  ensureDataDir();
  fs.writeFileSync(DB_FILE, JSON.stringify(store, null, 2));
}

// Mutating helper that loads, mutates, and persists in one call.
export function withStore(mutator) {
  const store = loadStore();
  const result = mutator(store);
  saveStore(store);
  return result;
}

export function resetStore(seedData = EMPTY_STORE) {
  ensureDataDir();
  fs.writeFileSync(DB_FILE, JSON.stringify(seedData, null, 2));
}

export const paths = { DATA_DIR, DB_FILE };
