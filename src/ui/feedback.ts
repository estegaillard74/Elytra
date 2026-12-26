/**
 * Bouton « Note » de la barre du haut : n'importe quel joueur écrit une remarque sur le jeu,
 * touche « Envoyer » et reste dans le jeu. Le texte part en arrière-plan vers le formulaire Google
 * d'Esteban (« Élytra – remarques des joueurs »), sans compte. Claude lit les réponses du formulaire.
 * Sans réseau, la remarque attend dans le téléphone et repart à la prochaine occasion.
 */
import { CSS } from './theme';
import type { GameState } from '../core/types';
import { showSavePanel } from './savecode';

/** Adresse d'envoi du formulaire Google (partie « /d/e/… » du lien de réponse). */
export const FORM_RESPONSE_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLSeu5uwfk85ahSsXfXPMx24BHAeQzQr03X1uWUO5AluCj4N4EQ/formResponse';
/** Champ de la question « Remarque » du formulaire. */
export const FORM_ENTRY = 'entry.1946280040';
const DRAFT_KEY = 'elytra.remarque.brouillon';
const NAME_KEY = 'elytra.remarque.prenom';
const QUEUE_KEY = 'elytra.remarque.attente';

export const FEEDBACK_KINDS = [
  { key: 'remarque', label: 'Remarque' },
  { key: 'bug', label: 'Bug' },
  { key: 'idee', label: 'Idée' },
] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number]['key'];

/** Noms des écrans tels qu'Esteban les voit. */
const SCREEN_NAMES: Record<string, string> = {
  Habitat: 'Habitat',
  Market: 'Marché',
  Garden: 'Jardin',
  Anthill: 'Fourmilière',
  Arena: 'Arène',
  Codex: 'Carnet',
  RacePrep: 'Avant une course',
  Race: 'Course',
  Prep: 'Avant un combat',
  Fight: 'Combat',
};

export interface FeedbackContext {
  screen: string;
  day: number;
  build: string;
  device?: string;
  /** Pour « Ma partie » (copier / charger sa partie) : la partie en cours et quoi faire après un chargement. */
  save?: { current: () => GameState; onImport: (s: GameState) => void };
}

/** Texte complet envoyé au formulaire : type, prénom, remarque, puis où on était dans le jeu. */
export function buildFeedbackText(kind: FeedbackKind, text: string, ctx: FeedbackContext, name = ''): string {
  const kindLabel = FEEDBACK_KINDS.find((k) => k.key === kind)?.label ?? 'Remarque';
  const who = name.trim() ? ` de ${name.trim()}` : '';
  const screen = SCREEN_NAMES[ctx.screen] ?? ctx.screen;
  return [
    `[${kindLabel}${who}] ${text.trim()}`,
    '---',
    `Écran : ${screen} · Jour ${Math.floor(ctx.day) + 1} · Version ${ctx.build}${ctx.device ? ` · ${ctx.device}` : ''}`,
  ].join('\n');
}

/** Envoie un texte au formulaire. Google ne laisse pas lire la réponse : seule une coupure réseau compte comme échec. */
export async function postToForm(text: string, doFetch: typeof fetch = fetch): Promise<boolean> {
  try {
    await doFetch(FORM_RESPONSE_URL, {
      method: 'POST',
      mode: 'no-cors',
      body: new URLSearchParams({ [FORM_ENTRY]: text }),
    });
    return true;
  } catch {
    return false;
  }
}

/** Envoie la remarque et celles restées en attente ; garde dans le téléphone ce qui n'a pas pu partir. */
export async function sendFeedback(text: string | null, doFetch: typeof fetch = fetch): Promise<boolean> {
  const queue: string[] = readQueue();
  if (text) queue.push(text);
  const left: string[] = [];
  for (const t of queue) {
    if (left.length > 0 || !(await postToForm(t, doFetch))) left.push(t);
  }
  writeQueue(left);
  return text ? !left.includes(text) : left.length === 0;
}

function readQueue(): string[] {
  try {
    const v = JSON.parse(safeGet(QUEUE_KEY) || '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
function writeQueue(q: string[]): void {
  safeSet(QUEUE_KEY, q.length ? JSON.stringify(q.slice(-20)) : '');
}

/** Résumé court de l'appareil (iPhone, iPad, Android, ordinateur). */
export function deviceName(ua: string): string {
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad|Macintosh.*Mobile/.test(ua)) return 'iPad';
  if (/Android/.test(ua)) return 'Android';
  return 'ordinateur';
}

const STYLE = `
.note-fond { position: fixed; inset: 0; background: rgba(20,32,16,.55); display: flex; align-items: flex-start;
  justify-content: center; z-index: 1000; padding: calc(env(safe-area-inset-top) + 24px) 14px 14px; box-sizing: border-box; }
.note-boite { width: 100%; max-width: 380px; background: ${CSS.panel}; border-radius: 18px; padding: 16px;
  box-shadow: 0 8px 30px rgba(0,0,0,.3); font-family: ${CSS.font}; color: ${CSS.text}; }
.note-boite h2 { margin: 0 0 4px; font-size: 20px; }
.note-boite p { margin: 0 0 12px; font-size: 13px; color: ${CSS.muted}; }
.note-types { display: flex; gap: 8px; margin-bottom: 10px; }
.note-types button { flex: 1; min-height: 44px; border-radius: 22px; border: ${CSS.border}; background: ${CSS.panelLight};
  font: inherit; font-size: 15px; color: ${CSS.text}; }
.note-types button[aria-pressed="true"] { background: ${CSS.dark}; color: ${CSS.onDark}; border-color: ${CSS.dark}; font-weight: 700; }
.note-boite textarea { width: 100%; box-sizing: border-box; min-height: 140px; border-radius: 12px; border: ${CSS.border};
  padding: 10px; font: inherit; font-size: 16px; background: #fff; color: ${CSS.text}; resize: vertical; }
.note-actions { display: flex; gap: 8px; margin-top: 12px; }
.note-actions button { flex: 1; min-height: 46px; border-radius: 23px; border: none; font: inherit; font-size: 16px; font-weight: 700; }
.note-prenom { width: 100%; box-sizing: border-box; min-height: 44px; border-radius: 12px; border: ${CSS.border};
  padding: 0 10px; margin-bottom: 8px; font: inherit; font-size: 16px; background: #fff; color: ${CSS.text}; }
.note-annuler { background: ${CSS.panelLight}; color: ${CSS.text}; }
.note-envoyer { background: ${CSS.accent}; color: ${CSS.onAccent}; }
.note-envoyer:disabled { opacity: .5; }
.note-partie { width: 100%; margin-top: 14px; min-height: 44px; border-radius: 22px; border: 2px dashed ${CSS.line};
  background: transparent; font: inherit; font-size: 15px; color: ${CSS.dark}; font-weight: 600; }
`;

/** Fenêtre en HTML au-dessus du jeu (null si une autre est déjà ouverte). Toucher à côté la ferme. */
export function noteBox(title: string): { boite: HTMLDivElement; close: () => void } | null {
  if (typeof document === 'undefined' || document.querySelector('.note-fond')) return null;
  if (!document.getElementById('note-style')) {
    const st = document.createElement('style');
    st.id = 'note-style';
    st.textContent = STYLE;
    document.head.appendChild(st);
  }
  const fond = document.createElement('div');
  fond.className = 'note-fond';
  const boite = document.createElement('div');
  boite.className = 'note-boite';
  boite.setAttribute('role', 'dialog');
  boite.setAttribute('aria-label', title);
  const close = () => fond.remove();
  fond.addEventListener('click', (e) => {
    if (e.target === fond) close();
  });
  // les touchers dans la fenêtre ne doivent pas arriver au jeu dessous
  for (const ev of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup']) {
    fond.addEventListener(ev, (e) => e.stopPropagation());
  }
  fond.appendChild(boite);
  document.body.appendChild(fond);
  return { boite, close };
}

/** Ouvre la fenêtre de remarque (au-dessus du jeu, en HTML pour avoir le vrai clavier de l'iPhone). */
export function openFeedback(ctx: FeedbackContext): void {
  const box = noteBox('Écrire une remarque');
  if (!box) return;
  const { boite, close } = box;
  const h2 = document.createElement('h2');
  h2.textContent = 'Une remarque sur le jeu ?';
  const p = document.createElement('p');
  p.textContent = "Bug, idée, avis : écris ce que tu veux, ça part directement à Esteban.";

  let kind: FeedbackKind = 'remarque';
  const types = document.createElement('div');
  types.className = 'note-types';
  const typeButtons = FEEDBACK_KINDS.map((k) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = k.label;
    b.setAttribute('aria-pressed', String(k.key === kind));
    b.addEventListener('click', () => {
      kind = k.key;
      typeButtons.forEach((tb, i) => tb.setAttribute('aria-pressed', String(FEEDBACK_KINDS[i].key === kind)));
    });
    types.appendChild(b);
    return b;
  });

  const nameInput = document.createElement('input');
  nameInput.className = 'note-prenom';
  nameInput.placeholder = 'Ton prénom (pas obligatoire)';
  nameInput.maxLength = 30;
  nameInput.value = safeGet(NAME_KEY);
  nameInput.addEventListener('input', () => safeSet(NAME_KEY, nameInput.value));

  const area = document.createElement('textarea');
  area.placeholder = 'Ta remarque…';
  area.value = safeGet(DRAFT_KEY);

  const actions = document.createElement('div');
  actions.className = 'note-actions';
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'note-annuler';
  cancel.textContent = 'Fermer';
  const send = document.createElement('button');
  send.type = 'button';
  send.className = 'note-envoyer';
  send.textContent = 'Envoyer';
  const sync = () => {
    send.disabled = area.value.trim() === '';
    safeSet(DRAFT_KEY, area.value);
  };
  area.addEventListener('input', sync);
  sync();

  cancel.addEventListener('click', close);
  send.addEventListener('click', () => {
    if (area.value.trim() === '' || send.disabled) return;
    const text = buildFeedbackText(kind, area.value, ctx, nameInput.value);
    send.disabled = true;
    send.textContent = 'Envoi…';
    void sendFeedback(text).then((ok) => {
      safeSet(DRAFT_KEY, '');
      boite.replaceChildren(h2, p, actions);
      h2.textContent = ok ? 'Merci, c\'est envoyé !' : 'Gardée pour plus tard';
      p.textContent = ok
        ? 'Ta remarque est bien partie.'
        : 'Pas de réseau : ta remarque partira toute seule la prochaine fois.';
      send.remove();
      cancel.textContent = 'OK';
      setTimeout(close, 2500);
    });
  });
  actions.append(cancel, send);
  boite.append(h2, p, types, nameInput, area, actions);
  if (ctx.save) {
    const save = ctx.save;
    const partie = document.createElement('button');
    partie.type = 'button';
    partie.className = 'note-partie';
    partie.textContent = 'Sauvegarder / charger ma partie';
    partie.addEventListener('click', () => showSavePanel(boite, save.current, save.onImport, close));
    boite.appendChild(partie);
  }
  area.focus();
}

function safeGet(key: string): string {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}
function safeSet(key: string, v: string): void {
  try {
    if (v) localStorage.setItem(key, v);
    else localStorage.removeItem(key);
  } catch {
    // stockage indisponible : le brouillon n'est simplement pas gardé
  }
}
