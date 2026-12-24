import Phaser from 'phaser';
import { skipTutorial, startTutorial, tutorialHint, type TutorialHint } from '../core/tutorial';
import type { GameState, TutorialStep } from '../core/types';
import { COLORS, GAME_HEIGHT, GAME_WIDTH, TOP_BAR_HEIGHT } from './layout';
import { getState, setState } from './store';
import { getTarget, type Target } from './targets';
import { button, insectPicture, label, board } from './widgets';

const DEPTH = 890; // au-dessus des fiches et d'« Aménager », sous « Bon retour ! » et les messages
const STEPS: TutorialStep[] = ['acheter', 'nourrir', 'pondre', 'course', 'eclosion'];
const BUBBLE_W = 330;
/** La carte de fin attend un peu : le temps de voir l'éclosion et de lire les messages qui la suivent. */
const END_DELAY_MS = 5500;
/** Bulle posée en haut : sous l'étiquette de l'enclos, sur l'en-tête d'une fiche. */
const TOP_BUBBLE_Y = TOP_BAR_HEIGHT + 62;

/** Première partie guidée : une bulle et un anneau montrent quoi toucher, dans chaque écran. Rien n'est bloqué. */
export function attachTutorial(scene: Phaser.Scene): void {
  if (!getState(scene)?.tutorial) return;
  let endSince = 0;
  let shown = '';
  let layer: Phaser.GameObjects.Container | null = null;
  let ring: Phaser.GameObjects.Graphics | null = null;
  let target: Target | null = null;

  const clear = () => {
    layer?.destroy();
    layer = ring = target = null;
  };
  const update = (time: number) => {
    const s = getState(scene);
    if (s.tutorial?.step === 'fin' && !endSince) endSince = time;
    const ready = s.tutorial?.step === 'bienvenue' || (endSince > 0 && time - endSince > END_DELAY_MS);
    const card = s.tutorial && ready && scene.scene.key === 'Habitat';
    const hint = card ? null : tutorialHint(s, (name) => getTarget(scene, name) !== null);
    const key = card ? s.tutorial!.step : hint ? `${s.tutorial!.step}:${hint.target}` : '';
    const object = hint ? getTarget(scene, hint.target) : null;
    if (key !== shown || object !== target) {
      clear();
      shown = key;
      target = object;
      if (card) layer = drawCard(scene, s);
      else if (hint && object) {
        layer = drawBubble(scene, s, hint, object);
        ring = scene.add.graphics();
        layer.addAt(ring, 0);
      }
    }
    if (ring && target) drawRing(ring, target, time);
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, update);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.events.off(Phaser.Scenes.Events.UPDATE, update);
    layer = null;
  });
}

function boxOf(o: Target): { x: number; y: number; w: number; h: number } {
  const m = o.getWorldTransformMatrix();
  // un dessin dans l'enclos peut être petit (œuf) : l'anneau garde une taille visible
  return { x: m.tx, y: m.ty, w: Math.max(44, o.displayWidth), h: Math.max(44, o.displayHeight) };
}

function drawRing(g: Phaser.GameObjects.Graphics, o: Target, time: number): void {
  const b = boxOf(o);
  const grow = 5 + 3 * Math.sin(time / 180);
  const [w, h] = [b.w + grow * 2, b.h + grow * 2];
  g.clear();
  g.lineStyle(7, COLORS.line, 0.55).strokeRoundedRect(b.x - w / 2, b.y - h / 2, w, h, 18);
  g.lineStyle(4, COLORS.warm, 1).strokeRoundedRect(b.x - w / 2, b.y - h / 2, w, h, 18);
}

function drawBubble(scene: Phaser.Scene, s: GameState, hint: TutorialHint, o: Target): Phaser.GameObjects.Container {
  const b = boxOf(o);
  const c = scene.add.container(0, 0).setDepth(DEPTH);
  const text = label(scene, 0, 0, hint.text, { size: 15, bold: true, width: BUBBLE_W - 32 });
  const h = text.height + 48;
  const x = (GAME_WIDTH - BUBBLE_W) / 2;
  const below = b.y + b.h / 2 + 22;
  const under = below + h <= GAME_HEIGHT - 10;
  const y = hint.top ? TOP_BUBBLE_Y : under ? below : b.y - b.h / 2 - 22 - h;
  if (!hint.top) {
    // la bulle arrête les touchers (sinon on achèterait ce qu'il y a dessous) et pointe vers la cible
    c.add(scene.add.zone(x, y, BUBBLE_W, h).setOrigin(0).setInteractive());
    const px = Phaser.Math.Clamp(b.x, x + 30, x + BUBBLE_W - 30);
    const [base, tip] = under ? [y + 4, y - 12] : [y + h - 4, y + h + 14];
    c.add(scene.add.graphics().fillStyle(COLORS.line, 1).fillTriangle(px - 13, base, px + 13, base, px, tip));
  }
  c.add(board(scene, x, y, BUBBLE_W, h));
  c.add(text.setPosition(x + 16, y + 12));
  const n = STEPS.indexOf(hint.step ?? s.tutorial!.step) + 1;
  if (n > 0) c.add(label(scene, x + 16, y + h - 27, `Étape ${n} sur ${STEPS.length}`, { size: 13, color: COLORS.muted }));
  // « Passer » : un premier toucher demande confirmation
  const skip = label(scene, x + BUBBLE_W - 16, y + h - 27, 'Passer le guide', { size: 13, color: COLORS.accentText, bold: true }).setOrigin(1, 0);
  let sure = false;
  const zone = scene.add.zone(x + BUBBLE_W - 85, y + h - 22, 170, 44).setInteractive({ useHandCursor: true }).setName('bouton Passer le guide');
  zone.on('pointerup', () => {
    if (sure) return setState(scene, skipTutorial(getState(scene)));
    sure = true;
    skip.setText('Sûr ? Retouche ici');
  });
  c.add([skip, zone]);
  return c;
}

/** Cartes du début et de la fin (le reste de l'écran attend). */
function drawCard(scene: Phaser.Scene, s: GameState): Phaser.GameObjects.Container {
  const c = scene.add.container(0, 0).setDepth(DEPTH);
  c.add(scene.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.55).setInteractive());
  const welcome = s.tutorial!.step === 'bienvenue';
  const text = label(scene, 48, 0, welcome
    ? 'Ton élevage commence avec un couple de scarabées. Nourris-les, fais naître des petits, découvre des couleurs rares et fais courir tes champions.\n\nJe te montre l\'essentiel en cinq minutes.'
    : `Tu sais nourrir, faire naître et faire courir tes insectes.\n\nEt maintenant :\n${s.vendor?.gift?.length ? '• va au Marché : un vendeur t\'offre un couple de mantes ;\n' : ''}• croise-les : après 3 naissances, le microscope montre leurs gènes cachés ;\n• entraîne ton champion chaque jour ;\n• rends l'enclos confortable (bouton Aménager) ;\n• visite le Jardin et remplis ton Carnet.\n\nJeu fermé, ils continuent de grandir et aucun ne meurt.`, { size: 15, width: GAME_WIDTH - 96 });
  const pic = welcome ? 104 : 0;
  const h = 66 + pic + text.height + (welcome ? 132 : 84);
  const top = Math.max(TOP_BAR_HEIGHT + 8, (GAME_HEIGHT - h) / 2);
  c.add(board(scene, 28, top, GAME_WIDTH - 56, h));
  c.add(label(scene, GAME_WIDTH / 2, top + 18, welcome ? 'Bienvenue !' : 'Bravo !', { serif: true, size: 28 }).setOrigin(0.5, 0));
  if (welcome) s.insects.slice(0, 2).forEach((i, k) => insectPicture(scene, c, i, GAME_WIDTH / 2 - 52 + k * 104, top + 112, 96));
  c.add(text.setY(top + 62 + pic));
  const by = top + 62 + pic + text.height + 40;
  c.add(button(scene, GAME_WIDTH / 2, by, welcome ? 'Commencer' : 'C\'est parti', () => {
    const now = getState(scene);
    setState(scene, welcome ? startTutorial(now) : skipTutorial(now));
  }, { w: 220, h: 50, fontSize: 18 }));
  if (welcome) c.add(button(scene, GAME_WIDTH / 2, by + 54, 'Je connais déjà', () => setState(scene, skipTutorial(getState(scene))), { w: 220, color: COLORS.panelLight, textColor: COLORS.text }));
  return c;
}
