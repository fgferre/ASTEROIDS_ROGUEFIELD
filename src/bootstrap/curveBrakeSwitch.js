/**
 * TEST (15/12 and 17/12, development only: app.js opens it behind IS_DEV when
 * the address carries `?freio=`): two switches picked live, shown together
 * top centre. The flank cut's strength (flight.js FLANK_CUT_SHARES), `?freio=`
 * and keys 7 8 9 0; the brake's way under a turn alone (TURN_BRAKE_SHARES),
 * `&giro=` and keys 4 5 6. Deleted once Felipe picks.
 */

import { inputLayers } from '../modules/input/inputLayers.js';

const SWITCHES = [
  {
    title: 'CURVA COM MOTOR',
    param: 'freio',
    field: 'curveBrake',
    keys: ['Digit7', 'Digit8', 'Digit9', 'Digit0'],
    names: ['hoje', 'suave', 'média', 'firme'],
  },
  {
    title: 'SÓ GIRANDO',
    param: 'giro',
    field: 'turnBrake',
    keys: ['Digit4', 'Digit5', 'Digit6'],
    names: ['hoje', 'freio fraco', 'freio inteiro'],
  },
];
const TICK_MS = 250;

/** `getServices`: the game's service map (null until the game is up). */
export function startCurveBrakeSwitch({ getServices }) {
  const query = new URLSearchParams(window.location.search);
  const picks = SWITCHES.map(({ param, keys }) => {
    const asked = Number.parseInt(query.get(param), 10);
    return asked >= 0 && asked < keys.length ? asked : 0;
  });

  const label = document.createElement('div');
  label.style.cssText =
    'position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:99999;' +
    'pointer-events:none;padding:4px 10px;border-radius:4px;white-space:nowrap;' +
    'background:rgba(0,0,0,0.7);color:#fff;font:bold 14px monospace;';
  document.body.appendChild(label);

  const apply = () => {
    label.textContent = SWITCHES.map(
      ({ title, keys, names }, i) =>
        `${title}: ${names[picks[i]]} (tecla ${keys[picks[i]].slice(5)})`
    ).join('  |  ');
    const flight = getServices()?.player?.flight;
    if (flight) {
      SWITCHES.forEach(({ field }, i) => {
        flight[field] = picks[i];
      });
    }
    return Boolean(flight);
  };
  // Once the game is up (InputSystem has installed the stack), the keys are
  // heard in flight, with no screen on top.
  const intervalId = setInterval(() => {
    if (!apply()) return;
    clearInterval(intervalId);
    inputLayers.addBase((event) => {
      const at = SWITCHES.findIndex(({ keys }) => keys.includes(event.code));
      if (at < 0) return;
      picks[at] = SWITCHES[at].keys.indexOf(event.code);
      apply();
    });
  }, TICK_MS);
  apply();
}
