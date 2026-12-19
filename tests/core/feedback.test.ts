import { describe, expect, it } from 'vitest';
import { buildIssueUrl, deviceName, FEEDBACK_LABEL, ISSUES_NEW_URL } from '../../src/ui/feedback';

const ctx = { screen: 'Market', day: 4.6, build: 'abc123', device: 'iPhone' };

describe('remarques (ticket GitHub pré-rempli)', () => {
  it('vise la page « nouveau ticket » du dépôt avec l\'étiquette remarque', () => {
    const url = new URL(buildIssueUrl('remarque', 'Le marché est trop cher', ctx));
    expect(`${url.origin}${url.pathname}`).toBe(ISSUES_NEW_URL);
    expect(url.searchParams.get('labels')).toBe(FEEDBACK_LABEL);
  });

  it('met le type et le début du texte dans le titre', () => {
    const url = new URL(buildIssueUrl('bug', 'Le bouton saute\nquand je touche vite', ctx));
    expect(url.searchParams.get('title')).toBe('[Bug] Le bouton saute');
  });

  it('coupe un titre trop long', () => {
    const url = new URL(buildIssueUrl('idee', 'x'.repeat(100), ctx));
    const title = url.searchParams.get('title') ?? '';
    expect(title.startsWith('[Idée] ')).toBe(true);
    expect(title.length).toBeLessThanOrEqual(7 + 60);
    expect(title.endsWith('…')).toBe(true);
  });

  it('ajoute au texte l\'écran (en français), le jour du jeu, la version et l\'appareil', () => {
    const body = new URL(buildIssueUrl('remarque', '  Super jeu\nmerci  ', ctx)).searchParams.get('body') ?? '';
    expect(body.startsWith('Super jeu\nmerci\n')).toBe(true);
    expect(body).toContain('Écran : Marché · Jour 5 · Version abc123');
    expect(body).toContain('Appareil : iPhone');
  });

  it('reconnaît l\'iPhone', () => {
    expect(deviceName('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe('iPhone');
    expect(deviceName('Mozilla/5.0 (X11; Linux x86_64)')).toBe('ordinateur');
  });
});
