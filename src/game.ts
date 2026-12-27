import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { AnthillScene } from './scenes/AnthillScene';
import { ArenaScene } from './scenes/ArenaScene';
import { CodexScene } from './scenes/CodexScene';
import { FightScene } from './scenes/FightScene';
import { GardenScene } from './scenes/GardenScene';
import { HabitatScene } from './scenes/HabitatScene';
import { MarketScene } from './scenes/MarketScene';
import { PrepScene } from './scenes/PrepScene';
import { RacePrepScene } from './scenes/RacePrepScene';
import { RaceScene } from './scenes/RaceScene';
import { TrainScene } from './scenes/TrainScene';
import { COLORS, GAME_HEIGHT, GAME_WIDTH, gameHeight, RES, SAFE_TOP } from './ui/layout';
import { THEME } from './ui/theme';
import { isTestMode, persist, RESUMED_EVENT, resume } from './ui/store';
import type { GameState } from './core/types';
import { checkForUpdate } from './ui/update';
import { sendFeedback } from './ui/feedback';
import { initSound } from './ui/sound';
import { attachTutorial } from './ui/tutorialOverlay';

/** Pour chaque écran : coordonnées 390 × 844 agrandies de RES par la caméra (net sur Retina), et première partie guidée. */
class SharpCamera extends Phaser.Plugins.ScenePlugin {
  boot(): void {
    this.systems?.events.on(Phaser.Scenes.Events.CREATE, () => {
      // y = 0 juste sous la bande de l'heure : la caméra montre aussi la bande (y négatifs) au-dessus
      this.scene?.cameras.main.setZoom(RES).centerOn(GAME_WIDTH / 2, (GAME_HEIGHT - SAFE_TOP) / 2);
      if (this.scene) attachTutorial(this.scene);
    });
  }
}

/** Attend les polices (livrées avec le jeu ; 1,5 s au plus, sinon celles du téléphone) pour que les textes du jeu les utilisent. */
async function fontsReady(): Promise<void> {
  if (!document.fonts) return;
  const load = Promise.all(THEME.fontsToLoad.map((f) => document.fonts.load(f))).catch(() => undefined);
  await Promise.race([load, new Promise((r) => setTimeout(r, 1500))]);
}
// fond de la page autour du jeu : celui du thème (utile quand on essaie un autre thème avec ?theme=…)
document.documentElement.style.background = document.body.style.background = THEME.pageBg;
await fontsReady();

/** Vrai si la zone du jeu est moins haute que le jeu (à la même largeur). */
function tooShort(): boolean {
  const box = document.getElementById('jeu')?.getBoundingClientRect();
  if (!box || box.width < 100) return false;
  return box.height < ((GAME_HEIGHT + SAFE_TOP) * box.width) / GAME_WIDTH - 2;
}

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'jeu',
  backgroundColor: COLORS.bg,
  scale: {
    // ENVELOP : remplit tout l'écran (jamais de bord) ; la hauteur du jeu est déjà calée sur l'écran,
    // donc presque rien n'est rogné.
    // Si la place est plus courte que 780 (appli iPhone qui coupe le bas de l'écran), on réduit
    // le jeu pour qu'il tienne en entier plutôt que de couper le bas.
    mode: tooShort() ? Phaser.Scale.FIT : Phaser.Scale.ENVELOP,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: GAME_WIDTH * RES,
    height: (GAME_HEIGHT + SAFE_TOP) * RES,
  },
  // Sur téléphone, Phaser enverrait les images une par une (prudence pour de vieux modèles) :
  // deux fois plus de travail à chaque image du jeu. On les regroupe, comme sur ordinateur.
  render: { autoMobileTextures: false, maxTextures: 8 },
  // Seulement les touchers sur le jeu lui-même : les listes déroulantes (ui/nativeList.ts) sont posées par-dessus,
  // et si Phaser écoutait toute la page, l'iPhone attendrait le jeu avant de commencer à défiler.
  input: { windowEvents: false },
  // les sons sont fabriqués dans ui/sound.ts
  audio: { noAudio: true },
  plugins: { scene: [{ key: 'sharpCamera', plugin: SharpCamera }] },
  scene: [BootScene, HabitatScene, MarketScene, GardenScene, AnthillScene, ArenaScene, RacePrepScene, RaceScene, PrepScene, FightScene, TrainScene, CodexScene],
});

initSound();

if (isTestMode()) (window as unknown as { __elytra: Phaser.Game }).__elytra = game;

/** Sauvegarde quand on quitte l'onglet (iOS ne prévient pas toujours avant de fermer) ;
 * au retour, le temps passé dehors est appliqué comme si le jeu avait été fermé. */
function onVisibility(): void {
  const s = game.registry.get('state') as GameState | undefined;
  if (!s) return;
  if (document.visibilityState === 'hidden') {
    persist(s);
    return;
  }
  void checkForUpdate(() => persist(game.registry.get('state') as GameState));
  const { state, absence } = resume(s, Date.now());
  game.registry.set('state', state);
  persist(state);
  if (absence) {
    game.registry.set('absence', absence);
    game.events.emit(RESUMED_EVENT);
  }
}
document.addEventListener('visibilitychange', onVisibility);
window.addEventListener('pagehide', () => {
  const s = game.registry.get('state') as GameState | undefined;
  if (s) persist(s);
});

// nouvelle version en ligne ? (au lancement, après le chargement de la partie)
setTimeout(() => {
  void checkForUpdate(() => {
    const s = game.registry.get('state') as GameState | undefined;
    if (s) persist(s);
  });
}, 2000);

/**
 * Sur iPhone, la taille de l'écran disponible peut changer juste après le lancement (barre d'état,
 * appli de l'écran d'accueil). Si la bonne hauteur de jeu n'est plus la même, on sauvegarde et on
 * recharge pour que le jeu remplisse à nouveau l'écran (deux fois au plus par session).
 */
let resizeTimer = 0;
function onScreenResize(): void {
  clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => {
    if (Math.abs(gameHeight() - GAME_HEIGHT) < 6) return;
    let tries = 0;
    try {
      tries = Number(sessionStorage.getItem('elytra-recadrage') ?? 0);
      if (tries >= 2) return;
      sessionStorage.setItem('elytra-recadrage', String(tries + 1));
    } catch {
      return;
    }
    const s = game.registry.get('state') as GameState | undefined;
    if (s) persist(s);
    location.reload();
  }, 400);
}
window.addEventListener('resize', onScreenResize);
// l'iPhone peut faire défiler la page (après le clavier de « Note », par exemple) : on la remet en place
const backToTop = () => { if (window.scrollY !== 0) window.scrollTo(0, 0); };
window.addEventListener('scroll', backToTop);
document.addEventListener('focusout', () => setTimeout(backToTop, 50));
window.visualViewport?.addEventListener('resize', onScreenResize);
setTimeout(onScreenResize, 1200);

// remarques écrites sans réseau : on retente de les envoyer au lancement et au retour dans le jeu
setTimeout(() => void sendFeedback(null), 3000);
window.addEventListener('online', () => void sendFeedback(null));
