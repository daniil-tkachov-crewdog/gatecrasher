import type { Db } from '../../shared/db';

async function removeRows(db: Db, userId: string, rows: { id: string; storage_path: string }[]): Promise<string[]> {
  if (!rows.length) return [];
  await db.storage.from('cvs').remove(rows.map((r) => r.storage_path));
  const { error } = await db.from('cvs').delete().eq('user_id', userId).in('id', rows.map((r) => r.id));
  if (error) throw error;
  return rows.map((r) => r.storage_path.split('/').pop() ?? r.storage_path);
}

/** "Keep CVs for": deletes the user's CVs whose expiry has passed. Returns the deleted file names. */
export async function purgeExpiredCvs(db: Db, userId: string, now = new Date()): Promise<string[]> {
  const { data, error } = await db.from('cvs').select('id, storage_path').eq('user_id', userId).lt('expires_at', now.toISOString());
  if (error) throw error;
  return removeRows(db, userId, data as { id: string; storage_path: string }[]);
}

/**
 * "Delete after application": deletes one CV once its application is submitted. The user's own uploaded CV is never
 * deleted. Returns the deleted file names.
 */
export async function removeCvAfterApplication(db: Db, userId: string, cvId: string): Promise<string[]> {
  const { data, error } = await db.from('cvs').select('id, storage_path').eq('user_id', userId).eq('id', cvId).neq('kind', 'base');
  if (error) throw error;
  return removeRows(db, userId, data as { id: string; storage_path: string }[]);
}
