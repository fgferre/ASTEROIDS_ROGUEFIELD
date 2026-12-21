// src/modules/ui/TacticalHud.js
//
// The in-run tactical HUD: mounts the AAA layout over the game field, feeds
// it from the services every frame (vitals, stats, radar, edge arrows, boss
// bar) and pushes the run's events into it (banners, feeds, buffs, radar).

import { DEFAULT_HUD_PRESET, getHudPreset } from '../../data/ui/hudPresets.js';
import { sameLayout } from './hud/editor/layoutHistory.js';
import { LAYER_MODIFIERS } from '../../data/layers.js';
import { bossTier } from '../../data/enemies/boss.js';
import { FIRST_RUN_MODE } from '../../core/runMode.js';
import { STORY } from '../../data/story.js';
import { PICKUP_KINDS } from '../../data/pickups.js';
import { familyForm } from '../../data/weapons.js';
import { familyColor } from './upgradeCard.js';
import { AAAHudLayout } from './AAAHudLayout.js';
import { buildRadarState, createRadarMemory } from './hud/radar.js';
import { hitsWithin } from '../../core/cameraDirector.js';
import { CAMERA_DIRECTOR } from '../../data/constants/camera.js';

/**
 * The deflector's state for the vitals (player/shield.js, read as it runs):
 * 'locked' (no shield card this run), 'ready', 'active' or 'cooldown' with
 * the seconds left.
 */
export function shieldStatus(deflector) {
  if (!deflector || !(deflector.shieldUpgradeLevel > 0)) {
    return { mode: 'locked', seconds: 0 };
  }
  if (deflector.isShieldActive) return { mode: 'active', seconds: 0 };
  if (deflector.shieldCooldownTimer > 0) {
    return { mode: 'cooldown', seconds: deflector.shieldCooldownTimer };
  }
  return { mode: 'ready', seconds: 0 };
}

// "Warden Prime" carries its tier in its name; a Sentinel's name does not,
// so the boss bar and the intro card put the word before it.
function tieredName(name, tier) {
  return tier === 'sentinel' ? `Sentinel ${name}` : name;
}

export class TacticalHud {
  /**
   * `refs`: { gameField, gameUi }, where the layout's overlay is looked up.
   * `player()`: the player service (vitals, dash, position), or none.
   * `enemies()`: the enemy service (session stats, wave, active enemies).
   * `progression()`: the progression service (combo, level, XP).
   * `combat()`: the combat service (fire modes, weapon, enemy shots).
   * `pickups()`: the pickup service (radar blips, edge arrows).
   * `xpOrbs()`: the XP orb service (the radar's haze).
   * `renderer()`: the renderer (the drawn frame's projection for the ship,
   *   edge arrows and damage arcs; the camera's view on the radar).
   * `shieldKey()`: the Activate Shield key or button the player bound, as
   *   a label ("E").
   * `sector()`: the sector run's sector, whose layers count from its first
   *   one, or null.
   */
  constructor({
    refs,
    player,
    enemies,
    progression,
    combat,
    pickups,
    xpOrbs,
    renderer,
    shieldKey,
    mode = () => FIRST_RUN_MODE,
  }) {
    this.refs = refs;
    this.shieldKey = shieldKey;
    this.mode = mode;
    this.player = player;
    this.enemies = enemies;
    this.progression = progression;
    this.combat = combat;
    this.pickups = pickups;
    this.xpOrbs = xpOrbs;
    this.renderer = renderer;
    // The radar's threat hold and Sensor Jam noise, across frames.
    this.radarMemory = createRadarMemory();
    // The mounted AAAHudLayout; transmissions, cinematics and onboarding
    // draw on it too.
    this.layout = null;
    // The layout on screen: Settings → Interface → HUD Layout's preset
    // (hud/editor/layoutStore.js), or the HUD editor's draft.
    this.items = getHudPreset(DEFAULT_HUD_PRESET).items;
    // Field points the drawn frame projects (placeOnField): the off-screen
    // arrows' targets, and hits not yet shown as damage arcs.
    this.edgeTargets = [];
    this.pendingHits = [];
    // [milestone, name, colour] rows for the feed once play resumes.
    this.heldMilestones = [];
    this.cachedValues = { boss: { visible: false } };
    this.bossHudState = this.createInitialBossHudState();
  }

  activateAAATacticalHud() {
    if (this.layout) {
      return;
    }

    const mountTarget = this.resolveAAATacticalMountTarget();
    if (!mountTarget) {
      console.warn('[TacticalHud] AAA tactical HUD mount target not found.');
      return;
    }

    mountTarget.style.padding = '0px';

    this.layout = new AAAHudLayout({ items: this.items });
    this.layout.mount(mountTarget);
  }

  /** A layout's items replace the ones on screen (the same ones: no-op). */
  setLayout(items) {
    if (!items || sameLayout(items, this.items)) {
      return;
    }
    this.items = items;
    // Instruments that only moved keep their state; fresh ones need it.
    if (this.layout?.setItems(items)) {
      this.updateAAATacticalHudFromServices({ force: true });
    }
  }

  resolveAAATacticalMountTarget() {
    const gameField = this.refs.gameField;
    if (gameField && typeof gameField.querySelector === 'function') {
      const overlay = gameField.querySelector('.game-field__overlay');
      if (overlay instanceof HTMLElement) {
        return overlay;
      }
    }

    const gameUi = this.refs.gameUi;
    if (gameUi && typeof gameUi.querySelector === 'function') {
      const overlay = gameUi.querySelector('.game-field__overlay');
      if (overlay instanceof HTMLElement) {
        return overlay;
      }
    }

    return null;
  }

  /** The per-frame refresh and the buff timers. */
  update(deltaTime) {
    if (!this.layout) {
      return;
    }
    this.updateAAATacticalHudFromServices({ force: false });
    this.layout.tickBuffs(deltaTime);
  }

  /**
   * After each drawn frame, paused too: the on-ship instruments onto the
   * ship, the edge arrows (and the Warden's marker) and new damage arcs
   * onto their field points, through the camera as the renderer just drew.
   */
  placeOnField() {
    const layout = this.layout;
    if (!layout) return;
    const renderer = this.renderer();
    const arrows = [];
    for (const target of this.edgeTargets) {
      const point = renderer.worldToScreen(target.x, target.y);
      if (point) arrows.push({ ...target, x: point.x, y: point.y });
    }
    layout.updateEdgeArrows(arrows);
    for (const { ship, source } of this.pendingHits) {
      layout.showDamageFrom(
        renderer.worldToScreen(ship.x, ship.y),
        renderer.worldToScreen(source.x, source.y)
      );
    }
    this.pendingHits.length = 0;
    layout.placeOnShip(renderer.shipOnScreen);
  }

  formatAAATacticalClock(totalSeconds) {
    const seconds = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainder = seconds % 60;
    const pad = (value) => `${Math.max(0, value)}`.padStart(2, '0');
    return `${pad(hours)}:${pad(minutes)}:${pad(remainder)}`;
  }

  updateAAATacticalHudFromServices(options = {}) {
    const hud = this.layout;
    if (!hud) {
      return;
    }

    const force = Boolean(options.force);

    const player = this.player();
    const enemies = this.enemies();
    const progression = this.progression();

    const playerPosition =
      player && typeof player.getPosition === 'function'
        ? player.getPosition()
        : player?.position && typeof player.position === 'object'
          ? { x: player.position.x ?? 0, y: player.position.y ?? 0 }
          : { x: 0, y: 0 };

    const renderer = this.renderer();
    const waveState =
      enemies && typeof enemies.getWaveState === 'function'
        ? enemies.getWaveState() || null
        : null;
    // Before a head start's first layer a sector still reads layer 1.
    const layer = this.mode().shownLayer(waveState?.current ?? 1);
    const dash = player ? player.getDashCooldownFraction() : 0;

    if (player || force) {
      const hull = Number(player?.health ?? 0) || 0;
      const maxHull = Number(player?.maxHealth ?? 0) || 0;

      let shield = 0;
      let maxShield = 0;

      if (player && typeof player.getShieldState === 'function') {
        const shieldState = player.getShieldState() || {};
        shield =
          Number(shieldState.currentHP ?? shieldState.currentHits ?? 0) || 0;
        maxShield = Number(shieldState.maxHP ?? shieldState.maxHits ?? 0) || 0;
      } else {
        shield = Number(player?.shield?.shieldHP ?? 0) || 0;
        maxShield = Number(player?.shield?.shieldMaxHP ?? 0) || 0;
      }

      // The broken shield's cooldown (player/shield.js), read as it runs.
      const { mode: shieldMode, seconds: shieldSeconds } = shieldStatus(
        player?.shield
      );

      hud.updateShip({
        shield,
        maxShield,
        hull,
        maxHull,
        // As last drawn: placeOnField moves it with every drawn frame.
        ship: player && renderer ? renderer.shipOnScreen : null,
        dash,
        shieldMode,
        shieldSeconds,
        shieldCooldown:
          shieldMode === 'cooldown'
            ? shieldSeconds / player.shield.shieldMaxCooldown
            : 0,
        shieldKey: shieldMode === 'ready' ? this.shieldKey() : '',
        shieldLockedPresses: player?.shield?.lockedPresses ?? 0,
      });
    }

    if (enemies && typeof enemies.getSessionStats === 'function') {
      const session = enemies.getSessionStats() || {};
      const timeElapsed =
        session.timeElapsed ?? session.sessionTimeSeconds ?? 0;
      const comboState = progression?.getComboState() || {};

      hud.updateStats({
        clock: this.formatAAATacticalClock(timeElapsed),
        seconds: timeElapsed,
        layer,
        kills: session.totalKills ?? session.kills ?? 0,
        combo: Number(comboState.comboCount ?? 0) || 0,
        multiplier: comboState.multiplier,
      });
    }

    // The weapon, the family track and the fire modes (FIX-05): single
    // source of truth CombatSystem.getSpreadMode() / .getAimMode().
    const combat = this.combat();
    if (combat) {
      hud.updateBuild({
        weapon: combat.getWeaponState(),
        families: progression?.getFamilyCounts() ?? {},
        spreadMode: combat.getSpreadMode(),
        aimMode: combat.getAimMode(),
        dash,
      });
    }

    if (progression) {
      const level =
        typeof progression.getLevel === 'function'
          ? progression.getLevel()
          : Number(progression.level ?? 1) || 1;
      const xp =
        typeof progression.getExperience === 'function'
          ? progression.getExperience()
          : null;

      hud.updateExperience({
        level,
        current: xp?.current ?? 0,
        required: xp?.needed ?? 1,
        layer,
      });
    }

    if (typeof hud.updateNextWaveTimer === 'function') {
      const isActive = waveState ? Boolean(waveState.isActive ?? true) : true;
      const breakTimerRaw =
        waveState?.breakTimer ?? waveState?.breakTimerSeconds ?? 0;
      const breakSeconds = !isActive
        ? Math.max(0, Math.ceil(Number(breakTimerRaw) || 0))
        : 0;
      hud.updateNextWaveTimer(
        breakSeconds,
        waveState?.spoils ? 'SECTOR CLEAR' : 'INCOMING LAYER'
      );
    }

    // The radar: every contact, the camera's view, the threat mode.
    if (player && enemies && hud.radarRange > 0) {
      hud.updateRadar(
        buildRadarState(
          {
            ship: {
              x: Number(playerPosition.x) || 0,
              y: Number(playerPosition.y) || 0,
              angle: player.angle,
            },
            range: hud.radarRange,
            jammed: hud.radarJammed,
            view: renderer ? renderer.camera.getView() : null,
            enemies: enemies.getActiveEnemies(),
            pickups: this.pickups()?.getActivePickups() || [],
            orbs: this.xpOrbs()?.xpOrbs || [],
            shots: combat?.projectiles.enemyBullets || [],
            now: performance.now(),
          },
          this.radarMemory
        )
      );
    }

    // Off-screen arrows (Wardens, Heralds, on a small screen the enemies,
    // then pickups) as field points, which placeOnField projects; and the
    // Herald's bar.
    const arrowTargets = [];
    let herald = null;
    if (player && enemies) {
      const toTarget = (kind, entity, color, labelled) => {
        arrowTargets.push({
          kind,
          x: entity.x,
          y: entity.y,
          color,
          distance: labelled
            ? Math.hypot(
                entity.x - playerPosition.x,
                entity.y - playerPosition.y
              )
            : undefined,
        });
      };
      const active = enemies.getActiveEnemies();
      for (let i = 0; i < active.length; i += 1) {
        const enemy = active[i];
        if (enemy.type === 'boss') toTarget('warden', enemy, null, true);
        if (enemy.type === 'herald') {
          toTarget('herald', enemy, null, true);
          herald = herald || enemy;
        }
      }
      // A small screen's closer view (camera.js `small`) leaves part of the
      // field out: arrows for the enemy ships there and for any rock or shot
      // that will hit within the threat horizon, nearest first.
      if (renderer?.camera?.directed?.closer > 1) {
        const v = player.velocity || { vx: 0, vy: 0 };
        const ship = {
          x: playerPosition.x,
          y: playerPosition.y,
          vx: v.vx,
          vy: v.vy,
        };
        const horizon = CAMERA_DIRECTOR.threatHorizon;
        const out = [];
        for (let i = 0; i < active.length; i += 1) {
          const e = active[i];
          if (e.destroyed || e.type === 'boss' || e.type === 'herald') continue;
          if (e.type !== 'asteroid' || hitsWithin(ship, e, horizon))
            out.push(e);
        }
        for (const shot of combat?.projectiles.enemyBullets || []) {
          if (shot.active === false || shot.hit) continue;
          if (hitsWithin(ship, shot, horizon)) out.push(shot);
        }
        const away = (e) => Math.hypot(e.x - ship.x, e.y - ship.y);
        out.sort((a, b) => away(a) - away(b));
        for (const e of out) toTarget('enemy', e, null, true);
      }
      const pickups = this.pickups()?.getActivePickups() || [];
      for (let i = 0; i < pickups.length; i += 1) {
        toTarget('pickup', pickups[i], pickups[i].color, false);
      }
    }
    this.edgeTargets = arrowTargets;

    const bossState = this.getBossHudState();
    const cachedBossVisible = Boolean(this.cachedValues.boss?.visible);
    const bossActive =
      cachedBossVisible ||
      Boolean(bossState.active) ||
      Boolean(bossState.upcoming);

    if (!bossActive && herald) {
      hud.updateBoss(
        true,
        herald.displayName,
        Math.max(0, Math.min(100, (herald.health / herald.maxHealth) * 100)),
        {
          phase: 0,
          phaseCount: 1,
          herald: true,
          invulnerable: Boolean(herald.invulnerable),
        }
      );
    } else if (!bossActive) {
      hud.updateBoss(false);
    } else {
      const bossName = tieredName(bossState.name || 'BOSS', bossState.tier);
      const maxHealth = Number(bossState.maxHealth ?? 0) || 0;
      const currentHealth = Number(bossState.health ?? 0) || 0;
      const percent =
        maxHealth > 0
          ? Math.max(0, Math.min(100, (currentHealth / maxHealth) * 100))
          : 100;
      const phaseInfo = {
        phase: bossState.phase ?? 0,
        phaseCount: bossState.phaseCount ?? 1,
        phaseColors: bossState.phaseColors || [],
        phaseThresholds: bossState.phaseThresholds || [],
        invulnerable: Boolean(bossState.invulnerable),
      };
      hud.updateBoss(true, bossName, percent, phaseInfo);
    }
  }

  refreshHudFromServices(force = false) {
    this.updateAAATacticalHudFromServices({ force });
  }

  createInitialBossHudState() {
    return {
      active: false,
      upcoming: false,
      defeated: false,
      bossId: null,
      name: null,
      tier: null,
      health: 0,
      maxHealth: 0,
      phase: 0,
      phaseCount: 0,
      phaseThresholds: [],
      phaseColors: [],
      invulnerable: false,
    };
  }

  getBossHudState() {
    const state =
      this.bossHudState && typeof this.bossHudState === 'object'
        ? this.bossHudState
        : this.createInitialBossHudState();

    return {
      ...this.createInitialBossHudState(),
      ...state,
      phaseColors: Array.isArray(state.phaseColors)
        ? [...state.phaseColors]
        : [],
      phaseThresholds: Array.isArray(state.phaseThresholds)
        ? [...state.phaseThresholds]
        : [],
    };
  }

  handleBossEvent(eventName, data = {}) {
    if (!eventName) {
      return this.getBossHudState();
    }

    const current = this.getBossHudState();
    const next = {
      ...current,
      ...data,
      phaseColors: Array.isArray(data?.phaseColors)
        ? [...data.phaseColors]
        : current.phaseColors,
      phaseThresholds: Array.isArray(data?.phaseThresholds)
        ? [...data.phaseThresholds]
        : current.phaseThresholds,
    };

    switch (eventName) {
      case 'boss-wave-started':
        this.layout?.holdBossBar();
        next.active = false;
        next.upcoming = true;
        next.defeated = false;
        next.health = 0;
        next.maxHealth = Number(data?.maxHealth ?? next.maxHealth ?? 0) || 0;
        break;
      case 'boss-spawned':
        next.tier = bossTier(data?.enemy?.bossKind);
        if (!current.active) {
          this.layout?.showBossIntro(
            data?.enemy?.displayName &&
              tieredName(data.enemy.displayName, next.tier),
            data?.enemy?.subtitle,
            STORY.bossContext[data?.enemy?.bossKind] ?? ''
          );
        }
        next.active = true;
        next.upcoming = false;
        next.defeated = false;
        break;
      case 'boss-phase-changed':
      case 'boss-invulnerability-changed':
        next.active = true;
        next.upcoming = false;
        next.defeated = false;
        break;
      case 'boss-defeated':
        next.active = false;
        next.upcoming = false;
        next.defeated = true;
        next.health = 0;
        next.invulnerable = false;
        break;
      case 'boss-hud-update':
      default:
        break;
    }

    next.phase = Math.max(0, Math.floor(Number(next.phase ?? 0) || 0));
    next.phaseCount = Math.max(
      next.phase + 1,
      Math.floor(Number(next.phaseCount ?? 0) || 0)
    );
    next.health = Math.max(0, Number(next.health ?? 0) || 0);
    next.maxHealth = Math.max(
      next.health,
      Number(next.maxHealth ?? next.health ?? 0) || 0
    );
    next.wave = Number.isFinite(Number(next.wave))
      ? Math.max(1, Math.floor(Number(next.wave)))
      : null;
    next.invulnerable = Boolean(next.invulnerable);
    next.name =
      typeof next.name === 'string' && next.name.trim() ? next.name : 'BOSS';

    this.bossHudState = next;
    this.cachedValues.boss = {
      ...(this.cachedValues.boss || {}),
      visible: Boolean(next.active || next.upcoming || next.defeated),
    };

    this.updateAAATacticalHudFromServices({ force: true });
    return this.getBossHudState();
  }

  handleWaveCompletionEvent(payload = {}) {
    const state = this.getBossHudState();
    const completedWave = Number.isFinite(Number(payload?.wave))
      ? Math.max(1, Math.floor(Number(payload.wave)))
      : null;
    const hasBossContext =
      Boolean(this.cachedValues.boss?.visible) ||
      Boolean(state.bossId) ||
      Boolean(state.defeated);
    const waveMatches =
      completedWave === null ||
      state.wave === null ||
      state.wave === completedWave;

    if (!hasBossContext || !waveMatches) {
      return;
    }

    if (state.active || state.upcoming) {
      return;
    }

    this.bossHudState = this.createInitialBossHudState();
    this.cachedValues.boss = { visible: false };
    this.updateAAATacticalHudFromServices({ force: true });
  }

  onSurgeStarted(payload = {}) {
    this.layout?.showSurgeBanner(payload.label);
  }

  // `restored`: a Retry brought it back, already announced.
  onFieldEventStarted(payload = {}) {
    if (!payload.restored) this.layout?.showFieldEventBanner(payload.label);
    if (payload.kind === 'sensor-jam') {
      this.layout?.setRadarJammed(true);
    }
  }

  onFieldEventEnded(payload = {}) {
    if (payload.kind === 'sensor-jam') {
      this.layout?.setRadarJammed(false);
    }
  }

  // A layer modifier's banner follows the LAYER one; Dense Fog shortens
  // the radar until the layer ends.
  onLayerModifierStarted(payload = {}) {
    if (!payload.restored) {
      this.layout?.showModifierBanner(payload.label, payload.color);
    }
    if (payload.id === 'dense-fog') {
      this.layout?.setRadarRange(LAYER_MODIFIERS['dense-fog'].radarRange);
    }
  }

  onLayerModifierEnded(payload = {}) {
    if (payload.id === 'dense-fog') this.layout?.setRadarRange(1);
  }

  /** A new run: radar and aim stick back to normal, no buffs left. */
  onGameStarted() {
    this.bossHudState = this.createInitialBossHudState();
    this.cachedValues.boss = { visible: false };
    this.layout?.setRadarJammed(false);
    this.layout?.setRadarRange(1);
    this.layout?.setAimStick(false);
    this.layout?.clearBuffs();
    this.layout?.updateBoss(false);
    this.dropHeldMilestones();
  }

  onAimStickChanged({ active } = {}) {
    this.layout?.setAimStick(active);
  }

  // Shown by the next drawn frame (placeOnField), through its camera.
  onPlayerTookDamage({ playerPosition, damageSource } = {}) {
    if (!playerPosition || !damageSource || !this.layout) return;
    this.pendingHits.push({
      ship: { x: playerPosition.x, y: playerPosition.y },
      source: { x: damageSource.x, y: damageSource.y },
    });
  }

  onEnemyDestroyed(payload = {}) {
    if (payload.source?.cause === 'mine-detonation') return;
    this.layout?.addKillFeed(
      payload.enemy?.type,
      payload.enemy?.elite,
      payload.enemy?.displayName
    );
  }

  onXpOrbCollected(payload = {}) {
    this.layout?.addXpFeed(Number(payload.value));
  }

  onPickupCollected({ kind } = {}) {
    const pickup = PICKUP_KINDS[kind];
    this.layout?.addPickupFeed(pickup.label, pickup.detail, pickup.color);
    if (pickup.duration) {
      this.layout?.startBuff(kind, pickup.label, pickup.duration, pickup.color);
    }
  }

  // A chest's cards (collectibles/chests.js): the CHEST banner with the
  // first, then a feed line each.
  onAchievementUnlocked({ title } = {}) {
    this.layout?.addAchievementFeed(title);
  }

  // A Synergy or an Apex a pick just lit (UpgradeSystem.syncSynergies): its
  // feed row waits for play, as rows age on the clock and the pick's screen
  // (the cards, a chest's ceremony) is still up. The Apex by the name the
  // cards give it for the held weapon (familyForm).
  onFamilyMilestone({ family, name, picked } = {}, apex = false) {
    if (!picked) return;
    const weaponId = this.combat()?.getWeaponState().weaponId;
    this.heldMilestones.push(
      apex
        ? ['APEX', familyForm(family, weaponId, true).name, familyColor(family)]
        : ['SYNERGY', name, familyColor(family)]
    );
  }

  /** Back in play: the notices held over the card screens. */
  showHeldMilestones() {
    this.heldMilestones
      .splice(0)
      .forEach((row) => this.layout?.addMilestoneFeed(...row));
  }

  /** A run starts or ends: no notice waits. */
  dropHeldMilestones() {
    this.heldMilestones = [];
  }

  onWeaponBeamFired() {
    this.layout?.flashBeam();
  }
}
