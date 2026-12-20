import { describe, expect, it } from 'vitest';
import { THEME_PAR_DEFAUT, THEMES } from '../../src/ui/theme';

describe('thèmes de l’interface', () => {
  it('jungle est le thème par défaut', () => {
    expect(THEME_PAR_DEFAUT).toBe('jungle');
  });
  it('garde l’ancien aspect « sous-bois » intact pour pouvoir y revenir', () => {
    const c = THEMES.sousBois.colors;
    expect([c.accent, c.bg, c.moss, c.panel]).toEqual([0x8fa98a, 0xe4ebd3, 0x2c4a23, 0xfafbf3]);
    expect(THEMES.sousBois.font).toContain('Bricolage Grotesque');
    expect(THEMES.sousBois.topBar.bg).toBe(0x2c4a23);
  });
  it('chaque thème définit les mêmes couleurs', () => {
    expect(Object.keys(THEMES.jungle.colors).sort()).toEqual(Object.keys(THEMES.sousBois.colors).sort());
  });
});
