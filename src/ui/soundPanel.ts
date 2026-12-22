import { noteBox } from './feedback';
import { playCue, setSoundSettings, soundSettings, type SoundSettings } from './sound';
import { CSS } from './theme';

const ROWS: { key: keyof SoundSettings; label: string }[] = [
  { key: 'effets', label: 'Effets' },
  { key: 'ambiance', label: 'Ambiance du jardin' },
];

/** Fenêtre « Son » : deux curseurs et un bouton pour tout couper. `onChange` rafraîchit l'icône du haut-parleur. */
export function openSoundPanel(onChange: () => void): void {
  const box = noteBox('Régler le son');
  if (!box) return;
  const h2 = document.createElement('h2');
  h2.textContent = 'Son';
  const inputs: HTMLInputElement[] = [];
  const rows = ROWS.map(({ key, label }) => {
    const row = document.createElement('label');
    row.style.cssText = 'display:block;margin:12px 0;font-size:16px;font-weight:600';
    const value = document.createElement('span');
    value.style.cssText = 'float:right;font-weight:400';
    const input = document.createElement('input');
    input.type = 'range';
    input.min = '0';
    input.max = '100';
    input.step = '5';
    input.name = key;
    input.value = String(soundSettings()[key]);
    input.style.cssText = `display:block;width:100%;height:44px;margin:0;accent-color:${CSS.dark}`;
    const show = () => (value.textContent = input.value === '0' ? 'coupé' : `${input.value} %`);
    show();
    input.addEventListener('input', () => {
      show();
      setSoundSettings({ ...soundSettings(), [key]: Number(input.value) });
      sync();
      onChange();
    });
    // un petit son pour juger le volume, une fois le curseur relâché
    if (key === 'effets') input.addEventListener('change', () => playCue('piece'));
    inputs.push(input);
    row.append(label, value, input);
    return row;
  });

  const actions = document.createElement('div');
  actions.className = 'note-actions';
  const mute = document.createElement('button');
  mute.type = 'button';
  mute.className = 'note-annuler';
  const silent = () => inputs.every((i) => i.value === '0');
  const sync = () => (mute.textContent = silent() ? 'Remettre le son' : 'Tout couper');
  sync();
  mute.addEventListener('click', () => {
    const values = silent() ? ['70', '30'] : ['0', '0'];
    inputs.forEach((i, k) => {
      i.value = values[k];
      i.dispatchEvent(new Event('input'));
    });
  });
  const ok = document.createElement('button');
  ok.type = 'button';
  ok.className = 'note-envoyer';
  ok.textContent = 'OK';
  ok.addEventListener('click', box.close);
  actions.append(mute, ok);
  box.boite.append(h2, ...rows, actions);
}
