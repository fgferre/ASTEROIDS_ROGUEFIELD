/**
 * TEST (15/12, development only: app.js opens it behind IS_DEV when the
 * address carries `?freio=`): the flank cut's strength (flight.js
 * FLANK_CUT_SHARES) picked live by keys 7 8 9 0, shown top centre. Deleted
 * once Felipe picks one.
 */

import { inputLayers } from '../modules/input/inputLayers.js';

const KEYS = ['Digit7', 'Digit8', 'Digit9', 'Digit0'];
const NAMES = ['hoje', 'suave', 'média', 'firme'];
const TICK_MS = 250;

/** `getServices`: the game's service map (null until the game is up). */
export function startCurveBrakeSwitch({ getServices }) {
  const asked = Number.parseInt(
    new URLSearchParams(window.location.search).get('freio'),
    10
  );
  let strength = asked >= 0 && asked <= 3 ? asked : 0;

  const label = document.createElement('div');
  label.style.cssText =
    'position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:99999;' +
    'pointer-events:none;padding:4px 10px;border-radius:4px;' +
    'background:rgba(0,0,0,0.7);color:#fff;font:bold 14px monospace;';
  document.body.appendChild(label);

  const apply = () => {
    label.textContent = `FREIO NA CURVA: ${NAMES[strength]} (tecla ${KEYS[strength].slice(5)})`;
    const flight = getServices()?.player?.flight;
    if (flight) flight.curveBrake = strength;
    return Boolean(flight);
  };
  // Once the game is up (InputSystem has installed the stack), the keys are
  // heard in flight, with no screen on top.
  const intervalId = setInterval(() => {
    if (!apply()) return;
    clearInterval(intervalId);
    inputLayers.addBase((event) => {
      const picked = KEYS.indexOf(event.code);
      if (picked < 0) return;
      strength = picked;
      apply();
    });
  }, TICK_MS);
  apply();
}
