// src/modules/SettingsSystem.js

import SETTINGS_SCHEMA, {
  deriveVisualPreferences,
} from '../data/settingsSchema.js';
import { debugLog } from '../core/debugLogging.js';
import { clamp } from '../utils/mathHelpers.js';
import { loadJSON, saveJSON } from '../core/storage.js';
import {
  normalizeDependencies,
  resolveEventBus,
} from '../core/serviceUtils.js';
import { asArray } from './upgradeCatalog.js';
import { PAD_BINDINGS_1810 } from '../data/constants/gamepad.js';

const VISUAL_CATEGORIES = new Set([
  'accessibility',
  'video',
  'graphics',
  'gameplay',
]);

const STORAGE_KEY = 'astro:settings:v1';
// Written with every save (9/12, the bumpers' layout): a save that has it
// skips the migrations of applyStoredValues.
const SAVE_VERSION = 1;
// Gamepad defaults before the 18/10 table (src/data/constants/gamepad.js).
const PRE_1810_PAD_BINDINGS = {
  activateShield: ['button:2', 'button:4'],
  dash: ['button:5'],
  toggleSpreadMode: [],
  toggleAimMode: [],
};
// The shield's pad default before the strafe (23/11): LB, now the strafe hold.
const PRE_STRAFE_SHIELD = ['button:4'];
const STRAFE_ACTIONS = ['strafeLeft', 'strafeRight', 'strafeHold'];
// The pad's hold and dash before the bumpers strafed (9/12): LB and RB.
const PRE_SHOULDERS_PAD = { strafeHold: ['button:4'], dash: ['button:5'] };
// Read only off the run: may share a key with a flight action.
const MENU_ACTIONS = ['confirm'];

function deepClone(value) {
  if (value === undefined) {
    return undefined;
  }
  try {
    return JSON.parse(JSON.stringify(value));
  } catch (error) {
    console.warn('[SettingsSystem] Failed to clone value:', error);
    return value;
  }
}

class SettingsSystem {
  constructor(dependencies = {}) {
    this.dependencies = normalizeDependencies(dependencies);
    this.schema = Array.isArray(SETTINGS_SCHEMA) ? SETTINGS_SCHEMA : [];
    this.storageKey = STORAGE_KEY;
    this.defaults = this.buildDefaultState();
    this.values = deepClone(this.defaults);
    this.subscribers = new Set();
    this.eventBus = resolveEventBus(this.dependencies);

    this.applyStoredValues();
    this.setupEventListeners();
    this.broadcastInitialCategories();

    debugLog('[SettingsSystem] Initialized');
  }

  getEventBus() {
    const eventBus = this.eventBus || resolveEventBus(this.dependencies);
    if (eventBus && this.eventBus !== eventBus) {
      this.eventBus = eventBus;
    }
    return eventBus;
  }

  setupEventListeners() {
    const eventBus = this.getEventBus();
    if (!eventBus?.on) {
      return;
    }

    eventBus.on('settings-update-requested', (payload = {}) => {
      const { category, key, value, source } = payload;
      if (!category || !key) {
        return;
      }
      this.setSetting(category, key, value, { source: source ?? 'event' });
    });

    eventBus.on('settings-reset-requested', (payload = {}) => {
      const { category, key, scope = 'category', source } = payload;
      if (key && category) {
        this.resetSetting(category, key, { source: source ?? 'event' });
        return;
      }

      if (category) {
        this.resetCategory(category, { source: source ?? 'event' });
        return;
      }

      if (scope === 'all') {
        this.resetAll({ source: source ?? 'event' });
      }
    });
  }

  buildDefaultState() {
    const state = {};
    this.schema.forEach((category) => {
      if (!category?.id || !Array.isArray(category.fields)) {
        return;
      }

      state[category.id] = {};
      category.fields.forEach((field) => {
        state[category.id][field.key] = deepClone(
          field.default !== undefined
            ? field.default
            : this.getFallbackDefault(field.type)
        );
      });
    });

    return state;
  }

  getFallbackDefault(type) {
    switch (type) {
      case 'toggle':
        return false;
      case 'range':
        return 0;
      case 'binding':
        return { keyboard: [], gamepad: [] };
      default:
        return null;
    }
  }

  applyStoredValues() {
    const stored = this.loadFromStorage();
    if (!stored) {
      return;
    }

    Object.entries(stored).forEach(([categoryId, categoryValues]) => {
      if (!this.values[categoryId] || typeof categoryValues !== 'object') {
        return;
      }

      Object.entries(categoryValues).forEach(([key, value]) => {
        if (!(key in this.values[categoryId])) {
          return;
        }

        const field = this.findField(categoryId, key);
        if (!field) {
          return;
        }

        this.values[categoryId][key] = this.normalizeValue(field, value);
      });
    });

    // A save written with its version is the player's as it stands: the
    // steps below only bring a save from before it up to date (a deliberate
    // hold on LB and dash on RB looks like the old pad defaults).
    if (stored.version) {
      return;
    }
    this.migrateShiftFromShieldToDash(stored.controls);
    this.migratePadBindings(stored.controls);
    this.migrateTwoStickPad(stored.controls);
    this.migrateStrafe(stored.controls);
    this.migrateShoulders(stored.controls);
  }

  // Before 9/12 the pad held the strafe on LB and dashed on RB, its strafe
  // left and right unbound; now LB and RB strafe and RT dashes (Felipe: "tem
  // que ser uma coisa só"). A save from then (no pad button on either strafe
  // side) gives up a hold and a dash still on those old defaults (the dash
  // only if no other action holds RT), and each empty side takes its bumper
  // unless another action holds it: a button the player chose stays his. All
  // or nothing: unless both sides end with a button and the dash keeps one
  // (when it had one), the pad stays exactly as saved, his hold strafing
  // with the stick as before: no half layout.
  migrateShoulders(storedControls) {
    if (
      !storedControls ||
      storedControls.strafeLeft?.gamepad?.length ||
      storedControls.strafeRight?.gamepad?.length
    ) {
      return;
    }
    const controls = this.values.controls;
    const saved = Object.entries(controls)
      .filter(([, binding]) => Array.isArray(binding?.gamepad))
      .map(([action, binding]) => [action, [...binding.gamepad]]);
    const onPad = (action) => controls[action].gamepad.length > 0;
    const dashHad = onPad('dash');
    const defaultOf = (action) =>
      this.findField('controls', action).default.gamepad;
    // The hold first, so its LB is free for strafe left.
    Object.entries(PRE_SHOULDERS_PAD).forEach(([action, old]) => {
      const binding = controls[action];
      if (JSON.stringify(binding.gamepad) !== JSON.stringify(old)) return;
      const taken = this.heldByOthers(action, 'gamepad');
      const now = defaultOf(action);
      if (!now.some((button) => taken.includes(button))) {
        binding.gamepad = [...now];
      }
    });
    ['strafeLeft', 'strafeRight'].forEach((action) => {
      if (onPad(action)) return;
      const taken = this.heldByOthers(action, 'gamepad');
      controls[action].gamepad = defaultOf(action).filter(
        (button) => !taken.includes(button)
      );
    });
    const whole =
      onPad('strafeLeft') &&
      onPad('strafeRight') &&
      (!dashHad || onPad('dash'));
    if (!whole) {
      saved.forEach(([action, gamepad]) => {
        controls[action].gamepad = gamepad;
      });
    }
  }

  // Before 23/11 the pad raised the shield on LB, which now holds the strafe
  // (Z and C on the keys, Space held). A save from then (no strafe binding)
  // moves a shield still on LB to LT, unless another action already holds LT
  // (then it stays on LB). A strafe binding the save leaves empty on the keys
  // (none at all, or the hold from before Space held it) takes its default
  // without any key another action holds, so none does two things in flight;
  // the menus' confirm may share it (Space confirms there). One the player
  // set stays as it is. The pad's strafe buttons are migrateShoulders' (all
  // or nothing): a bumper given to one side here made a half layout.
  migrateStrafe(storedControls) {
    if (!storedControls) {
      return;
    }
    const controls = this.values.controls;
    if (!storedControls.strafeHold) {
      const shield = controls.activateShield;
      const lt = this.findField('controls', 'activateShield').default.gamepad;
      const othersOnPad = this.heldByOthers('activateShield', 'gamepad');
      if (
        JSON.stringify(shield.gamepad) === JSON.stringify(PRE_STRAFE_SHIELD) &&
        !lt.some((button) => othersOnPad.includes(button))
      ) {
        shield.gamepad = [...lt];
      }
    }
    STRAFE_ACTIONS.forEach((action) => {
      if (storedControls[action]?.keyboard?.length) return;
      const taken = this.heldByOthers(action, 'keyboard');
      controls[action].keyboard = this.findField(
        'controls',
        action
      ).default.keyboard.filter((input) => !taken.includes(input));
    });
  }

  // The actions that may not share a key or button with this one: in flight
  // no key does two things, while a menu action (confirm, read only off the
  // run) shares freely (Space confirms in the menus and holds the strafe).
  rivalsOf(action) {
    if (MENU_ACTIONS.includes(action)) return [];
    return Object.keys(this.values.controls).filter(
      (key) => key !== action && !MENU_ACTIONS.includes(key)
    );
  }

  heldByOthers(action, device) {
    return this.rivalsOf(action).flatMap(
      (key) => this.values.controls[key]?.[device] ?? []
    );
  }

  // A key or button given to an action leaves its rivals (the owner, 24/11:
  // the one that had it loses it, no dialog, no swap), even if one is left
  // with none.
  releaseFromRivals(action, binding) {
    this.rivalsOf(action).forEach((key) => {
      const rival = this.values.controls[key];
      ['keyboard', 'gamepad'].forEach((device) => {
        if (!Array.isArray(rival?.[device])) return;
        rival[device] = rival[device].filter(
          (input) => !binding[device]?.includes(input)
        );
      });
    });
  }

  // Before 20/11 the left stick turned and thrust through bindings, with the
  // shield on LT and the dash on RT. An action still on that default takes
  // the two-stick table; a remapped one keeps its pick.
  migrateTwoStickPad(storedControls) {
    if (!storedControls) return;
    Object.entries(PAD_BINDINGS_1810).forEach(([action, old]) => {
      const binding = this.values.controls[action];
      if (binding && JSON.stringify(binding.gamepad) === JSON.stringify(old)) {
        binding.gamepad = [
          ...this.findField('controls', action).default.gamepad,
        ];
      }
    });
  }

  // Before 18/10 the pad raised the shield on X/LB and dashed on RB, with no
  // spread/aim buttons. A save from then (no `vibration` key) that still holds
  // those defaults takes the current table; a remapped action keeps its pick.
  migratePadBindings(storedControls) {
    if (!storedControls || 'vibration' in storedControls) {
      return;
    }
    Object.entries(PRE_1810_PAD_BINDINGS).forEach(([action, old]) => {
      const binding = this.values.controls[action];
      if (binding && JSON.stringify(binding.gamepad) === JSON.stringify(old)) {
        binding.gamepad = [
          ...this.findField('controls', action).default.gamepad,
        ];
      }
    });
  }

  // Before 17/10 Shift raised the shield; it is the dash now. A save from
  // then has no dash binding, so Shift leaves the shield (the dash default
  // has it). Once the save holds a dash binding this is a no-op.
  migrateShiftFromShieldToDash(storedControls) {
    if (!storedControls || storedControls.dash) {
      return;
    }
    const shield = this.values.controls.activateShield;
    const kept = shield.keyboard.filter(
      (code) => !code.toLowerCase().startsWith('shift')
    );
    if (kept.length === shield.keyboard.length) {
      return;
    }
    shield.keyboard = kept.length > 0 ? kept : ['KeyE'];
  }

  loadFromStorage() {
    return loadJSON(this.storageKey);
  }

  persist() {
    saveJSON(this.storageKey, { ...this.values, version: SAVE_VERSION });
  }

  findField(categoryId, key) {
    const category = this.schema.find((entry) => entry.id === categoryId);
    if (!category) {
      return null;
    }

    return category.fields?.find((field) => field.key === key) || null;
  }

  normalizeValue(field, rawValue) {
    switch (field.type) {
      case 'toggle':
        return Boolean(rawValue);
      case 'range': {
        const min = Number.isFinite(field.min) ? field.min : 0;
        const max = Number.isFinite(field.max) ? field.max : 1;
        const step = Number.isFinite(field.step) ? field.step : null;
        const numeric = Number(rawValue);
        let clamped = clamp(numeric, min, max);
        if (step && Number.isFinite(step) && step > 0) {
          const steps = Math.round((clamped - min) / step);
          clamped = min + steps * step;
          clamped = clamp(clamped, min, max);
        }
        return clamped;
      }
      case 'binding':
        return this.normalizeBindingValue(field, rawValue);
      case 'select': {
        const options = asArray(field.options);
        if (options.length === 0) {
          return rawValue ?? field.default ?? null;
        }
        return options.includes(rawValue) ? rawValue : options[0];
      }
      default:
        return rawValue ?? field.default ?? null;
    }
  }

  normalizeBindingValue(field, rawValue) {
    const defaultValue =
      field.default && typeof field.default === 'object'
        ? field.default
        : { keyboard: [], gamepad: [] };

    const devices = Array.isArray(field.devices)
      ? field.devices
      : Object.keys(defaultValue);

    if (devices.length === 0) {
      devices.push('keyboard');
    }

    const normalized = {};

    devices.forEach((device) => {
      const maxBindings = Math.max(
        1,
        Number(field.metadata?.[device]?.max) ||
          asArray(defaultValue[device]).length ||
          2
      );
      const rawList =
        rawValue &&
        typeof rawValue === 'object' &&
        Array.isArray(rawValue[device])
          ? rawValue[device]
          : asArray(defaultValue[device]);

      const seen = new Set();
      const cleaned = [];

      rawList.forEach((entry) => {
        if (typeof entry !== 'string') {
          return;
        }

        const trimmed = entry.trim();
        if (!trimmed) {
          return;
        }

        const canonical = trimmed.toLowerCase();
        if (seen.has(canonical)) {
          return;
        }

        seen.add(canonical);
        cleaned.push(trimmed);
      });

      normalized[device] = cleaned.slice(0, maxBindings);
    });

    return normalized;
  }

  setSetting(categoryId, key, rawValue, options = {}) {
    if (!this.values[categoryId]) {
      console.warn(`[SettingsSystem] Unknown category: ${categoryId}`);
      return null;
    }

    if (!(key in this.values[categoryId])) {
      console.warn(
        `[SettingsSystem] Unknown setting '${key}' in category '${categoryId}'`
      );
      return null;
    }

    const field = this.findField(categoryId, key);
    if (!field) {
      console.warn(
        `[SettingsSystem] Schema field not found for ${categoryId}.${key}`
      );
      return null;
    }

    const normalized = this.normalizeValue(field, rawValue);
    const previous = this.values[categoryId][key];

    if (this.areValuesEqual(previous, normalized)) {
      return normalized;
    }

    this.values[categoryId][key] = normalized;
    if (field.type === 'binding') {
      this.releaseFromRivals(key, normalized);
    }
    if (!options.skipPersist) {
      this.persist();
    }

    this.emitChange({
      category: categoryId,
      key,
      value: deepClone(normalized),
      previous: deepClone(previous),
      source: options.source || 'direct',
      field,
      type: 'update',
    });

    return normalized;
  }

  areValuesEqual(a, b) {
    return JSON.stringify(a) === JSON.stringify(b);
  }

  getSetting(categoryId, key) {
    if (!this.values[categoryId]) {
      return undefined;
    }
    return deepClone(this.values[categoryId][key]);
  }

  getCategoryValues(categoryId) {
    if (!this.values[categoryId]) {
      return null;
    }
    return deepClone(this.values[categoryId]);
  }

  getSchema() {
    return this.schema.map((category) => ({
      id: category.id,
      label: category.label,
      description: category.description,
      fields: category.fields.map((field) => ({ ...field })),
    }));
  }

  resetSetting(categoryId, key, options = {}) {
    if (!this.defaults[categoryId] || !(key in this.defaults[categoryId])) {
      return;
    }

    const defaultValue = deepClone(this.defaults[categoryId][key]);
    this.setSetting(categoryId, key, defaultValue, {
      ...options,
      source: options.source || 'reset',
    });
  }

  resetCategory(categoryId, options = {}) {
    if (!this.defaults[categoryId]) {
      return;
    }

    Object.keys(this.defaults[categoryId]).forEach((key) => {
      if (this.findField(categoryId, key)?.keepOnReset) {
        return;
      }
      this.setSetting(categoryId, key, this.defaults[categoryId][key], {
        ...options,
        skipPersist: true,
        source: options.source || 'reset',
      });
    });

    this.persist();

    this.emitChange({
      category: categoryId,
      key: null,
      value: this.getCategoryValues(categoryId),
      previous: null,
      source: options.source || 'reset',
      type: 'reset-category',
    });
  }

  resetAll(options = {}) {
    // Fields marked keepOnReset hold the player's own things (saved HUD
    // layouts): a reset keeps them.
    Object.keys(this.defaults).forEach((categoryId) => {
      const kept = Object.fromEntries(
        Object.entries(this.values[categoryId]).filter(
          ([key]) => this.findField(categoryId, key)?.keepOnReset
        )
      );
      this.values[categoryId] = {
        ...deepClone(this.defaults[categoryId]),
        ...kept,
      };
    });

    this.persist();

    this.emitChange({
      category: null,
      key: null,
      value: this.getSnapshot(),
      previous: null,
      source: options.source || 'reset',
      type: 'reset-all',
    });

    this.broadcastInitialCategories();
  }

  getSnapshot() {
    return deepClone(this.values);
  }

  subscribe(callback, options = {}) {
    if (typeof callback !== 'function') {
      return () => {};
    }

    this.subscribers.add(callback);

    if (options.immediate) {
      callback({
        category: null,
        key: null,
        value: this.getSnapshot(),
        previous: null,
        type: 'snapshot',
        source: 'subscribe',
      });
    }

    return () => {
      this.subscribers.delete(callback);
    };
  }

  emitChange(change) {
    this.subscribers.forEach((callback) => {
      try {
        callback(change);
      } catch (error) {
        console.error('[SettingsSystem] Subscriber error:', error);
      }
    });

    const eventBus = this.getEventBus();
    if (!eventBus?.emit) {
      return;
    }

    eventBus.emit('settings-changed', change);

    // Every category, as at startup (broadcastInitialCategories): gameplay and
    // graphics edits mid-run used to wait for the next page load.
    if (change.category) {
      eventBus.emit(`settings-${change.category}-changed`, {
        values: this.getCategoryValues(change.category),
        change,
      });
    }

    if (VISUAL_CATEGORIES.has(change.category) || change.type === 'reset-all') {
      eventBus.emit('settings-visual-changed', {
        values: this.getVisualPreferences(),
        change,
      });
    }
  }

  broadcastInitialCategories() {
    const eventBus = this.getEventBus();
    if (!eventBus?.emit) {
      return;
    }

    [
      'audio',
      'controls',
      'accessibility',
      'video',
      'gameplay',
      'graphics',
    ].forEach((categoryId) => {
      const values = this.getCategoryValues(categoryId);
      if (!values) {
        return;
      }

      eventBus.emit(`settings-${categoryId}-changed`, {
        values,
        change: {
          category: categoryId,
          key: null,
          value: values,
          type: 'init',
          source: 'init',
        },
      });
    });

    eventBus.emit('settings-visual-changed', {
      values: this.getVisualPreferences(),
      change: {
        category: null,
        key: null,
        value: this.getVisualPreferences(),
        type: 'init',
        source: 'init',
      },
    });
  }

  getVisualPreferences() {
    const values = {
      accessibility: this.getCategoryValues('accessibility') || {},
      video: this.getCategoryValues('video') || {},
      graphics: this.getCategoryValues('graphics') || {},
      gameplay: this.getCategoryValues('gameplay') || {},
    };
    return { ...values, derived: deriveVisualPreferences(values) };
  }
}

export default SettingsSystem;
