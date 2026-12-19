import { describe, expect, it } from 'vitest';
import { newGame, SAVE_KEY, serialize } from '../../src/core/state';
import { BEFORE_IMPORT_KEY, decodeSave, describeSave, encodeSave, storeImported } from '../../src/ui/savecode';
import { MemoryStorage } from './memoryStorage';

function bigGame() {
  const s = newGame(42, 1_000_000);
  // grosse partie : beaucoup d'insectes copiés
  const many = Array.from({ length: 300 }, (_, k) => ({ ...s.insects[0], id: `x${k}`, name: `Bestiole ${k}` }));
  return { ...s, money: 1234, day: 41.3, insects: [...s.insects, ...many] };
}

describe('« Ma partie » : code à copier et recharger', () => {
  it('le code redonne exactement la même partie', async () => {
    const s = bigGame();
    const code = await encodeSave(s);
    expect(code.startsWith('ELYTRA1.')).toBe(true);
    const back = await decodeSave(code);
    expect(back && serialize(back)).toBe(serialize(s));
  });

  it('le code compressé est bien plus court que la sauvegarde', async () => {
    const s = bigGame();
    const code = await encodeSave(s);
    expect(code.length).toBeLessThan(serialize(s).length / 4);
  });

  it('accepte un code coupé par des retours à la ligne ou des espaces (copier-coller)', async () => {
    const s = bigGame();
    const code = await encodeSave(s);
    const messy = `  ${code.slice(0, 50)}\n${code.slice(50, 120)} \n${code.slice(120)}\n`;
    expect((await decodeSave(messy))?.money).toBe(1234);
  });

  it('accepte aussi le texte brut de la sauvegarde', async () => {
    expect((await decodeSave(serialize(bigGame())))?.day).toBe(41.3);
  });

  it('refuse un code abîmé ou qui n\'est pas une partie', async () => {
    const code = await encodeSave(bigGame());
    expect(await decodeSave(code.slice(0, code.length / 2))).toBeNull();
    expect(await decodeSave('bonjour')).toBeNull();
    expect(await decodeSave('')).toBeNull();
    expect(await decodeSave('ELYTRA0.' + btoa('{"a":1}'))).toBeNull();
  });

  it('résume la partie pour vérifier avant de charger', () => {
    expect(describeSave(bigGame())).toMatch(/^Jour 42 · 1234 pièces · \d+ insectes$/);
  });

  it('en chargeant, garde l\'ancienne partie de côté', () => {
    const st = new MemoryStorage();
    st.setItem(SAVE_KEY, 'ancienne');
    storeImported(bigGame(), st);
    expect(st.getItem(BEFORE_IMPORT_KEY)).toBe('ancienne');
    expect(JSON.parse(st.getItem(SAVE_KEY) as string).money).toBe(1234);
  });
});
