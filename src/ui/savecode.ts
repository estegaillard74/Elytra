/**
 * « Ma partie » : copier sa partie sous forme de code (ou de fichier) et la recharger ailleurs.
 * Sert surtout à passer d'une icône d'écran d'accueil iPhone à une autre (chaque icône a son propre
 * stockage, séparé de Safari) ou d'un appareil à un autre, sans rien perdre.
 */
import { CSS } from './theme';
import { deserialize, SAVE_KEY, serialize } from '../core/state';
import type { GameState } from '../core/types';

/** Début du code compressé (gzip + base64) et du code simple (base64), si le téléphone ne sait pas compresser. */
const PREFIX_GZ = 'ELYTRA1.';
const PREFIX_RAW = 'ELYTRA0.';
/** Copie de la partie remplacée par un chargement, au cas où. */
export const BEFORE_IMPORT_KEY = 'elytra.save.avant-chargement';

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
async function pipe(bytes: Uint8Array, stream: GenericTransformStream): Promise<Uint8Array> {
  const res = new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream as unknown as TransformStream<Uint8Array, Uint8Array>));
  return new Uint8Array(await res.arrayBuffer());
}

/** Transforme la partie en un code texte à copier. Compressé quand le navigateur le permet. */
export async function encodeSave(s: GameState): Promise<string> {
  const bytes = new TextEncoder().encode(serialize(s));
  if (typeof CompressionStream !== 'undefined') {
    try {
      return PREFIX_GZ + toBase64(await pipe(bytes, new CompressionStream('gzip')));
    } catch {
      // on retombe sur le code simple
    }
  }
  return PREFIX_RAW + toBase64(bytes);
}

/** Lit un code (ou le texte brut de la sauvegarde). Renvoie null si ce n'est pas une partie d'Élytra. */
export async function decodeSave(code: string): Promise<GameState | null> {
  const t = code.trim();
  try {
    if (t.startsWith('{')) return deserialize(t);
    const clean = t.replace(/\s+/g, '');
    let json: string;
    if (clean.startsWith(PREFIX_GZ)) {
      if (typeof DecompressionStream === 'undefined') return null;
      json = new TextDecoder().decode(await pipe(fromBase64(clean.slice(PREFIX_GZ.length)), new DecompressionStream('gzip')));
    } else if (clean.startsWith(PREFIX_RAW)) {
      json = new TextDecoder().decode(fromBase64(clean.slice(PREFIX_RAW.length)));
    } else return null;
    return deserialize(json);
  } catch {
    return null;
  }
}

/** Petit résumé lisible d'une partie, pour vérifier avant de la charger. */
export function describeSave(s: GameState): string {
  const alive = s.insects.filter((i) => i.alive).length;
  return `Jour ${Math.floor(s.day) + 1} · ${Math.floor(s.money)} pièces · ${alive} insecte${alive > 1 ? 's' : ''}`;
}

/** Remplace la partie enregistrée (l'ancienne est gardée de côté sous BEFORE_IMPORT_KEY). */
export function storeImported(s: GameState, storage: Pick<Storage, 'getItem' | 'setItem'>): void {
  const old = storage.getItem(SAVE_KEY);
  if (old !== null) {
    try {
      storage.setItem(BEFORE_IMPORT_KEY, old);
    } catch {
      // pas la place de garder l'ancienne : on charge quand même
    }
  }
  storage.setItem(SAVE_KEY, serialize(s));
}

const STYLE = `
.partie-code { width: 100%; box-sizing: border-box; min-height: 110px; border-radius: 12px; border: ${CSS.border};
  padding: 10px; font: 12px ui-monospace, Menlo, monospace; background: #fff; color: ${CSS.text}; word-break: break-all; }
.partie-ligne { display: flex; gap: 8px; margin-top: 10px; }
.partie-ligne button, .partie-ligne label { flex: 1; min-height: 46px; border-radius: 23px; border: none; font: inherit;
  font-size: 15px; font-weight: 700; display: flex; align-items: center; justify-content: center; text-align: center; }
.partie-principal { background: ${CSS.accent}; color: ${CSS.onAccent}; }
.partie-second { background: ${CSS.panelLight}; color: ${CSS.text}; }
.partie-principal:disabled, .partie-second:disabled { opacity: .5; }
.partie-onglets { display: flex; gap: 8px; margin-bottom: 10px; }
.partie-onglets button { flex: 1; min-height: 44px; border-radius: 22px; border: ${CSS.border}; background: ${CSS.panelLight};
  font: inherit; font-size: 15px; color: ${CSS.text}; }
.partie-onglets button[aria-pressed="true"] { background: ${CSS.dark}; color: ${CSS.onDark}; border-color: ${CSS.dark}; font-weight: 700; }
.partie-info { margin: 10px 0 0 !important; font-size: 14px !important; color: ${CSS.dark} !important; font-weight: 600; }
.partie-erreur { color: #A2442A !important; }
`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

/** Copie un texte : presse-papiers si possible, sinon sélection + commande « copier ». */
function copyText(text: string, area: HTMLTextAreaElement): boolean {
  try {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text).catch(() => legacyCopy(area));
      return true;
    }
  } catch {
    // on essaie l'ancienne méthode
  }
  return legacyCopy(area);
}
function legacyCopy(area: HTMLTextAreaElement): boolean {
  area.focus();
  area.select();
  area.setSelectionRange(0, area.value.length);
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  }
}

/** Enregistre le code dans un fichier : feuille de partage de l'iPhone (« Enregistrer dans Fichiers »), sinon téléchargement. */
async function saveFile(code: string, s: GameState): Promise<void> {
  const name = `elytra-partie-jour-${Math.floor(s.day) + 1}.txt`;
  const file = new File([code], name, { type: 'text/plain' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: 'Ma partie Élytra' });
      return;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/**
 * Remplit la fenêtre (déjà ouverte) avec les deux onglets « Copier ma partie » et « Charger une partie ».
 * `onImport` reçoit la partie chargée, une fois enregistrée.
 */
export function showSavePanel(
  boite: HTMLElement,
  current: () => GameState,
  onImport: (s: GameState) => void,
  close: () => void,
): void {
  if (!document.getElementById('partie-style')) {
    const st = el('style');
    st.id = 'partie-style';
    st.textContent = STYLE;
    document.head.appendChild(st);
  }
  const h2 = el('h2', '', 'Ma partie');
  const intro = el('p', '', '');
  const onglets = el('div', 'partie-onglets');
  const bExport = el('button', '', 'Copier ma partie');
  const bImport = el('button', '', 'Charger une partie');
  bExport.type = bImport.type = 'button';
  onglets.append(bExport, bImport);
  const corps = el('div');
  const fermer = el('button', 'partie-second', 'Fermer');
  fermer.type = 'button';
  fermer.addEventListener('click', close);
  const bas = el('div', 'partie-ligne');
  bas.append(fermer);
  boite.replaceChildren(h2, intro, onglets, corps, bas);

  const tab = (which: 'export' | 'import') => {
    bExport.setAttribute('aria-pressed', String(which === 'export'));
    bImport.setAttribute('aria-pressed', String(which === 'import'));
    if (which === 'export') renderExport();
    else renderImport();
  };
  bExport.addEventListener('click', () => tab('export'));
  bImport.addEventListener('click', () => tab('import'));

  function renderExport(): void {
    const s = current();
    intro.textContent = `${describeSave(s)}. Copie ce code et colle-le dans Notes (ou enregistre le fichier) pour le garder.`;
    const area = el('textarea', 'partie-code');
    area.readOnly = true;
    area.value = 'Préparation du code…';
    const ligne = el('div', 'partie-ligne');
    const copier = el('button', 'partie-principal', 'Copier le code');
    const fichier = el('button', 'partie-second', 'Fichier');
    copier.type = fichier.type = 'button';
    copier.disabled = fichier.disabled = true;
    ligne.append(copier, fichier);
    const info = el('p', 'partie-info');
    corps.replaceChildren(area, ligne, info);
    let code = '';
    // le code est prêt avant le toucher : l'iPhone n'autorise la copie que pendant le toucher lui-même
    void encodeSave(s).then((c) => {
      code = c;
      area.value = c;
      copier.disabled = fichier.disabled = false;
    });
    area.addEventListener('focus', () => area.select());
    copier.addEventListener('click', () => {
      if (!code) return;
      const ok = copyText(code, area);
      info.classList.toggle('partie-erreur', !ok);
      info.textContent = ok
        ? 'Code copié ! Colle-le dans Notes pour le garder en sécurité.'
        : 'Copie impossible : touche le code, « Tout sélectionner », puis « Copier ».';
    });
    fichier.addEventListener('click', () => {
      if (code) void saveFile(code, s);
    });
  }

  function renderImport(): void {
    intro.textContent = 'Colle ici le code de ta partie (ou choisis le fichier). Elle remplacera la partie de cet écran.';
    const area = el('textarea', 'partie-code');
    area.placeholder = 'ELYTRA1.…';
    const ligne = el('div', 'partie-ligne');
    const charger = el('button', 'partie-principal', 'Charger');
    charger.type = 'button';
    const fichierLbl = el('label', 'partie-second', 'Fichier');
    const input = el('input');
    input.type = 'file';
    input.accept = '.txt,text/plain';
    input.style.display = 'none';
    fichierLbl.appendChild(input);
    ligne.append(charger, fichierLbl);
    const info = el('p', 'partie-info');
    corps.replaceChildren(area, ligne, info);
    let pending: GameState | null = null;

    let confirmed = false;
    const check = async () => {
      pending = null;
      confirmed = false;
      charger.textContent = 'Charger';
      info.classList.remove('partie-erreur');
      info.textContent = '';
      if (!area.value.trim()) return;
      const s = await decodeSave(area.value);
      if (!s) {
        info.classList.add('partie-erreur');
        info.textContent = 'Ce code ne marche pas. Vérifie que tu l\'as copié en entier.';
        return;
      }
      pending = s;
      info.textContent = `Partie trouvée : ${describeSave(s)}.`;
    };
    area.addEventListener('input', () => void check());
    input.addEventListener('change', async () => {
      const f = input.files?.[0];
      if (!f) return;
      area.value = await f.text();
      await check();
    });
    charger.addEventListener('click', async () => {
      if (!pending) await check();
      if (!pending) return;
      if (!confirmed) {
        confirmed = true;
        charger.textContent = 'Oui, remplacer';
        info.textContent = `Partie trouvée : ${describeSave(pending)}. La partie de cet écran sera remplacée. Touche encore pour confirmer.`;
        return;
      }
      try {
        storeImported(pending, localStorage);
      } catch {
        info.classList.add('partie-erreur');
        info.textContent = 'Impossible d\'enregistrer la partie sur ce téléphone.';
        return;
      }
      onImport(pending);
    });
  }

  tab('export');
}
