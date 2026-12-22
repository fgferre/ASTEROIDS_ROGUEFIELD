import {
  PROGRESSION_INITIAL_LEVEL,
  PROGRESSION_INITIAL_XP_REQUIREMENT,
  PROGRESSION_COMBO_TIMEOUT,
  PROGRESSION_COMBO_MULTIPLIER_STEP,
  PROGRESSION_COMBO_MULTIPLIER_CAP,
  PROGRESSION_LEVEL_COST_STEP,
  PROGRESSION_LEVEL_COST_POWER,
  PROGRESSION_UPGRADE_ROLL_COUNT,
  LEVEL_UP_SCREEN_DELAY_SECONDS,
  LEVEL_UP_HOLD_AFTER_HERALD_SECONDS,
} from '../core/GameConstants.js';
import UpgradeSystem from './UpgradeSystem.js';
import { resolveService } from '../core/serviceUtils.js';
import {
  safeNumber,
  safeBoolean,
  deepClone,
  createFallbackHandler,
} from '../utils/StateManager.js';

class ProgressionSystem extends UpgradeSystem {
  constructor(dependencies = {}) {
    super(dependencies, {
      systemName: 'ProgressionSystem',
      serviceName: 'progression',
      randomForkLabels: {
        base: 'progression.base',
        selection: 'progression.selection',
        progression: 'progression.levels',
        rewards: 'progression.rewards',
      },
    });

    this._eventTopic = 'progression';
    this._upgradeEventTopic = 'upgrades';
    this._snapshotFallbackWarningIssued = false;
    this._handleSnapshotFallback = createFallbackHandler({
      systemName: 'ProgressionSystem',
      warningFlag: '_snapshotFallbackWarningIssued',
      onFallback: this.reset.bind(this),
    });
  }

  initialize() {
    super.initialize();

    const initialLevel = Number.isFinite(PROGRESSION_INITIAL_LEVEL)
      ? PROGRESSION_INITIAL_LEVEL
      : 1;
    this.level = Math.max(1, initialLevel);
    this.experience = 0;
    this.experienceToNext = this.levelCost(this.level);
    this.totalExperience = 0;
    this.pendingLevelUpScreens = [];
    this.levelUpScreenTimer = 0;
    this.heraldDeathTimer = 0;
    this.offersHeld = false;

    const comboTimeout = Number.isFinite(PROGRESSION_COMBO_TIMEOUT)
      ? Math.max(0, Number(PROGRESSION_COMBO_TIMEOUT))
      : 3;
    const comboStep = Number.isFinite(PROGRESSION_COMBO_MULTIPLIER_STEP)
      ? Math.max(0, Number(PROGRESSION_COMBO_MULTIPLIER_STEP))
      : 0.1;
    const comboCap = Number.isFinite(PROGRESSION_COMBO_MULTIPLIER_CAP)
      ? Math.max(1, Number(PROGRESSION_COMBO_MULTIPLIER_CAP))
      : 2;

    this.defaultComboTimeout = comboTimeout;
    this.defaultComboMultiplierStep = comboStep;
    this.defaultComboMultiplierCap = comboCap;
    this.currentCombo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.comboTimeout = comboTimeout;
    this.comboMultiplier = 1;
    this.comboMultiplierStep = comboStep;
    this.comboMultiplierCap = comboCap;
    this.xpGainMultiplier = 1;

    this.xpOrbsService = null;
    this.playerService = null;
    this.uiService = null;
    this.effectsService = null;

    this.refreshInjectedServices({ force: true });
  }

  refreshInjectedServices(options = {}) {
    const force =
      typeof options === 'boolean' ? options : Boolean(options.force);

    this.resolveCachedServices(
      {
        xpOrbsService: 'xp-orbs',
        playerService: 'player',
        uiService: 'ui',
        effectsService: 'effects',
      },
      { force }
    );
  }

  setupEventListeners() {
    super.setupEventListeners();

    this.registerEventListener('xp-orb-collected', (data) => {
      this.handleOrbCollected(data);
    });

    this.registerEventListener('enemy-destroyed', (data) => {
      this.handleEnemyDestroyed(data);
    });

    this.registerEventListener('progression-reset', () => {
      this.refreshInjectedServices({ force: true });
      this.resetCombo({
        reason: 'progression-reset',
        silent: true,
        force: true,
      });
    });

    this.registerEventListener('player-reset', () => {
      this.refreshInjectedServices({ force: true });
      this.resetCombo({ reason: 'player-reset', silent: true, force: true });
    });

    // A won run deals no cards: the choices wait for the next sector (the
    // carried build) or for the endless run to go on.
    this.registerEventListener('run-won', () => {
      this.offersHeld = true;
    });
    this.registerEventListener('run-continued', () => {
      this.offersHeld = false;
    });
    this.registerEventListener('game-started', () => {
      this.offersHeld = false;
    });

    // No pick screen opens over a Herald's death while it still plays.
    this.registerEventListener('herald-defeated', () => {
      this.heraldDeathTimer = Math.max(
        this.heraldDeathTimer,
        LEVEL_UP_HOLD_AFTER_HERALD_SECONDS
      );
    });

    this.registerEventListener('player-died', () => {
      this.resetCombo({ reason: 'player-died', silent: false, force: true });
      // Card choices still waiting are held, not dealt under the end screen:
      // the death snapshot keeps them for a Retry (serialize's `owed`).
      this.offersHeld = true;
    });
  }

  handleOrbCollected(data) {
    const amount = Number(data?.value);
    if (!Number.isFinite(amount) || amount <= 0) {
      return;
    }

    this.collectXP(amount);
  }

  handleEnemyDestroyed(data = {}) {
    if (!this.isPlayerResponsibleForEnemyDeath(data)) {
      return;
    }

    this.incrementCombo({
      enemy: data?.enemy || null,
      payload: data,
      reason: 'enemy-destroyed',
    });
  }

  isPlayerResponsibleForEnemyDeath(data = {}) {
    if (!data || typeof data !== 'object') {
      return false;
    }

    const extractCause = (payload) => {
      if (!payload || typeof payload !== 'object') {
        return '';
      }

      const directCause =
        typeof payload.cause === 'string' ? payload.cause : '';
      const reasonCause =
        typeof payload.reason === 'string' ? payload.reason : '';
      const sourceCause =
        typeof payload.source?.cause === 'string' ? payload.source.cause : '';

      return (directCause || reasonCause || sourceCause || '').toLowerCase();
    };

    const cause = extractCause(data);
    if (!cause) {
      return false;
    }

    if (cause === 'damage') {
      return true;
    }

    if (cause.startsWith('player-') || cause === 'player') {
      return true;
    }

    const source = data.source || null;
    if (source && typeof source === 'object') {
      const sourceType =
        typeof source.type === 'string' ? source.type.toLowerCase() : '';
      if (sourceType === 'player') {
        return true;
      }

      const sourceOwner =
        typeof source.owner === 'string' ? source.owner.toLowerCase() : '';
      if (sourceOwner === 'player') {
        return true;
      }
    }

    return false;
  }

  /**
   * The combo's window, s: the cards' `comboTimeout` (the Arc Synergy adds to
   * it) plus the flown hull's `trait.comboWindow` (the Interceptor's), read
   * from the hull each time so no run start, Retry or hull change adds it
   * twice or drops it.
   */
  comboWindow() {
    return (
      this.comboTimeout +
      (this.playerService.currentHull?.trait.comboWindow ?? 0)
    );
  }

  incrementCombo(context = {}) {
    this.currentCombo = Math.max(0, Math.floor(this.currentCombo)) + 1;
    this.maxCombo = Math.max(this.maxCombo, this.currentCombo);
    this.comboTimer = this.comboWindow();
    this.updateComboMultiplier();

    this.emitComboUpdated({
      reason: context.reason || 'combo-increment',
      enemy: context.enemy || null,
      payload: context.payload || null,
    });
  }

  updateComboMultiplier() {
    const step = Number.isFinite(this.comboMultiplierStep)
      ? Math.max(0, this.comboMultiplierStep)
      : 0.1;
    const cap = Number.isFinite(this.comboMultiplierCap)
      ? Math.max(1, this.comboMultiplierCap)
      : 2;

    const effectiveCombo = Math.max(0, Math.floor(this.currentCombo) - 1);
    const calculated = 1 + effectiveCombo * step;

    this.comboMultiplier = Math.min(cap, Math.max(1, calculated));
  }

  emitComboUpdated(extra = {}) {
    this.eventBus?.emit?.('combo-updated', {
      comboCount: this.currentCombo,
      multiplier: this.comboMultiplier,
      remainingTime: this.comboTimer,
      timeout: this.comboWindow(),
      ...extra,
    });
  }

  resetCombo(options = {}) {
    const {
      silent = false,
      reason = 'reset',
      force = false,
      emit = true,
    } = options;

    const previousCombo = Math.max(0, Math.floor(this.currentCombo));
    const previousMultiplier = Number.isFinite(this.comboMultiplier)
      ? Math.max(1, this.comboMultiplier)
      : 1;
    const hadCombo =
      previousCombo > 0 ||
      previousMultiplier > 1 ||
      (Number.isFinite(this.comboTimer) && this.comboTimer > 0);

    this.currentCombo = 0;
    this.comboTimer = 0;
    this.comboMultiplier = 1;

    if (!emit) {
      return;
    }

    if (!force && !hadCombo) {
      return;
    }

    this.eventBus?.emit?.('combo-broken', {
      comboCount: this.currentCombo,
      multiplier: this.comboMultiplier,
      remainingTime: this.comboTimer,
      timeout: this.comboWindow(),
      previousCombo,
      previousMultiplier,
      reason,
      silent: Boolean(silent),
    });
  }

  emitExperienceChanged() {
    this.eventBus?.emit?.('experience-changed', {
      current: this.experience,
      needed: this.experienceToNext,
      level: this.level,
      percentage:
        this.experienceToNext > 0 ? this.experience / this.experienceToNext : 0,
    });
  }

  // === SISTEMA DE EXPERIÊNCIA ===
  collectXP(amount) {
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) {
      return { gained: 0, levels: 0 };
    }

    const multiplier = Number.isFinite(this.comboMultiplier)
      ? Math.max(1, this.comboMultiplier)
      : 1;
    const difficultyXp =
      resolveService('difficulty', this.dependencies)?.getModifiers().xp ?? 1;
    const adjustedValue = Math.max(
      1,
      Math.round(value * multiplier * this.xpGainMultiplier * difficultyXp)
    );

    this.totalExperience += adjustedValue;

    let pool = this.experience + adjustedValue;
    let levelsGained = 0;
    const levelContexts = [];

    while (pool >= this.experienceToNext) {
      pool -= this.experienceToNext;
      levelsGained += 1;
      levelContexts.push(this.applyLevelUp());
    }

    this.experience = pool;
    this.emitExperienceChanged();

    levelContexts.forEach((context) => {
      this.emitLevelUp(context);
    });

    return { gained: adjustedValue, levels: levelsGained };
  }

  update(deltaTime = 0) {
    const dt = Number(deltaTime);
    if (!Number.isFinite(dt) || dt <= 0) {
      return;
    }

    this.updatePendingLevelUpScreens(dt);

    if (this.currentCombo <= 0 || this.comboTimer <= 0) {
      return;
    }

    const previousTimer = this.comboTimer;
    this.comboTimer = Math.max(0, this.comboTimer - dt);

    if (previousTimer > 0 && this.comboTimer <= 0) {
      this.resetCombo({ reason: 'timeout', force: true });
    }
  }

  updatePendingLevelUpScreens(dt) {
    this.heraldDeathTimer = Math.max(0, this.heraldDeathTimer - dt);
    if (this.offersHeld || this.pendingLevelUpScreens.length === 0) {
      return;
    }

    this.levelUpScreenTimer -= dt;
    if (this.levelUpScreenTimer > 0 || this.heraldDeathTimer > 0) {
      return;
    }

    this.openNextLevelUpOffer();
  }

  // One card choice per level gained, in order; after a pick the UI opens the
  // next before play resumes. The cards are rolled when shown, so they follow
  // the earlier picks. Returns false when none is waiting.
  openNextLevelUpOffer() {
    const offer = this.dealNextLevelUpOffer();
    if (!offer) {
      return false;
    }

    this.eventBus?.emit?.('upgrade-options-ready', {
      ...offer,
      inventory: this.getUpgradeProgressSnapshot(),
      synergies: this.getSynergySnapshot(),
      autoResolved: offer.options.length === 0,
    });
    return true;
  }

  // Deals the next waiting level's cards without showing them: { level,
  // options, poolSize, totalDefinitions }, or null when none is waiting.
  dealNextLevelUpOffer() {
    if (this.pendingLevelUpScreens.length === 0) {
      return null;
    }
    const level = this.pendingLevelUpScreens.shift();
    return {
      level,
      ...this.prepareUpgradeOptions(PROGRESSION_UPGRADE_ROLL_COUNT, { level }),
    };
  }

  /**
   * The levels whose card choice has not been made: the one on screen (its
   * cards are dealt, none picked; its own level, which a burst of levels
   * leaves behind the pilot's) and those waiting. `serialize` keeps them
   * and `deserialize` puts them back in line (a Retry, a carried build).
   */
  owedLevelUpOffers() {
    return [
      ...(this.pendingUpgradeOptions.length > 0 ? [this.offerLevel] : []),
      ...this.pendingLevelUpScreens,
    ];
  }

  // XP from `level` to the next: the initial requirement, plus a step that
  // grows gently with the level (GameConstants, proposta 20/10).
  levelCost(level) {
    return Math.floor(
      PROGRESSION_INITIAL_XP_REQUIREMENT +
        PROGRESSION_LEVEL_COST_STEP *
          Math.max(0, level - 1) ** PROGRESSION_LEVEL_COST_POWER
    );
  }

  applyLevelUp() {
    this.level += 1;
    const previousRequirement = this.experienceToNext;
    this.experienceToNext = this.levelCost(this.level);

    return {
      level: this.level,
      previousRequirement,
      nextRequirement: this.experienceToNext,
    };
  }

  // `quiet` marks a level of a burst that is not the last: its logic runs,
  // but the shake, slow motion, flash and sound play once, on the last.
  emitLevelUp(context, { quiet = false } = {}) {
    this.eventBus?.emit?.('player-leveled-up', {
      newLevel: context.level,
      previousRequirement: context.previousRequirement,
      nextRequirement: context.nextRequirement,
      ...(quiet && { quiet }),
    });

    // The pick screen opens after a short delay so the level-up slow-mo plays first.
    if (this.pendingLevelUpScreens.length === 0) {
      this.levelUpScreenTimer = LEVEL_UP_SCREEN_DELAY_SECONDS;
    }
    this.pendingLevelUpScreens.push(context.level);
  }

  // === SISTEMA DE UPGRADES ===
  // Upgrade handling provided by UpgradeSystem base class.

  // === GETTERS PÚBLICOS ===
  getLevel() {
    return this.level;
  }

  getMaxCombo() {
    return this.maxCombo;
  }

  getExperience() {
    return {
      current: this.experience,
      needed: this.experienceToNext,
      total: this.totalExperience,
      percentage: this.experience / this.experienceToNext,
    };
  }

  getComboState() {
    return {
      comboCount: this.currentCombo,
      multiplier: this.comboMultiplier,
      remainingTime: this.comboTimer,
      timeout: this.comboWindow(),
    };
  }

  getUpgradeCount(upgradeId) {
    return this.appliedUpgrades.get(upgradeId) || 0;
  }

  getAllUpgrades() {
    return new Map(this.appliedUpgrades);
  }

  // === RESET E SAVE ===
  reset(options = {}) {
    super.reset(options);

    const initialLevel = Number.isFinite(PROGRESSION_INITIAL_LEVEL)
      ? PROGRESSION_INITIAL_LEVEL
      : 1;
    this.level = Math.max(1, initialLevel);
    this.experience = 0;
    this.experienceToNext = this.levelCost(this.level);
    this.totalExperience = 0;
    this.appliedUpgrades.clear();
    this.activeSynergies.clear();
    this.activeApexes.clear();
    this.xpGainMultiplier = 1;
    this.pendingUpgradeOptions = [];
    this.pendingLevelUpScreens = [];
    this.levelUpScreenTimer = 0;
    this.heraldDeathTimer = 0;
    this.offersHeld = false;
    this._snapshotFallbackWarningIssued = false;

    if (Number.isFinite(this.defaultComboTimeout)) {
      this.comboTimeout = this.defaultComboTimeout;
    }
    if (Number.isFinite(this.defaultComboMultiplierStep)) {
      this.comboMultiplierStep = this.defaultComboMultiplierStep;
    }
    if (Number.isFinite(this.defaultComboMultiplierCap)) {
      this.comboMultiplierCap = this.defaultComboMultiplierCap;
    }

    this.resetCombo({ reason: 'progression-reset', silent: true, emit: false });
    this.maxCombo = 0;

    this.refreshInjectedServices({ force: true });
    this.emitExperienceChanged();

    if (this._upgradeEventTopic) {
      this.eventBus?.emit?.(`${this._upgradeEventTopic}-reset`);
    }
  }

  // Para salvar progresso (futuro)
  serialize() {
    return {
      level: safeNumber(this.level, 1),
      experience: safeNumber(this.experience, 0),
      experienceToNext: safeNumber(this.experienceToNext, 100),
      totalExperience: safeNumber(this.totalExperience, 0),
      appliedUpgrades: Array.from(this.appliedUpgrades.entries()),
      // The level-up screen's budget left, the card held for the next
      // offer, and the cards banished this run.
      rerollsLeft: this.rerollsLeft,
      banishesLeft: this.banishesLeft,
      holdsLeft: this.holdsLeft,
      heldCard: this.heldCard,
      banishedUpgrades: Array.from(this.banishedUpgrades),
      // The levels whose card choice is still owed (a death or a win held
      // them).
      owed: this.owedLevelUpOffers(),
      comboState: {
        comboCount: safeNumber(this.currentCombo, 0),
        comboTimer: safeNumber(this.comboTimer, 0),
        comboTimeout: safeNumber(
          this.comboTimeout,
          safeNumber(this.defaultComboTimeout, 0)
        ),
        comboMultiplier: safeNumber(this.comboMultiplier, 1),
      },
    };
  }

  deserialize(data, options = {}) {
    const snapshot = data && typeof data === 'object' ? data : {};
    this.level = safeNumber(snapshot.level, 1);
    this.experience = safeNumber(snapshot.experience, 0);
    this.experienceToNext = safeNumber(snapshot.experienceToNext, 100);
    this.totalExperience = safeNumber(snapshot.totalExperience, 0);

    const entries = Array.isArray(snapshot.appliedUpgrades)
      ? snapshot.appliedUpgrades
      : [];
    this.appliedUpgrades = new Map(entries);
    if (Number.isFinite(snapshot.rerollsLeft)) {
      this.rerollsLeft = snapshot.rerollsLeft;
    }
    if (Number.isFinite(snapshot.banishesLeft)) {
      this.banishesLeft = snapshot.banishesLeft;
    }
    if (Number.isFinite(snapshot.holdsLeft)) {
      this.holdsLeft = snapshot.holdsLeft;
    }
    if (snapshot.heldCard !== undefined) {
      this.heldCard = snapshot.heldCard;
    }
    if (Array.isArray(snapshot.banishedUpgrades)) {
      this.banishedUpgrades = new Set(snapshot.banishedUpgrades);
    }
    // Upgrade-driven numbers start clean: the caller re-applies every rank
    // (the session's deathSnapshot.reapplyProgressionUpgrades), synergies included.
    this.activeSynergies.clear();
    this.activeApexes.clear();
    this.xpGainMultiplier = 1;
    this.pendingUpgradeOptions = [];
    // The owed choices come back in line, dealt after the usual delay once
    // play resumes (a Retry sends no 'game-started' to release the hold).
    this.pendingLevelUpScreens = Array.isArray(snapshot.owed)
      ? [...snapshot.owed]
      : [];
    this.levelUpScreenTimer = LEVEL_UP_SCREEN_DELAY_SECONDS;
    this.heraldDeathTimer = 0;
    this.offersHeld = false;

    if (Number.isFinite(this.defaultComboTimeout)) {
      this.comboTimeout = safeNumber(
        this.defaultComboTimeout,
        this.comboTimeout
      );
    }
    if (Number.isFinite(this.defaultComboMultiplierStep)) {
      this.comboMultiplierStep = safeNumber(
        this.defaultComboMultiplierStep,
        this.comboMultiplierStep
      );
    }
    if (Number.isFinite(this.defaultComboMultiplierCap)) {
      this.comboMultiplierCap = safeNumber(
        this.defaultComboMultiplierCap,
        this.comboMultiplierCap
      );
    }

    const comboData = deepClone(snapshot.comboState) || {};

    const restoredCombo = Number.isFinite(comboData?.comboCount)
      ? Math.max(0, Math.floor(comboData.comboCount))
      : 0;
    const restoredTimer = Number.isFinite(comboData?.comboTimer)
      ? Math.max(0, Number(comboData.comboTimer))
      : 0;

    this.currentCombo = restoredCombo;
    this.comboTimer = Math.min(this.comboWindow(), restoredTimer);

    if (this.currentCombo > 0 && this.comboTimer > 0) {
      const restoredMultiplier = Number(comboData?.comboMultiplier);
      if (Number.isFinite(restoredMultiplier) && restoredMultiplier >= 1) {
        this.comboMultiplier = Math.min(
          Math.max(1, restoredMultiplier),
          Number.isFinite(this.comboMultiplierCap)
            ? Math.max(1, this.comboMultiplierCap)
            : restoredMultiplier
        );
      } else {
        this.updateComboMultiplier();
      }
    } else {
      this.comboTimer = 0;
      this.comboMultiplier = 1;
      this.currentCombo = 0;
    }

    const suppressEvents = safeBoolean(options?.suppressEvents, false);
    if (!suppressEvents) {
      this.emitExperienceChanged();
      if (this.currentCombo > 0) {
        this.emitComboUpdated({ reason: 'deserialize', silent: true });
      } else {
        this.resetCombo({ reason: 'deserialize', silent: true, force: true });
      }
    }
  }

  getSnapshotState() {
    return this.serialize();
  }

  restoreSnapshotState(snapshot) {
    try {
      this.deserialize(snapshot);
      this._snapshotFallbackWarningIssued = false;
      return true;
    } catch (error) {
      console.error(
        '[ProgressionSystem] Failed to import snapshot state',
        error
      );
      if (this._handleSnapshotFallback) {
        return this._handleSnapshotFallback('exception during import');
      }

      return false;
    }
  }

  restoreState(data) {
    this.refreshInjectedServices({ force: true });
    this.deserialize(data, { suppressEvents: true });
    this.emitExperienceChanged();

    if (this.currentCombo > 0) {
      this.emitComboUpdated({ reason: 'restore-state', silent: true });
    } else {
      this.resetCombo({ reason: 'restore-state', silent: true, force: true });
    }

    this.eventBus?.emit?.('progression-restored', {
      level: this.level,
      experience: this.experience,
      experienceToNext: this.experienceToNext,
      totalExperience: this.totalExperience,
    });

    return true;
  }

  destroy() {
    super.destroy();
    this.resetCombo({ emit: false });
    this.appliedUpgrades.clear();
    this.pendingUpgradeOptions = [];
    this.xpOrbsService = null;
    this.playerService = null;
    this.uiService = null;
    this.effectsService = null;
  }
}

export default ProgressionSystem;
