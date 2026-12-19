/**
 * Bouton « Note » de la barre du haut : Esteban écrit une remarque sur le jeu, et le jeu ouvre
 * un ticket GitHub déjà rempli (écran, jour, version) sur le dépôt. Il n'a plus qu'à valider ;
 * Claude lit ces tickets, y répond et les ferme une fois traités.
 * Pas de serveur : on passe par l'adresse « issues/new » de GitHub, qui accepte titre, texte et étiquette.
 * Le dépôt est public : les remarques sont visibles de tous.
 */
export const ISSUES_NEW_URL = 'https://github.com/estegaillard74/elytra/issues/new';
export const FEEDBACK_LABEL = 'remarque';
const DRAFT_KEY = 'elytra.remarque.brouillon';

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
  Race: 'Course',
  Fight: 'Combat',
};

export interface FeedbackContext {
  screen: string;
  day: number;
  build: string;
  device?: string;
}

/** Adresse du ticket GitHub pré-rempli. Titre = début du texte ; le reste dans le corps. */
export function buildIssueUrl(kind: FeedbackKind, text: string, ctx: FeedbackContext): string {
  const clean = text.trim();
  const kindLabel = FEEDBACK_KINDS.find((k) => k.key === kind)?.label ?? 'Remarque';
  const firstLine = clean.split('\n')[0] ?? '';
  const short = firstLine.length > 60 ? `${firstLine.slice(0, 57).trimEnd()}…` : firstLine;
  const title = `[${kindLabel}] ${short || 'Sans titre'}`;
  const screen = SCREEN_NAMES[ctx.screen] ?? ctx.screen;
  const body = [
    clean,
    '',
    '---',
    `Écran : ${screen} · Jour ${Math.floor(ctx.day) + 1} · Version ${ctx.build}`,
    ctx.device ? `Appareil : ${ctx.device}` : null,
    '_Envoyé depuis le bouton « Note » du jeu._',
  ]
    .filter((l) => l !== null)
    .join('\n');
  const params = new URLSearchParams({ title, body, labels: FEEDBACK_LABEL });
  return `${ISSUES_NEW_URL}?${params.toString()}`;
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
.note-boite { width: 100%; max-width: 380px; background: #FAFBF3; border-radius: 18px; padding: 16px;
  box-shadow: 0 8px 30px rgba(0,0,0,.3); font-family: "Bricolage Grotesque", -apple-system, sans-serif; color: #1F2E1A; }
.note-boite h2 { margin: 0 0 4px; font-size: 20px; }
.note-boite p { margin: 0 0 12px; font-size: 13px; color: #5E6B52; }
.note-types { display: flex; gap: 8px; margin-bottom: 10px; }
.note-types button { flex: 1; min-height: 44px; border-radius: 22px; border: 1px solid #C8D3B0; background: #EEF2E1;
  font: inherit; font-size: 15px; color: #1F2E1A; }
.note-types button[aria-pressed="true"] { background: #2C4A23; color: #F7F9EF; border-color: #2C4A23; font-weight: 700; }
.note-boite textarea { width: 100%; box-sizing: border-box; min-height: 140px; border-radius: 12px; border: 1px solid #C8D3B0;
  padding: 10px; font: inherit; font-size: 16px; background: #fff; color: #1F2E1A; resize: vertical; }
.note-actions { display: flex; gap: 8px; margin-top: 12px; }
.note-actions button { flex: 1; min-height: 46px; border-radius: 23px; border: none; font: inherit; font-size: 16px; font-weight: 700; }
.note-annuler { background: #EEF2E1; color: #4E6B47; }
.note-envoyer { background: #8FA98A; color: #1F2E1A; }
.note-envoyer:disabled { opacity: .5; }
`;

/** Ouvre la fenêtre de remarque (au-dessus du jeu, en HTML pour avoir le vrai clavier de l'iPhone). */
export function openFeedback(ctx: FeedbackContext): void {
  if (typeof document === 'undefined' || document.querySelector('.note-fond')) return;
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
  boite.setAttribute('aria-label', 'Écrire une remarque');
  const h2 = document.createElement('h2');
  h2.textContent = 'Une remarque sur le jeu ?';
  const p = document.createElement('p');
  p.textContent = "Écris ce que tu veux : bug, idée, avis. GitHub s'ouvre ensuite, touche « Create » pour l'envoyer. Les tickets sont publics.";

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

  const close = () => fond.remove();
  cancel.addEventListener('click', close);
  fond.addEventListener('click', (e) => {
    if (e.target === fond) close();
  });
  send.addEventListener('click', () => {
    if (area.value.trim() === '') return;
    const url = buildIssueUrl(kind, area.value, ctx);
    window.open(url, '_blank', 'noopener');
    safeSet(DRAFT_KEY, '');
    close();
  });
  // les touchers dans la fenêtre ne doivent pas arriver au jeu dessous
  for (const ev of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup']) {
    fond.addEventListener(ev, (e) => e.stopPropagation());
  }

  actions.append(cancel, send);
  boite.append(h2, p, types, area, actions);
  fond.appendChild(boite);
  document.body.appendChild(fond);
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
