import { compactAllPastes } from '../services/pastes.js';
import type { SqlAdapter } from './adapter.js';
import { migratePasskeysJson, migrateSessionsJson, migrateUsersJson } from './migrateAuthStores.js';
import { getMeta, setMeta } from './migrateMeta.js';
import { backfillLegacyPastesRows, migrateJsonPasteFiles } from './migratePastes.js';

export async function runLegacyMigrations(adapter: SqlAdapter, dataDir: string): Promise<void> {
  await backfillLegacyPastesRows(adapter);

  if (!(await getMeta(adapter, 'legacy_json_stores_migrated'))) {
    await migrateUsersJson(adapter, dataDir);
    await migrateSessionsJson(adapter, dataDir);
    await migratePasskeysJson(adapter, dataDir);
    await migrateJsonPasteFiles(adapter, dataDir);
    await setMeta(adapter, 'legacy_json_stores_migrated', '1');
  }

  if (!(await getMeta(adapter, 'pastes_v22_compact'))) {
    await compactAllPastes(adapter);
    await setMeta(adapter, 'pastes_v22_compact', '1');
  }
}
