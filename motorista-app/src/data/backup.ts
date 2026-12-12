import { db, TABLES } from './db';

const FORMAT = 'rodalucro-backup';
const VERSION = 1;

export async function exportBackup(): Promise<Blob> {
  const data: Record<string, unknown[]> = {};
  for (const t of TABLES) data[t] = await db.table(t).toArray();
  const payload = { format: FORMAT, version: VERSION, exportedAt: new Date().toISOString(), data };
  return new Blob([JSON.stringify(payload)], { type: 'application/json' });
}

/** Exporta só os eventos de uso, sem valores financeiros, para o teste beta. */
export async function exportUsage(): Promise<Blob> {
  const events = await db.events.toArray();
  const payload = { format: 'rodalucro-uso', version: VERSION, exportedAt: new Date().toISOString(), events };
  return new Blob([JSON.stringify(payload)], { type: 'application/json' });
}

export async function importBackup(file: File): Promise<void> {
  const parsed = JSON.parse(await file.text());
  if (parsed?.format !== FORMAT || typeof parsed.data !== 'object') {
    throw new Error('Arquivo não é um backup do RodaLucro.');
  }
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) {
      await db.table(t).clear();
      const rows = parsed.data[t];
      if (Array.isArray(rows) && rows.length) await db.table(t).bulkAdd(rows);
    }
  });
}

export async function shareOrDownload(blob: Blob, filename: string): Promise<void> {
  const file = new File([blob], filename, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
