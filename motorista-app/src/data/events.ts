import { db } from './db';

/**
 * Registro local de eventos de uso, para medir aderência no teste beta.
 * Nada sai do aparelho: o participante exporta e envia o arquivo se quiser.
 * Só guarda nomes de eventos e números, nunca textos digitados.
 */
export function track(name: string, props?: Record<string, string | number | boolean>): void {
  void db.events.add({ at: new Date().toISOString(), name, props }).catch(() => undefined);
}
