/**
 * Point d'entrée. Dans l'appli iPhone de l'écran d'accueil, la page démarre un peu trop courte puis
 * s'agrandit à tout l'écran en moins d'une seconde (voir index.html) : on attend ce moment avant de
 * lancer le jeu, pour qu'il prenne d'emblée la bonne hauteur (sinon il faudrait recharger).
 */
async function settledScreen(): Promise<void> {
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches;
  const screenH = Math.max(screen.height, screen.width);
  if (!standalone || screenH - window.innerHeight < 20) return;
  await new Promise<void>((done) => {
    const finish = () => {
      window.removeEventListener('resize', onResize);
      clearTimeout(timer);
      // laisser la page se remettre en place avant de mesurer
      setTimeout(done, 50);
    };
    const onResize = () => {
      if (screenH - window.innerHeight < 20) finish();
    };
    const timer = setTimeout(finish, 1500);
    window.addEventListener('resize', onResize);
  });
  const e = (window as unknown as { __elytraEcran?: { innerH: number; fix: boolean } }).__elytraEcran;
  if (e) {
    e.fix = screenH - window.innerHeight < 20;
    e.innerH = window.innerHeight;
  }
}

await settledScreen();
await import('./game');
