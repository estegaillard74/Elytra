import { describe, expect, it } from 'vitest';
import { topBand } from '../../src/ui/layout';

// Bande sous l'heure : aucun bouton du jeu ne doit s'y trouver (sinon illisible, sous le flou de l'iPhone).
describe('topBand', () => {
  const iphone = { standalone: true, screenH: 874 };
  it("appli iPhone : la zone de l'heure (bande unie, boutons juste dessous)", () => {
    expect(topBand({ ...iphone, envNow: 62, envTop: 62, gapTop: 0 })).toBe(62);
  });
  it("zone de l'heure lue à 0 au lancement mais connue plus tard (bug du 25/12)", () => {
    expect(topBand({ ...iphone, envNow: 62, envTop: 0, gapTop: 0 })).toBe(62);
  });
  it("zone de l'heure à 0 partout : on prend l'écart écran / page du lancement", () => {
    expect(topBand({ ...iphone, envNow: 0, envTop: 0, gapTop: 62 })).toBe(62);
  });
  it('sans aucune mesure : jamais moins que la zone de l\'heure d\'un iPhone récent', () => {
    expect(topBand({ ...iphone, envNow: 0, envTop: 0, gapTop: 0 })).toBeGreaterThanOrEqual(47);
  });
  it('navigateur (pas en appli) : seulement la zone de l\'heure', () => {
    expect(topBand({ standalone: false, screenH: 874, envNow: 0, envTop: 0, gapTop: 120 })).toBe(0);
  });
  it('?zoneHeure= pour les essais', () => {
    expect(topBand({ ...iphone, forced: 40, envNow: 62 })).toBe(40);
  });
});
