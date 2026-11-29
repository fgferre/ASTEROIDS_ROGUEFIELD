// A game file that does not download leaves no game code to say so: the
// module graph never runs and the loading screen would wait for ever. This
// classic script hears the game's failed module <script> and shows the line the game shows
// when a service fails to start (loadingScreen.js showStartFailure; a test
// keeps the two sentences equal). A file of its own, not inline, because the
// published page's Content-Security-Policy allows no inline script.
window.addEventListener(
  'error',
  (event) => {
    const failed = event.target;
    if (failed?.tagName !== 'SCRIPT' || failed.type !== 'module') return;
    const screen = document.getElementById('loading-screen');
    if (screen.classList.contains('hidden')) return;
    screen.classList.add('loading-screen--failed');
    const line = screen.querySelector('.opening__line');
    line.textContent =
      'The game could not start. Reload the page to try again.';
    line.classList.remove('is-real');
    document.getElementById('menu-screen')?.classList.add('hidden');
  },
  true
);
