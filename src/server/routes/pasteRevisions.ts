import type { Context } from 'hono';
import { isValidPasteId } from '../../shared/validation.js';
import { getOptionalActiveSession } from '../middleware/auth.js';
import { canView } from '../services/pasteAccess.js';
import { getPasteMetadata, getPasteRevision, listPasteRevisions } from '../services/pastes.js';

export async function handleListRevisions(c: Context): Promise<Response> {
  const id = c.req.param('id');
  if (!isValidPasteId(id)) return c.json({ message: 'Invalid ID' }, 400);
  const [meta, session] = await Promise.all([getPasteMetadata(id), getOptionalActiveSession(c)]);
  if (!meta || !canView(meta, session)) return c.json({ message: 'Paste not found' }, 404);
  if (meta.burnAfterRead) return c.json({ revisions: [] });
  const revisions = await listPasteRevisions(id);
  return c.json({ revisions });
}

export async function handleGetRevision(c: Context): Promise<Response> {
  const id = c.req.param('id');
  const rawVer = c.req.param('version');
  const version = Number(rawVer);
  if (!isValidPasteId(id)) return c.json({ message: 'Invalid ID' }, 400);
  if (!Number.isInteger(version) || version < 1) return c.json({ message: 'Invalid version' }, 400);
  const [meta, session] = await Promise.all([getPasteMetadata(id), getOptionalActiveSession(c)]);
  if (!meta || !canView(meta, session)) return c.json({ message: 'Paste not found' }, 404);
  if (meta.burnAfterRead) return c.json({ message: 'Revision not found' }, 404);
  const revision = await getPasteRevision(id, version);
  if (!revision) return c.json({ message: 'Revision not found' }, 404);
  return c.json({ revision });
}
