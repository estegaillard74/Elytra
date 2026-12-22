import { describe, expect, it } from 'vitest';
import { doBreed, doBuy, placeFood } from '../../src/core/actions';
import { FAMILIES } from '../../src/core/families';
import { markCompeted } from '../../src/core/league';
import { stage } from '../../src/core/lifecycle';
import { deserialize, newGame, serialize } from '../../src/core/state';
import { tickOnline } from '../../src/core/time';
import { advanceTutorial, skipTutorial, startTutorial, tutorialHint, TUTORIAL_EGG_AGE } from '../../src/core/tutorial';

const has = (...ids: string[]) => (id: string) => ids.includes(id);

describe('première partie guidée', () => {
  it('une nouvelle partie commence par l\'accueil ; une ancienne sauvegarde n\'est pas guidée', () => {
    expect(newGame(1, 0).tutorial?.step).toBe('bienvenue');
    const old = newGame(1, 0);
    delete old.tutorial;
    const loaded = deserialize(serialize(old))!;
    expect(loaded.tutorial).toBeUndefined();
    expect(advanceTutorial(loaded)).toBe(loaded);
  });

  it('enchaîne : acheter, nourrir, pondre, course, éclosion, fin', () => {
    let s = startTutorial(newGame(3, 0));
    expect(s.tutorial?.step).toBe('acheter');
    expect(advanceTutorial(s)).toBe(s); // rien de fait : rien ne change
    s = advanceTutorial(doBuy(s, 'pomme'));
    expect(s.tutorial?.step).toBe('nourrir');
    s = advanceTutorial(placeFood(s, 'pomme', 100, 400));
    expect(s.tutorial?.step).toBe('pondre');
    s = advanceTutorial(doBreed(s, s.insects[1].id, s.insects[0].id));
    expect(s.tutorial?.step).toBe('course');
    s = advanceTutorial(markCompeted(s, s.insects[0].id));
    expect(s.tutorial?.step).toBe('eclosion');
    s = advanceTutorial(tickOnline(s, 25_000, false));
    expect(stage(s.insects[2], FAMILIES[s.insects[2].family])).toBe('larve');
    expect(s.tutorial?.step).toBe('fin');
    expect(skipTutorial(s).tutorial).toBeUndefined();
  });

  it('le premier œuf est presque prêt, mais pas les suivants', () => {
    let s = startTutorial(newGame(3, 0));
    s = advanceTutorial(placeFood(advanceTutorial(doBuy(s, 'pomme')), 'pomme', 100, 400));
    s = advanceTutorial(doBreed(s, s.insects[1].id, s.insects[0].id));
    expect(s.insects[2].ageDays).toBe(TUTORIAL_EGG_AGE);
    const free = skipTutorial(newGame(3, 0));
    expect(advanceTutorial(doBreed(free, free.insects[1].id, free.insects[0].id)).insects[2].ageDays).toBe(0);
  });

  it('acheter plusieurs pommes puis en poser une suffit', () => {
    let s = startTutorial(newGame(3, 0));
    for (let k = 0; k < 3; k++) s = advanceTutorial(doBuy(s, 'pomme'));
    expect(s.tutorial?.step).toBe('nourrir');
    s = advanceTutorial(placeFood(s, 'pomme', 100, 400));
    expect(s.tutorial?.step).toBe('pondre');
  });

  it('montre le bouton présent à l\'écran, sinon le chemin pour y aller', () => {
    const s = startTutorial(newGame(3, 0));
    expect(tutorialHint(s, has('nav-Market'))?.target).toBe('nav-Market');
    expect(tutorialHint(s, has('nav-Market', 'market-pomme'))?.target).toBe('market-pomme');
    expect(tutorialHint(s, has('nav-Market', 'fermer'))?.target).toBe('fermer');
    const feeding = advanceTutorial(doBuy(s, 'pomme'));
    expect(tutorialHint(feeding, has('enclos', 'tray-pomme', 'fermer'))?.target).toBe('fermer');
    expect(tutorialHint(s, has())).toBeNull();
    expect(tutorialHint(skipTutorial(s), has('nav-Market'))).toBeNull();
  });
});
