// src/modules/player/hullArt.js
//
// The hull's geometry: its panels with the visual-upgrade levels applied,
// the nozzles and the extents the 3D ship reads (render3d/hullModel.js,
// render3d/playerMirror.js, MenuHullPreview.js). PlayerSystem owns one and
// hands the calls through.

import { PALETTE } from '../../data/constants/palette.js';

const buildHullGeometry = (visual, levels) => {
  const levelOf = (key) => levels[key] || 0;
  const panels = visual.panels
    .filter(
      (panel) =>
        !panel.minLevel || levelOf(panel.minLevel.key) >= panel.minLevel.value
    )
    .map((panel) => {
      const steps = panel.grow ? levelOf(panel.grow.key) : 0;
      const points = panel.points.map((point, index) =>
        steps && panel.grow.indices.includes(index)
          ? {
              x: point.x + panel.grow.step.x * steps,
              y: point.y + panel.grow.step.y * steps,
            }
          : point
      );
      const length = Math.hypot(panel.facing.x, panel.facing.y) || 1;
      return {
        points,
        facing: { x: panel.facing.x / length, y: panel.facing.y / length },
        rcsPort: Number.isInteger(panel.rcsPort) ? points[panel.rcsPort] : null,
        armor: Boolean(panel.armor),
        // an add-on fin an upgrade level brings in (the 3D tail fins)
        flap: Boolean(panel.minLevel),
      };
    });
  const thrusterLevel = levelOf('thruster');
  const nozzleLength =
    visual.nozzleLength + visual.nozzleLengthPerLevel * thrusterLevel;
  const nozzles = visual.nozzles
    .filter((nozzle) => !nozzle.minLevel || thrusterLevel >= nozzle.minLevel)
    .map((nozzle) => ({ ...nozzle, exitX: nozzle.x - nozzleLength }));

  let minX = 0;
  let maxX = 0;
  let maxY = 0;
  panels.forEach((panel) =>
    panel.points.forEach((point) => {
      minX = Math.min(minX, point.x);
      maxX = Math.max(maxX, point.x);
      maxY = Math.max(maxY, Math.abs(point.y));
    })
  );
  const minNozzleX = Math.min(...nozzles.map((nozzle) => nozzle.exitX));
  minX = Math.min(minX, minNozzleX);

  return {
    accent: PALETTE[visual.accent] || PALETTE.player,
    blades: Boolean(visual.blades),
    albedo: visual.albedo ?? 1,
    panels,
    nozzles,
    nozzleLength,
    nozzleRadius: nozzles[0].r,
    minNozzleX,
    retroPorts: visual.retroPorts,
    rcsPorts: panels.filter((panel) => panel.rcsPort).map((p) => p.rcsPort),
    cockpit: visual.cockpit,
    form: visual.form,
    minX,
    maxX,
    maxY,
    extent: Math.max(-minX, maxX, maxY),
  };
};

export class HullArt {
  constructor() {
    this.hullGeometryCache = new Map();
  }

  getHullGeometry(hullDefinition, levels) {
    const key = `${hullDefinition.id}|${levels.thruster}|${levels.rcs}|${levels.braking}`;
    let geometry = this.hullGeometryCache.get(key);
    if (!geometry) {
      geometry = buildHullGeometry(hullDefinition.visual, levels);
      this.hullGeometryCache.set(key, geometry);
    }
    return geometry;
  }
}
