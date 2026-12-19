// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFeedbackText, deviceName, FORM_ENTRY, FORM_RESPONSE_URL, sendFeedback } from '../../src/ui/feedback';

const ctx = { screen: 'Market', day: 4.6, build: 'abc123', device: 'iPhone' };

describe('remarques des joueurs (formulaire Google)', () => {
  beforeEach(() => localStorage.clear());

  it('met le type, le prénom, la remarque puis l\'écran, le jour et la version', () => {
    const t = buildFeedbackText('bug', '  Le bouton saute  ', ctx, ' Lucile ');
    expect(t).toBe('[Bug de Lucile] Le bouton saute\n---\nÉcran : Marché · Jour 5 · Version abc123 · iPhone');
  });

  it('sans prénom, juste le type', () => {
    expect(buildFeedbackText('idee', 'Des papillons', ctx).startsWith('[Idée] Des papillons')).toBe(true);
  });

  it('envoie au formulaire en arrière-plan, sans quitter le jeu', async () => {
    const f = vi.fn().mockResolvedValue(new Response(null));
    expect(await sendFeedback('salut', f as unknown as typeof fetch)).toBe(true);
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0];
    expect(url).toBe(FORM_RESPONSE_URL);
    expect(init.mode).toBe('no-cors');
    expect((init.body as URLSearchParams).get(FORM_ENTRY)).toBe('salut');
  });

  it('sans réseau, garde la remarque et la renvoie plus tard', async () => {
    const off = vi.fn().mockRejectedValue(new TypeError('offline'));
    expect(await sendFeedback('a', off as unknown as typeof fetch)).toBe(false);
    expect(await sendFeedback('b', off as unknown as typeof fetch)).toBe(false);
    const on = vi.fn().mockResolvedValue(new Response(null));
    expect(await sendFeedback(null, on as unknown as typeof fetch)).toBe(true);
    expect(on.mock.calls.map((c) => (c[1].body as URLSearchParams).get(FORM_ENTRY))).toEqual(['a', 'b']);
    expect(await sendFeedback(null, on as unknown as typeof fetch)).toBe(true);
    expect(on).toHaveBeenCalledTimes(2);
  });

  it('reconnaît l\'iPhone', () => {
    expect(deviceName('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe('iPhone');
    expect(deviceName('Mozilla/5.0 (X11; Linux x86_64)')).toBe('ordinateur');
  });
});
