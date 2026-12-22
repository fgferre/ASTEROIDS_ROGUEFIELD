// Run recording and replay.
//
// A run is reproducible from its seed, hull, control scheme, difficulty, mode and
// the input the simulation consumed at each fixed step (see fixedStep.js). The recording stores that
// per-step input run-length encoded (only the steps where it changes) plus the
// upgrade picked at each level-up, in pick order, with any reroll or banish
// made on the level-up screen before the pick, and the Stick Sensitivity at
// the start and at each change (a pause's Settings). Analog stick values
// (gamepad) are quantized before the simulation sees them, so the stored
// integers replay exactly. Dependency-free on purpose:
// the browser (F9 download, `?replay=`) and the headless tests share it.

export const REPLAY_VERSION = 17;
// Recordings before version 17 are refused, as they no longer play back the
// same: 8 drew its random streams from the page's boot seed, before 9 none
// stored the run's Hangar setup, in 9 a pad's left stick held back fired the
// dash forward and its D-pad lost thrust while the right stick aimed
// (outside audit 5, 21/11), 10 flew the drag flight the jets' flight
// replaced (22/11), 11's Braking System braked the start's flight with a
// turn key held or right after a tap of thrust (23/11), and in 12 an enemy
// taken from the pool again kept leftovers of its last life: a reused Tether
// went off the step it appeared, without its blast, and Seeker Swarm
// missiles chased enemies already released, at the field's corner (outside
// audit 7, 25/11), and in 13 a pickup dropped while another was being
// collected in the same step was lost (found with outside audit 10, 28/11),
// and in 14 a win left the tokens, the hearts and the chest where they lay
// (8/12), and in 15 a pad's left stick pushed sideways strafed the start's
// flight and, with the Flight Computer, Z and C (LB and RB) slid nothing
// while a move key or the stick steered (9/12: the strafe is one thing,
// the bumpers on a pad, and lets the steering go in modern flight), and in
// 16 the Braking System left the slide across the nose alone in a curve,
// stayed out for as long as a turn alone held, and its emergency brake was
// called off by any turn (20/12).
// Since 12 a recording also holds the strafe (Z and C, LB and RB on a pad,
// the strafe hold: Space, touch STRAFE); the left stick never strafes on
// its own. Since 14 it may also hold the build a sector run carried in
// (`build`, the one the victory screen's Next Sector carries) and the run's
// hand-overs (`events`): a Retry at the step the ship died at, the
// victory's Continue into the Deep Field at the step it was pressed at, and
// the head start's Equip for me. Both
// are optional, so a file without them (written before 28/11) still plays.
// Likewise a run on a field other than today's 800×600 with wrap holds it
// (`field`: width, height, edges; src/core/field.js), written only then: a
// file without it (written before 30/11, or on today's field) plays on
// today's, so the version stays.

// One step of input. Movement fields are held state; the rest are presses
// that happened since the previous step. Field order is the bit order of the
// encoded mask, so it must never be reordered — only appended to (with a
// version bump).
export const INPUT_FRAME_FIELDS = Object.freeze([
  'up',
  'down',
  'left',
  'right',
  'shield',
  'spread',
  'aim',
  'dash',
  // The sticks are a pad's (Felipe's two-stick scheme, controle-1, 20/11):
  // their tilt is the force. Last, so older recordings read it false.
  'pad',
  // The strafe (23/11): Z and C (LB and RB) held, and the strafe hold
  // (Space, touch).
  'strafeLeft',
  'strafeRight',
  'strafeHold',
]);

// Held stick axes in -1..1 (screen axes, y down): left stick move, right
// stick aim. Stored after the mask as integers.
export const INPUT_ANALOG_FIELDS = Object.freeze([
  'moveX',
  'moveY',
  'aimX',
  'aimY',
]);
/** Analog steps per unit: values are multiples of 1 / ANALOG_RESOLUTION. */
const ANALOG_RESOLUTION = 100;

function quantizeAxis(value) {
  const clamped = Math.max(-1, Math.min(1, Number(value) || 0));
  // `|| 0` folds -0 into 0.
  return Math.round(clamped * ANALOG_RESOLUTION) || 0;
}

function analogFrom(frame, ints) {
  INPUT_ANALOG_FIELDS.forEach((field, index) => {
    frame[field] = (ints[index] || 0) / ANALOG_RESOLUTION;
  });
}

export function createInputFrame(values = {}) {
  const frame = {};
  for (const field of INPUT_FRAME_FIELDS) {
    frame[field] = Boolean(values[field]);
  }
  analogFrom(
    frame,
    INPUT_ANALOG_FIELDS.map((field) => quantizeAxis(values[field]))
  );
  return Object.seal(frame);
}

/** The frame's sticks as stored integers; empty when all are centred. */
function encodeAnalog(frame) {
  const ints = INPUT_ANALOG_FIELDS.map((field) => quantizeAxis(frame?.[field]));
  return ints.some((value) => value !== 0) ? ints : [];
}

export function encodeInputFrame(frame) {
  let mask = 0;
  INPUT_FRAME_FIELDS.forEach((field, bit) => {
    if (frame?.[field]) mask |= 1 << bit;
  });
  return mask;
}

export function decodeInputFrame(mask, analog = []) {
  const frame = {};
  INPUT_FRAME_FIELDS.forEach((field, bit) => {
    frame[field] = (mask & (1 << bit)) !== 0;
  });
  analogFrom(frame, analog);
  return Object.seal(frame);
}

/**
 * Records a run. `record(step, frame)` must be called with increasing steps,
 * starting at 0 for the first simulated step of the run. `mode` is 'normal',
 * 'daily' or 'bossRush'; `date` is the Daily Field's UTC day ('YYYY-MM-DD'),
 * which its seed is drawn from, and null on any other run. `sector` is a
 * sector run's sector id (a 'normal' run), null on any other. `hangar` is the run's
 * start-of-run Hangar setup (JSON-safe HangarService modifiers). `build` is
 * the build a sector run carried in (DeathSnapshot.captureBuild), null on
 * any other. `field` is the run's field (src/core/field.js), null on today's.
 */
export function createRecorder({
  seed,
  hull = null,
  difficulty = 'veteran',
  mode = 'normal',
  date = null,
  sector = null,
  hangar = null,
  build = null,
  field = null,
  stick = 'medium',
  version = REPLAY_VERSION,
}) {
  const inputs = [];
  const upgrades = [];
  const events = [];
  const sticks = [[0, stick]];
  // Copied now: the file keeps the build as the run started with it.
  const carried = build === null ? null : JSON.parse(JSON.stringify(build));
  let lastKey = null;
  let steps = 0;

  return {
    record(step, frame) {
      // [step, mask] or, with a stick off centre, [step, mask, ...analog].
      const entry = [step, encodeInputFrame(frame), ...encodeAnalog(frame)];
      const key = entry.slice(1).join();
      if (key !== lastKey) {
        inputs.push(entry);
        lastKey = key;
      }
      steps = Math.max(steps, step + 1);
    },
    /** Stick Sensitivity from `step` on (a change from the pause). */
    recordStick(step, value) {
      if (value !== sticks[sticks.length - 1][1]) sticks.push([step, value]);
    },
    /** Level-up pick, applied after `step` steps of the run. */
    recordUpgrade(step, upgradeId) {
      upgrades.push([step, upgradeId]);
    },
    /** Level-up screen reroll, before the pick. */
    recordReroll(step) {
      upgrades.push([step, { type: 'reroll' }]);
    },
    /** Level-up screen banish of `upgradeId`, before the pick. */
    recordBanish(step, upgradeId) {
      upgrades.push([step, { type: 'banish', id: upgradeId }]);
    },
    /** Level-up screen hold of `upgradeId`, before the pick. */
    recordHold(step, upgradeId) {
      upgrades.push([step, { type: 'hold', id: upgradeId }]);
    },
    /**
     * A hand-over of the run after `step` steps (REPLAY_EVENTS): 'retry',
     * the ship back from its death at `step` (the steps the field played on
     * under the end screen are not the run's: the Retry rewinds them);
     * 'continue', the victory's Continue pressed with `step` steps run;
     * 'equip', the head start's "Equip for me" (its picks are not recorded:
     * a replay makes them the same way).
     */
    recordEvent(step, type) {
      events.push([step, type]);
    },
    get steps() {
      return steps;
    },
    toJSON() {
      return {
        version,
        seed,
        hull,
        difficulty,
        mode,
        date,
        sector,
        hangar,
        build: carried === null ? null : JSON.parse(JSON.stringify(carried)),
        stick: sticks.map((entry) => [...entry]),
        steps,
        inputs: inputs.map((entry) => [...entry]),
        upgrades: upgrades.map(([step, entry]) => [
          step,
          typeof entry === 'string' ? entry : { ...entry },
        ]),
        events: events.map((entry) => [...entry]),
        ...(field === null ? {} : { field: { ...field } }),
      };
    },
  };
}

/** Plays back a recording produced by `createRecorder().toJSON()`. */
export function createPlayer(recording) {
  const { inputs, upgrades, steps, stick } = recording;
  const events = recording.events ?? [];
  let cursor = 0;
  let nextUpgrade = 0;
  let nextEvent = 0;

  return {
    recording,
    steps,
    /** Input for `step`, or null once the recording has ended. */
    frameAt(step) {
      if (step < 0 || step >= steps || inputs.length === 0) {
        return null;
      }
      // Steps are read in order during playback; rewind only if asked back.
      if (inputs[cursor][0] > step) cursor = 0;
      while (cursor + 1 < inputs.length && inputs[cursor + 1][0] <= step) {
        cursor += 1;
      }
      const [, mask, ...analog] = inputs[cursor];
      return decodeInputFrame(mask, analog);
    },
    /**
     * Next recorded level-up action, in order; null when none are left. A
     * pick is `{ step, upgradeId }`; a reroll `{ step, action: 'reroll' }`; a
     * banish or a hold `{ step, action: 'banish' | 'hold', upgradeId }`.
     */
    takeUpgrade() {
      const action = this.peekUpgrade();
      if (action) nextUpgrade += 1;
      return action;
    },
    /** The next recorded level-up action, left in line; null when none are left. */
    peekUpgrade() {
      if (nextUpgrade >= upgrades.length) return null;
      const [step, entry] = upgrades[nextUpgrade];
      if (typeof entry === 'string') {
        return { step, upgradeId: entry };
      }
      return entry.type === 'reroll'
        ? { step, action: 'reroll' }
        : { step, action: entry.type, upgradeId: entry.id };
    },
    /** The next recorded hand-over, `{ step, type }`, or null; left in line. */
    peekEvent() {
      if (nextEvent >= events.length) return null;
      const [step, type] = events[nextEvent];
      return { step, type };
    },
    /** The next recorded hand-over, taken out of line, or null. */
    takeEvent() {
      const event = this.peekEvent();
      if (event) nextEvent += 1;
      return event;
    },
    /** The Stick Sensitivity flown at `step`. */
    stickAt(step) {
      return stick.findLast(([from]) => from <= step)[1];
    },
  };
}

export function serialize(recording) {
  return JSON.stringify(recording);
}

const fail = (what) => {
  throw new Error(`[replay] Invalid recording: ${what}`);
};

const isStep = (value) => Number.isInteger(value) && value >= 0;
const isText = (value) => typeof value === 'string' && value.length > 0;
const isObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** Longest run a recording may claim: 12 hours at 60 steps a second. */
const REPLAY_MAX_STEPS = 12 * 60 * 60 * 60;
export const REPLAY_MODES = Object.freeze(['normal', 'daily', 'bossRush']);
// The values of the Stick Sensitivity setting (settingsSchema.js).
const REPLAY_STICK_VALUES = Object.freeze(['low', 'medium', 'high']);
const DAILY_DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

function checkInputs(inputs) {
  let last = -1;
  inputs.forEach((entry, index) => {
    // [step, mask] or [step, mask, ...analog].
    const analog = Array.isArray(entry) ? entry.slice(2) : null;
    const wellFormed =
      analog &&
      isStep(entry[0]) &&
      entry[0] > last &&
      isStep(entry[1]) &&
      (analog.length === 0 ||
        (analog.length === INPUT_ANALOG_FIELDS.length &&
          analog.every(
            (value) =>
              Number.isInteger(value) && Math.abs(value) <= ANALOG_RESOLUTION
          )));
    if (!wellFormed) fail(`input ${index}`);
    last = entry[0];
  });
}

function checkStick(stick) {
  const wellFormed =
    Array.isArray(stick) &&
    stick.length > 0 &&
    stick.every(
      (entry, index) =>
        Array.isArray(entry) &&
        entry.length === 2 &&
        isStep(entry[0]) &&
        REPLAY_STICK_VALUES.includes(entry[1]) &&
        (index === 0 ? entry[0] === 0 : entry[0] >= stick[index - 1][0])
    );
  if (!wellFormed) fail('stick');
}

function checkUpgrades(upgrades) {
  const wellFormed =
    Array.isArray(upgrades) &&
    upgrades.every((item) => {
      if (!Array.isArray(item) || item.length !== 2 || !isStep(item[0])) {
        return false;
      }
      const entry = item[1];
      if (isText(entry)) return true;
      if (!isObject(entry)) return false;
      if (entry.type === 'reroll') return true;
      return (
        (entry.type === 'banish' || entry.type === 'hold') && isText(entry.id)
      );
    });
  if (!wellFormed) fail('upgrades');
}

// A run's Hangar setup (HangarService.getRunSetup): every key it writes and
// no other, its numbers within what owning every item can give, with room to
// spare (tests/core/replay.test.js checks that room against the items). A
// link must not fly a ship with a hull of 100,000 or a magnet of 4,400 px.
const isMultiplier = (value) =>
  Number.isFinite(value) && value >= 0.25 && value <= 4;
const isCount = (value) => Number.isInteger(value) && value >= 0 && value <= 20;
const isTextList = (value) =>
  Array.isArray(value) && value.every((item) => isText(item));
const HANGAR_FIELDS = {
  hullMultiplier: isMultiplier,
  dashCooldownMultiplier: isMultiplier,
  pickupRadiusMultiplier: isMultiplier,
  extraRerolls: isCount,
  extraRetries: isCount,
  extraBanishes: isCount,
  holds: isCount,
  openCards: isTextList,
  sealed: isTextList,
  startingCard: (value) => value === null || isText(value),
};

// Every key of `fields` and no other, each valid.
const hasFields = (value, fields) =>
  isObject(value) &&
  Object.keys(value).length === Object.keys(fields).length &&
  Object.entries(fields).every(
    ([key, valid]) => key in value && valid(value[key])
  );

function checkHangar(hangar) {
  if (!hasFields(hangar, HANGAR_FIELDS)) fail('hangar');
}

/** The hand-overs a recording may hold (createRecorder's recordEvent). */
const REPLAY_EVENTS = Object.freeze(['retry', 'continue', 'equip']);

// In step order, none past the end, one Continue at most (a won run goes on
// once) and one Equip for me (a run has one head start).
function checkEvents(events, steps) {
  const wellFormed =
    Array.isArray(events) &&
    events.every(
      (entry, index) =>
        Array.isArray(entry) &&
        entry.length === 2 &&
        isStep(entry[0]) &&
        entry[0] <= steps &&
        (index === 0 || entry[0] > events[index - 1][0]) &&
        REPLAY_EVENTS.includes(entry[1])
    ) &&
    ['continue', 'equip'].every(
      (once) => events.filter(([, type]) => type === once).length <= 1
    );
  if (!wellFormed) fail('events');
}

// A carried build (DeathSnapshot.captureBuild: ProgressionSystem.serialize,
// the hull's max): every key it writes and no other, its numbers within what
// a run can reach, with room to spare. `cardRanks` (card id -> its ranks),
// when given, also holds every card to the game's own cards and ranks.
const isWhole = (max) => (value) =>
  Number.isInteger(value) && value >= 0 && value <= max;
const isAmount = (min, max) => (value) =>
  Number.isFinite(value) && value >= min && value <= max;
const isUniqueTextList = (value) =>
  isTextList(value) && new Set(value).size === value.length;
const BUILD_LEVEL_MAX = 1000;
const COMBO_FIELDS = {
  comboCount: isWhole(1e6),
  comboTimer: isAmount(0, 60),
  comboTimeout: isAmount(0, 60),
  comboMultiplier: isAmount(1, 100),
};
const progressionFields = (cardRanks) => {
  const isCard = (id) => isText(id) && (!cardRanks || cardRanks.has(id));
  const isRank = (id, rank) =>
    Number.isInteger(rank) &&
    rank >= 1 &&
    rank <= (cardRanks ? cardRanks.get(id) : 20);
  return {
    level: (value) =>
      Number.isInteger(value) && value >= 1 && value <= BUILD_LEVEL_MAX,
    experience: isAmount(0, 1e9),
    experienceToNext: (value) =>
      Number.isFinite(value) && value > 0 && value <= 1e9,
    totalExperience: isAmount(0, 1e12),
    appliedUpgrades: (value) =>
      Array.isArray(value) &&
      value.every(
        (entry) =>
          Array.isArray(entry) &&
          entry.length === 2 &&
          isCard(entry[0]) &&
          isRank(entry[0], entry[1])
      ) &&
      new Set(value.map(([id]) => id)).size === value.length,
    rerollsLeft: isWhole(99),
    banishesLeft: isWhole(99),
    holdsLeft: isWhole(99),
    heldCard: (value) =>
      value === null ||
      hasFields(value, {
        id: isCard,
        level: (level) =>
          Number.isInteger(level) && level >= 1 && level <= BUILD_LEVEL_MAX,
      }),
    banishedUpgrades: (value) => isUniqueTextList(value) && value.every(isCard),
    owed: (value) =>
      Array.isArray(value) &&
      value.length <= BUILD_LEVEL_MAX &&
      value.every(
        (level) =>
          Number.isInteger(level) && level >= 1 && level <= BUILD_LEVEL_MAX
      ),
    comboState: (value) => hasFields(value, COMBO_FIELDS),
  };
};

// A run's field: its size in whole units, with room to spare over any
// stage, and one of the two kinds of edge (src/core/field.js).
const REPLAY_FIELD_EDGES = Object.freeze(['wrap', 'walls']);
const FIELD_FIELDS = {
  width: (value) => Number.isInteger(value) && value >= 1 && value <= 1e5,
  height: (value) => Number.isInteger(value) && value >= 1 && value <= 1e5,
  edges: (value) => REPLAY_FIELD_EDGES.includes(value),
};

/** Checks a carried build; throws as a bad recording does. */
function checkBuild(build, cardRanks = null) {
  const fields = {
    progression: (value) => hasFields(value, progressionFields(cardRanks)),
    // A hull's whole: 100 a hull, times its Hangar plating and its cards.
    maxHealth: isAmount(1, 5000),
    upgrades: (value) => value === null || isTextList(value),
    // The hull it had and the retries left.
    health: isAmount(0, 5000),
    retries: isWhole(99),
  };
  if (!hasFields(build, fields)) fail('build');
}

/**
 * Parses and checks a recording: anything the player could not read throws.
 * `cardRanks` (card id -> its ranks): see checkBuild.
 */
export function deserialize(text, { cardRanks = null } = {}) {
  const data = typeof text === 'string' ? JSON.parse(text) : text;
  if (!data || data?.version !== REPLAY_VERSION) {
    throw new Error(
      `[replay] Unsupported recording version ${data?.version} (expected ${REPLAY_VERSION})`
    );
  }
  if (!Array.isArray(data.inputs) || !Number.isInteger(data.steps)) {
    throw new Error('[replay] Recording is missing inputs or steps');
  }
  if (data.steps < 0 || data.steps > REPLAY_MAX_STEPS) fail('steps');
  checkInputs(data.inputs);
  // Before the setting (21/11) every pad run flew Medium.
  const stick = data.stick ?? [[0, 'medium']];
  checkStick(stick);
  const upgrades = data.upgrades ?? [];
  checkUpgrades(upgrades);
  if (!REPLAY_MODES.includes(data.mode)) fail('mode');
  const date = data.date ?? null;
  if (
    data.mode === 'daily'
      ? !DAILY_DATE.test(date)
      : date !== null && typeof date !== 'string'
  ) {
    fail('date');
  }
  const seedIsValid =
    typeof data.seed === 'number'
      ? Number.isFinite(data.seed)
      : isText(data.seed);
  if (!seedIsValid) fail('seed');
  const hull = data.hull ?? null;
  if (hull !== null && !isText(hull)) fail('hull');
  if (!isText(data.difficulty)) fail('difficulty');
  const sector = data.sector ?? null;
  if (sector !== null && !isText(sector)) fail('sector');
  const hangar = data.hangar ?? null;
  if (hangar !== null) checkHangar(hangar);
  // Only a sector run carries a build in.
  const build = data.build ?? null;
  if (build !== null) {
    if (sector === null) fail('build');
    checkBuild(build, cardRanks);
  }
  const events = data.events ?? [];
  checkEvents(events, data.steps);
  const field = data.field ?? null;
  if (field !== null && !hasFields(field, FIELD_FIELDS)) fail('field');
  return {
    version: data.version,
    seed: data.seed,
    hull,
    difficulty: data.difficulty,
    mode: data.mode,
    date,
    sector,
    hangar,
    build,
    stick,
    steps: data.steps,
    inputs: data.inputs,
    upgrades,
    events,
    ...(field === null ? {} : { field }),
  };
}
