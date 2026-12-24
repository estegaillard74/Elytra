import Phaser from 'phaser';
import { FAMILIES } from '../core/families';
import { CHEER_DAMAGE, hasFriendNearby } from '../core/affinity';
import { ACTION_LABELS, applyFightResult, availableActions, makeFighter, resolveTurn, startFight, STYLES, withStyle, type FightAction, type Fighter } from '../core/fight';
import { HEAT_DAMAGE, hasPower, HOT_ENCLOSURE, TALENT_LABELS } from '../core/powers';
import { enclosureOf, heat } from '../core/enclosure';
import { applyEndless, applyTeamResult, arenaOf, ENDLESS, endlessFoe, LEAGUES, leagueWins, markCompeted, recordWin, WINS_FOR_CHAMPION, type Opponent } from '../core/league';
import { speciesOf } from '../core/genetics';
import type { GameState, Insect } from '../core/types';
import { Rng } from '../core/rng';
import { ensureInsectTexture, insectImage } from '../render/textures';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../ui/layout';
import { act, getState } from '../ui/store';
import { playCue } from '../ui/sound';
import { blurredBackdrop, button, label, board, panel, toast } from '../ui/widgets';
import { LEGENDS } from '../core/legends';
import { TECHNIQUES, techniqueOf } from '../core/techniques';
import type { FightMatch } from './ArenaScene';

const ACTIONS: FightAction[] = ['attaquer', 'esquiver', 'defendre', 'talent'];
// Mise en page calée sur la hauteur de l'écran (tient de 700 à 1000) : du bas vers le haut,
// talent, boutons, journal, barre de vie du joueur, puis l'arène entre les deux barres de vie.
const TALENT_Y = GAME_HEIGHT - 26;
const BUTTONS_Y = TALENT_Y - 40;
const LOG_Y = BUTTONS_Y - 28 - 10 - 64;
const PLAYER_BAR_Y = LOG_Y - 46;
const ARENA_TOP = 112;
const ARENA_H = Math.min(420, PLAYER_BAR_Y - 8 - ARENA_TOP);
const ARENA_Y = ARENA_TOP + (PLAYER_BAR_Y - 8 - ARENA_TOP) / 2;
const ENEMY_Y = ARENA_Y - ARENA_H * 0.32;
const PLAYER_Y = ARENA_Y + ARENA_H * 0.32;

export class FightScene extends Phaser.Scene {
  private match!: FightMatch;
  private player!: Fighter;
  private enemy!: Fighter;
  private rng = new Rng(1);
  private log: string[] = [];
  private dynamic: Phaser.GameObjects.Container | null = null;
  private sprites: { player: Phaser.GameObjects.Image | null; enemy: Phaser.GameObjects.Image | null } = { player: null, enemy: null };
  private over = false;
  /** Rang de ceux qui se battent en ce moment, dans chaque équipe. */
  private mine = 0;
  private theirs = 0;
  private fallen: string[] = [];
  private info!: Phaser.GameObjects.Text;
  private heading!: Phaser.GameObjects.Text;
  /** Entre deux adversaires : les boutons attendent. */
  private pause = false;

  constructor() {
    super('Fight');
  }

  create(): void {
    this.match = this.registry.get('match') as FightMatch;
    blurredBackdrop(this);
    const s = getState(this);
    const team = this.match.team.filter((id) => s.insects.some((i) => i.id === id));
    if (team.length < this.match.team.length) return void this.scene.start('Arena');
    act(this, (x) => team.reduce(markCompeted, x), () => {});
    this.rng = new Rng((Date.now() ^ 0x27d4eb2d) >>> 0);
    this.over = false;
    this.pause = false;
    this.dynamic = null;
    this.sprites = { player: null, enemy: null };
    this.mine = 0;
    this.theirs = 0;
    this.fallen = [];
    this.log = [];

    const g = this.add.graphics();
    g.fillStyle(0x3b3022, 1).fillEllipse(GAME_WIDTH / 2, ARENA_Y, 360, ARENA_H);
    g.lineStyle(3, 0x6b5235, 1).strokeEllipse(GAME_WIDTH / 2, ARENA_Y, 360, ARENA_H);
    this.heading = label(this, 16, 14, '', { serif: true, size: 22, color: '#FFFFFF' }).setShadow(0, 2, '#1F3B14', 0);
    this.info = label(this, 16, 46, '', { size: 14, color: '#F4EBD0' });
    this.player = this.enter(this.myInsect());
    this.enemy = this.enterFoe(this.match.foes[0]);
    const style = STYLES[this.match.foes[0].style];
    this.log.push(`${this.enemy.name} : ${style.label.toLowerCase()}. ${style.text}`);
    this.face();
    this.draw();
  }

  private myInsect(): Insect {
    return getState(this).insects.find((i) => i.id === this.match.team[this.mine])!;
  }

  /** Un insecte du joueur entre dans l'arène, avec ses encouragements. */
  private enter(me: Insect): Fighter {
    const s = getState(this);
    const f = makeFighter(me, FAMILIES[me.family]);
    const cheered = hasFriendNearby(s, me);
    // le scorpion des sables aime la chaleur
    const hot = hasPower(me, 'chaleur') && heat(enclosureOf(s, me)) >= HOT_ENCLOSURE;
    const bonus = (cheered ? CHEER_DAMAGE : 1) * (hot ? HEAT_DAMAGE : 1);
    if (bonus !== 1) f.bonus = bonus;
    this.log.push(`${f.name} entre dans l'arène.${cheered ? ' Un ami l\'encourage : +10 % de dégâts !' : ''}${hot ? ' Il fait chaud : il est en forme !' : ''}`);
    this.sprite('player', me);
    return f;
  }

  private enterFoe(o: Opponent): Fighter {
    this.sprite('enemy', o.insect);
    return withStyle(makeFighter(o.insect, FAMILIES[o.insect.family]), o.style, this.rng, o.hp);
  }

  /** Deux insectes se font face : pouvoirs du début de combat (peur, poils urticants). */
  private face(): void {
    const start = startFight(this.player, this.enemy);
    this.player = start.player;
    this.enemy = start.enemy;
    this.log.push(...start.log);
  }

  private sprite(side: 'player' | 'enemy', insect: Insect): void {
    this.sprites[side]?.destroy();
    this.sprites[side] = null;
    ensureInsectTexture(this, FAMILIES[insect.family], insect.genome, 'adulte', 110).then((key) => {
      // un autre a pu entrer pendant le chargement du dessin
      const current = side === 'player' ? this.match.team[this.mine] : this.match.foes[this.theirs]?.insect.id;
      if (!this.sys.isActive() || current !== insect.id || this.sprites[side]) return;
      const img = insectImage(this, GAME_WIDTH / 2, side === 'player' ? PLAYER_Y : ENEMY_Y, key);
      this.sprites[side] = side === 'enemy' ? img.setRotation(Math.PI) : img;
    });
  }

  private hpBar(c: Phaser.GameObjects.Container, f: Fighter, y: number, mine: boolean): void {
    c.add(label(this, 20, y, `${f.name}${mine ? ' (toi)' : ''}`, { size: 14, bold: true, color: '#FFFFFF' }));
    c.add(label(this, GAME_WIDTH - 20, y, `${f.hp} / ${f.maxHp} PV`, { size: 14, color: '#FFFFFF' }).setOrigin(1, 0));
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.5).fillRoundedRect(20, y + 22, GAME_WIDTH - 40, 12, 6);
    const ratio = f.hp / f.maxHp;
    if (ratio > 0) g.fillStyle(ratio > 0.5 ? COLORS.sante : ratio > 0.25 ? COLORS.faim : COLORS.danger, 1).fillRoundedRect(20, y + 22, Math.max(12, (GAME_WIDTH - 40) * ratio), 12, 6);
    c.add(g);
  }

  private draw(): void {
    this.dynamic?.destroy();
    const c = this.add.container(0, 0).setDepth(20);
    this.dynamic = c;
    const { team, foes } = this.match;
    this.heading.setText(`Combat · ${this.enemy.name}`);
    this.info.setText(this.match.kind === 'endless' ? `Battus : ${this.theirs} · ton équipe : ${team.length - this.mine} debout` : foes.length > 1 ? `Adversaire ${Math.min(this.theirs + 1, foes.length)} sur ${foes.length}${team.length > 1 ? ` · ton équipe : ${team.length - this.mine} debout` : ''}` : `Gain : ${this.match.reward} pièces`);
    this.hpBar(c, this.enemy, 76, false);
    this.hpBar(c, this.player, PLAYER_BAR_Y, true);
    c.add(panel(this, 12, LOG_Y, GAME_WIDTH - 24, 64));
    c.add(label(this, 24, LOG_Y + 8, this.log.slice(-3).join('\n'), { size: 12, width: GAME_WIDTH - 48, color: COLORS.text }));
    if (this.over || this.pause) return;
    this.warning(c);
    const allowed = availableActions(this.player);
    // un insecte qui a appris une technique a un cinquième bouton, une fois par combat
    const learned = this.myInsect().technique;
    const actions: FightAction[] = learned ? [...ACTIONS, 'technique'] : ACTIONS;
    const step = learned ? 76 : 95;
    actions.forEach((a, k) => {
      const ready = allowed.includes(a);
      const text = a === 'talent' && !ready && this.player.talentCooldown > 0 ? `Talent (${this.player.talentCooldown})` : a === 'technique' ? (ready ? techniqueOf(learned!).label : 'Déjà utilisé') : ACTION_LABELS[a];
      c.add(button(this, GAME_WIDTH / 2 + (k - (actions.length - 1) / 2) * step, BUTTONS_Y, text, () => this.turn(a), {
        w: learned ? 72 : 88,
        h: 56,
        fontSize: learned ? 13 : 14,
        disabled: !ready,
        color: a === 'talent' || a === 'technique' ? COLORS.warm : COLORS.accent,
        textColor: a === 'talent' ? '#1C1208' : '#0B1A17',
      }));
    });
    const talent = this.player.technique ? `${techniqueOf(this.player.technique).label} : ${techniqueOf(this.player.technique).text}` : this.player.talent ? TALENT_LABELS[this.player.talent] : 'Pas de talent : il lui faudrait des cornes';
    c.add(label(this, GAME_WIDTH / 2, TALENT_Y, talent, { size: 12, color: '#F4EBD0', align: 'center' }).setOrigin(0.5, 0));
  }

  /** Au milieu de l'arène : le coup fort qui arrive, ou la riposte prête. */
  private warning(c: Phaser.GameObjects.Container): void {
    const strong = this.enemy.strong && !this.enemy.stunned;
    if (!strong && !this.player.opening) return;
    const text = strong ? 'Coup fort au prochain tour : esquive !' : 'Riposte prête : attaque !';
    const t = label(this, 0, 0, text, { size: 15, bold: true, color: '#FFFFFF' }).setOrigin(0.5);
    const g = this.add.graphics();
    g.fillStyle(strong ? COLORS.danger : COLORS.moss, 0.95).fillRoundedRect(-t.width / 2 - 14, -18, t.width + 28, 36, 18);
    const pill = this.add.container(GAME_WIDTH / 2, ARENA_Y, [g, t]).setName(strong ? 'alerte' : 'riposte');
    c.add(pill);
    if (strong) this.tweens.add({ targets: pill, scale: 1.06, duration: 350, yoyo: true, repeat: -1 });
  }

  private bump(target: Phaser.GameObjects.Image | null, dy: number): void {
    if (!target) return;
    // on repart toujours de sa place, même si le coup d'avant n'est pas fini
    this.tweens.killTweensOf(target);
    target.y = target === this.sprites.player ? PLAYER_Y : ENEMY_Y;
    this.tweens.add({ targets: target, y: target.y + dy, duration: 120, yoyo: true });
  }

  private turn(action: FightAction): void {
    if (this.over || this.pause) return;
    const before = { p: this.player.hp, e: this.enemy.hp };
    const r = resolveTurn(this.player, this.enemy, action, this.rng);
    this.player = r.player;
    this.enemy = r.enemy;
    this.log.push(...r.log);
    if (this.enemy.hp < before.e) this.bump(this.sprites.enemy, -14);
    if (this.player.hp < before.p) this.bump(this.sprites.player, 14);
    if (this.enemy.hp < before.e) playCue('coup');
    if (this.player.hp < before.p) this.time.delayedCall(160, () => playCue('touche'));
    if (this.enemy.hp === before.e && this.player.hp === before.p) playCue('esquive');
    if (r.winner) this.next(r.winner === 'player');
    this.draw();
  }

  /** Un insecte est à terre : le suivant de son équipe entre, ou le combat est fini. */
  private next(won: boolean): void {
    if (won) {
      this.theirs += 1;
      // sans fin : il y a toujours un adversaire de plus
      if (this.match.kind === 'endless') this.match.foes.push(endlessFoe(this.theirs, this.match.seed!));
    } else this.fallen.push(this.match.team[this.mine++]);
    if (this.theirs >= this.match.foes.length) return this.end(true);
    if (this.mine >= this.match.team.length) return this.end(false);
    this.pause = true;
    this.time.delayedCall(900, () => {
      this.pause = false;
      if (won && this.match.kind === 'endless') this.player.hp = Math.min(this.player.maxHp, this.player.hp + Math.round(this.player.maxHp * ENDLESS.heal));
      if (won) this.enemy = this.enterFoe(this.match.foes[this.theirs]);
      else this.player = this.enter(this.myInsect());
      if (won) this.log.push(`${this.enemy.name} entre à son tour. ${STYLES[this.match.foes[this.theirs].style].text}`);
      this.face();
      this.draw();
    });
  }

  private end(won: boolean): void {
    this.over = true;
    const { kind, league, team, foes, reward } = this.match;
    const first = this.firstWin();
    const record = kind === 'endless' && this.theirs > (arenaOf(getState(this)).best ?? 0);
    act(this, (s) => {
      if (kind === 'endless') return applyEndless(s, team, this.theirs);
      const after = team.length > 1 ? applyTeamResult(s, team, this.fallen, won, reward) : applyFightResult(s, team[0], won, reward);
      return won ? recordWin(after, kind, league, foes[0].insect.name) : after;
    }, (m) => toast(this, m));
    if (!won && !record) playCue('defaite');
    const c = this.add.container(0, 0).setDepth(100);
    c.add(this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.5).setInteractive());
    const text = label(this, 50, 0, (kind === 'endless' ? this.endlessLines(record) : won ? this.winLines(first) : this.lossLines()).join('\n'), { size: 16, width: 290 });
    const h = Math.max(290, text.height + 150);
    const y0 = GAME_HEIGHT / 2 - h / 2;
    c.add(board(this, 30, y0, GAME_WIDTH - 60, h));
    const title = kind === 'endless' ? (record ? 'Nouveau record !' : 'Fin du tournoi') : !won ? 'Défaite' : kind === 'final' ? 'Tu es le champion !' : kind === 'champion' ? 'Champion battu !' : 'Victoire !';
    c.add(label(this, 50, y0 + 20, title, { serif: true, size: 28, color: won || record ? COLORS.warmText : kind === 'endless' ? COLORS.text : COLORS.dangerText }));
    c.add(text.setY(y0 + 70));
    c.add(button(this, GAME_WIDTH / 2, y0 + h - 40, 'Retour à l\'arène', () => this.scene.start('Arena'), { w: 220 }));
  }

  /** Première victoire contre ce champion (à lire avant de la noter). */
  private firstWin(): boolean {
    const a = getState(this).arena;
    return this.match.kind === 'final' ? !a?.finals : this.match.league === (a?.champions ?? 0);
  }

  private winLines(first: boolean): string[] {
    const { kind, league, reward, team } = this.match;
    const lines = [`+${reward} pièces`, team.length > 1 ? 'Un trophée pour chacun de ton équipe !' : 'Un trophée de plus !'];
    if (kind === 'final' && first) lines.push('Tu as battu les cinq champions à la suite. Tu as fini la route des champions !', 'Le tournoi sans fin est ouvert.');
    if (kind === 'champion' && first) {
      const { family, species } = LEAGUES[league].gift;
      lines.push(`Il t'offre deux œufs : ${speciesOf(FAMILIES[family], { espece: [species, species] }).label}.`);
      lines.push(`Il te confie un indice : ${LEGENDS[league].clue} (Jardin, Expéditions)`);
      lines.push(`Nouvelle technique à apprendre : ${TECHNIQUES[league].label}.`);
      lines.push(league + 1 < LEAGUES.length ? `La ligue ${league + 2} · ${LEAGUES[league + 1].label} est ouverte !` : 'Le tournoi final est ouvert !');
    }
    if (kind === 'fight') lines.push(...championHint(getState(this), league));
    return lines;
  }

  private endlessLines(record: boolean): string[] {
    const n = this.theirs;
    return [
      `${n} adversaire${n > 1 ? 's' : ''} battu${n > 1 ? 's' : ''} à la suite.`,
      `+${n * ENDLESS.reward} pièces`,
      record ? 'Un trophée pour chacun de ton équipe !' : `Ton record : ${arenaOf(getState(this)).best ?? 0}.`,
    ];
  }

  private lossLines(): string[] {
    return this.match.team.length > 1
      ? ['Ton équipe est blessée (santé −20) mais se remettra.', 'Soigne-la et entraîne-la avant de revenir.']
      : ['Il est blessé (santé −20) mais se remettra.', 'Soigne-le avant le prochain combat.'];
  }
}

/** Après une épreuve gagnée : ce qu'il reste à faire avant le champion de la ligue. */
export function championHint(s: GameState, league: number): string[] {
  if (league < (s.arena?.champions ?? 0)) return [];
  const left = WINS_FOR_CHAMPION - leagueWins(s, league);
  if (left > 0) return [`Encore ${left} victoire${left > 1 ? 's' : ''} contre d'autres adversaires pour défier le champion.`];
  return ['Tu peux défier le champion de la ligue !'];
}
