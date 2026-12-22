import Phaser from 'phaser';
import { FAMILIES } from '../core/families';
import { CHEER_DAMAGE, hasFriendNearby } from '../core/affinity';
import { ACTION_LABELS, applyFightResult, availableActions, makeFighter, resolveTurn, startFight, type FightAction, type Fighter } from '../core/fight';
import { HEAT_DAMAGE, hasPower, HOT_ENCLOSURE, TALENT_LABELS } from '../core/powers';
import { enclosureOf, heat } from '../core/enclosure';
import { LEAGUE1, markCompeted } from '../core/league';
import { Rng } from '../core/rng';
import { ensureInsectTexture, insectImage } from '../render/textures';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../ui/layout';
import { act, getState } from '../ui/store';
import { playCue } from '../ui/sound';
import { button, label, panel, toast } from '../ui/widgets';
import type { Match } from './ArenaScene';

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
  private match!: Match;
  private player!: Fighter;
  private enemy!: Fighter;
  private rng = new Rng(1);
  private log: string[] = [];
  private dynamic: Phaser.GameObjects.Container | null = null;
  private sprites: { player: Phaser.GameObjects.Image | null; enemy: Phaser.GameObjects.Image | null } = { player: null, enemy: null };
  private over = false;

  constructor() {
    super('Fight');
  }

  create(): void {
    this.match = this.registry.get('match') as Match;
    const s = getState(this);
    const me = s.insects.find((i) => i.id === this.match.insectId);
    if (!me) return void this.scene.start('Arena');
    act(this, (x) => markCompeted(x, me.id), () => {});
    this.player = makeFighter(me, FAMILIES[me.family]);
    const cheered = hasFriendNearby(s, me);
    // le scorpion des sables aime la chaleur
    const hot = hasPower(me, 'chaleur') && heat(enclosureOf(s, me)) >= HOT_ENCLOSURE;
    const bonus = (cheered ? CHEER_DAMAGE : 1) * (hot ? HEAT_DAMAGE : 1);
    if (bonus !== 1) this.player.bonus = bonus;
    const foe = this.match.opponent;
    this.enemy = makeFighter(foe, FAMILIES[foe.family]);
    const start = startFight(this.player, this.enemy);
    this.player = start.player;
    this.enemy = start.enemy;
    this.rng = new Rng((Date.now() ^ 0x27d4eb2d) >>> 0);
    this.log = [
      `${this.player.name} entre dans l'arène face à ${this.enemy.name}.${cheered ? ' Un ami l\'encourage : +10 % de dégâts !' : ''}${hot ? ' Il fait chaud : il est en forme !' : ''}`,
      ...start.log,
    ];
    this.over = false;
    this.dynamic = null;
    this.sprites = { player: null, enemy: null };

    const g = this.add.graphics();
    g.fillStyle(0x3b3022, 1).fillEllipse(GAME_WIDTH / 2, ARENA_Y, 360, ARENA_H);
    g.lineStyle(3, 0x6b5235, 1).strokeEllipse(GAME_WIDTH / 2, ARENA_Y, 360, ARENA_H);
    label(this, 16, 14, `Combat · ${this.enemy.name}`, { serif: true, size: 22 });
    label(this, 16, 46, `Gain : ${LEAGUE1.fightReward} pièces`, { size: 14, color: COLORS.mutedOnBg });
    ensureInsectTexture(this, FAMILIES[foe.family], foe.genome, 'adulte', 110).then((key) => {
      if (!this.sys.isActive()) return;
      this.sprites.enemy = insectImage(this, GAME_WIDTH / 2, ENEMY_Y, key).setRotation(Math.PI);
    });
    ensureInsectTexture(this, FAMILIES[me.family], me.genome, 'adulte', 110).then((key) => {
      if (!this.sys.isActive()) return;
      this.sprites.player = insectImage(this, GAME_WIDTH / 2, PLAYER_Y, key);
    });
    this.draw();
  }

  private hpBar(c: Phaser.GameObjects.Container, f: Fighter, y: number, mine: boolean): void {
    c.add(label(this, 20, y, `${f.name}${mine ? ' (toi)' : ''}`, { size: 14, bold: true }));
    c.add(label(this, GAME_WIDTH - 20, y, `${f.hp} / ${f.maxHp} PV`, { size: 14 }).setOrigin(1, 0));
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
    this.hpBar(c, this.enemy, 76, false);
    this.hpBar(c, this.player, PLAYER_BAR_Y, true);
    c.add(panel(this, 12, LOG_Y, GAME_WIDTH - 24, 64));
    c.add(label(this, 24, LOG_Y + 8, this.log.slice(-3).join('\n'), { size: 12, width: GAME_WIDTH - 48, color: COLORS.text }));
    if (this.over) return;
    const allowed = availableActions(this.player);
    ACTIONS.forEach((a, k) => {
      const ready = allowed.includes(a);
      const text = a === 'talent' && !ready && this.player.talentCooldown > 0 ? `Talent (${this.player.talentCooldown})` : ACTION_LABELS[a];
      c.add(button(this, 52 + k * 95, BUTTONS_Y, text, () => this.turn(a), {
        w: 88,
        h: 56,
        fontSize: 14,
        disabled: !ready,
        color: a === 'talent' ? COLORS.warm : COLORS.accent,
        textColor: a === 'talent' ? '#1C1208' : '#0B1A17',
      }));
    });
    const talent = this.player.talent ? TALENT_LABELS[this.player.talent] : 'Pas de talent : il lui faudrait des cornes';
    c.add(label(this, GAME_WIDTH / 2, TALENT_Y, talent, { size: 12, color: COLORS.mutedOnBg, align: 'center' }).setOrigin(0.5, 0));
  }

  private bump(target: Phaser.GameObjects.Image | null, dy: number): void {
    if (!target) return;
    this.tweens.add({ targets: target, y: target.y + dy, duration: 120, yoyo: true });
  }

  private turn(action: FightAction): void {
    if (this.over) return;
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
    if (r.winner) this.end(r.winner === 'player');
    this.draw();
  }

  private end(won: boolean): void {
    this.over = true;
    act(this, (s) => applyFightResult(s, this.match.insectId, won, LEAGUE1.fightReward), (m) => toast(this, m));
    if (!won) playCue('defaite');
    const c = this.add.container(0, 0).setDepth(100);
    c.add(this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.5).setInteractive());
    c.add(panel(this, 30, GAME_HEIGHT / 2 - 115, GAME_WIDTH - 60, 230));
    c.add(label(this, 50, GAME_HEIGHT / 2 - 95, won ? 'Victoire !' : 'Défaite', { serif: true, size: 28, color: won ? COLORS.warmText : COLORS.dangerText }));
    const lines = won
      ? [`+${LEAGUE1.fightReward} pièces`, 'Un trophée de plus !']
      : ['Il est blessé (santé −20) mais se remettra.', 'Soigne-le avant le prochain combat.'];
    c.add(label(this, 50, GAME_HEIGHT / 2 - 45, lines.join('\n'), { size: 16, width: 290 }));
    c.add(button(this, GAME_WIDTH / 2, GAME_HEIGHT / 2 + 75, 'Retour à l\'arène', () => this.scene.start('Arena'), { w: 220 }));
  }
}
