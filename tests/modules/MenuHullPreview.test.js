import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MenuHullPreview } from '../../src/modules/MenuHullPreview.js';
import { createCanvasDocumentStub } from '../__helpers__/stubs.js';
import THREE from '../../src/modules/render3d/three.js';

describe('MenuHullPreview', () => {
  it('shows a locked hull as a dark silhouette without plumes', () => {
    const preview = new MenuHullPreview(THREE, new THREE.Group());
    const materialsOf = () => {
      const found = new Set();
      preview.hull.traverse(
        (node) => node.material && found.add(node.material)
      );
      return found;
    };

    preview.setHull('solar-slicer');
    expect(preview.plumes.length).toBeGreaterThan(0);
    expect(materialsOf().has(preview.materials.silhouette)).toBe(false);

    preview.setHull('solar-slicer', true);
    expect(preview.plumes).toHaveLength(0);
    expect([...materialsOf()]).toEqual([preview.materials.silhouette]);
  });

  it("draws the game hull: amber-trimmed armour on the Bastion's darker steel", () => {
    const preview = new MenuHullPreview(THREE, new THREE.Group());
    const look = (hullId) => {
      preview.setHull(hullId);
      const color = preview.hull
        .getObjectByName('hull')
        .geometry.getAttribute('color');
      let brightest = 0;
      for (let i = 0; i < color.count; i += 1) {
        brightest = Math.max(brightest, color.getX(i));
      }
      return { brightest, trim: preview.hull.getObjectByName('bladeEdge') };
    };

    const interceptor = look('default-hull');
    expect(interceptor.trim).toBeUndefined();
    const bastion = look('bastion');
    expect(bastion.trim.material.color.r).toBeGreaterThan(
      bastion.trim.material.color.b
    );
    expect(bastion.brightest).toBeLessThan(interceptor.brightest);
  });

  // A wide, short box off to the side, like the Hangar's: every vertex of
  // every hull stays inside it at every turn.
  it.each(['default-hull', 'solar-slicer', 'bastion'])(
    'fits %s inside an off-centre stage while it spins',
    (hullId) => {
      vi.stubGlobal('window', { innerWidth: 1600, innerHeight: 900 });
      const stage = { left: 900, top: 520, width: 520, height: 130 };
      const element = { getBoundingClientRect: () => stage };
      const camera = new THREE.PerspectiveCamera(60, 1600 / 900, 0.1, 1000);
      const preview = new MenuHullPreview(THREE, camera);
      preview.setHull(hullId);
      const point = new THREE.Vector3();
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (let turn = 0; turn < 48; turn += 1) {
        preview.update((1 / 48 / 0.35) * Math.PI * 2, element, false);
        camera.updateMatrixWorld(true);
        preview.hull.traverse((node) => {
          const position = node.geometry?.attributes.position;
          if (!position) return;
          for (let i = 0; i < position.count; i += 1) {
            point
              .fromBufferAttribute(position, i)
              .applyMatrix4(node.matrixWorld)
              .project(camera);
            const x = ((point.x + 1) / 2) * 1600;
            const y = ((1 - point.y) / 2) * 900;
            minX = Math.min(minX, x);
            maxX = Math.max(maxX, x);
            minY = Math.min(minY, y);
            maxY = Math.max(maxY, y);
          }
        });
      }
      // with a visible margin on every side (at least 6% of the box)
      const marginX = stage.width * 0.06;
      const marginY = stage.height * 0.06;
      expect(minX).toBeGreaterThanOrEqual(stage.left + marginX);
      expect(maxX).toBeLessThanOrEqual(stage.left + stage.width - marginX);
      expect(minY).toBeGreaterThanOrEqual(stage.top + marginY);
      expect(maxY).toBeLessThanOrEqual(stage.top + stage.height - marginY);
      // Fitted, not shrunk away: it fills most of the limiting side.
      expect(maxY - minY).toBeGreaterThan(stage.height * 0.6);
    }
  );
  // The stage moves without changing size when the menu scrolls.
  it('follows a stage that moved without changing size', () => {
    vi.stubGlobal('window', { innerWidth: 1600, innerHeight: 900 });
    let top = 100;
    const element = {
      getBoundingClientRect: () => ({
        left: 900,
        top,
        width: 520,
        height: 130,
      }),
    };
    const camera = new THREE.PerspectiveCamera(60, 1600 / 900, 0.1, 1000);
    const preview = new MenuHullPreview(THREE, camera);
    preview.setHull('default-hull');
    const centreY = () => {
      camera.updateMatrixWorld(true);
      const centre = new THREE.Box3()
        .setFromObject(preview.hull)
        .getCenter(new THREE.Vector3())
        .project(camera);
      return ((1 - centre.y) / 2) * 900;
    };
    preview.update(1 / 60, element, false);
    const first = centreY();
    top = 600;
    preview.update(1 / 60, element, false);
    expect(centreY() - first).toBeGreaterThan(400);
  });

  // Above 1440×900 the menu screens are zoomed (--menu-scale, 2.4 here): the
  // box comes back zoomed (current engines) or not (WebKit before the
  // standard's zoom), the hull lands on the same place.
  it('places the hull the same whichever meaning the engine gives the box under zoom', () => {
    vi.stubGlobal('window', { innerWidth: 3840, innerHeight: 2160 });
    const css = { left: 1204, top: 153, width: 300, height: 176 };
    const zoomed = Object.fromEntries(
      Object.entries(css).map(([key, value]) => [key, value * 2.4])
    );
    const placed = (rect) => {
      const camera = new THREE.PerspectiveCamera(60, 3840 / 2160, 0.1, 1000);
      const preview = new MenuHullPreview(THREE, camera);
      preview.setHull('default-hull');
      const element = { offsetWidth: 300, getBoundingClientRect: () => rect };
      preview.update(1 / 60, element, true);
      camera.updateMatrixWorld(true);
      const centre = preview.root
        .getWorldPosition(new THREE.Vector3())
        .project(camera);
      return {
        x: ((centre.x + 1) / 2) * 3840,
        y: ((1 - centre.y) / 2) * 2160,
        scale: preview.root.scale.x,
      };
    };
    const current = placed(zoomed);
    const older = placed(css);
    expect(current.x).toBeCloseTo((css.left + css.width / 2) * 2.4, 3);
    expect(current.y).toBeCloseTo((css.top + css.height / 2) * 2.4, 3);
    expect(older.x).toBeCloseTo(current.x, 6);
    expect(older.y).toBeCloseTo(current.y, 6);
    expect(older.scale).toBeCloseTo(current.scale, 9);
  });

  // No room beside the menu's content (menuMission.css): no hull, not a speck.
  it('draws no hull in a stage box under 96 px wide', () => {
    vi.stubGlobal('window', { innerWidth: 1024, innerHeight: 768 });
    let width = 60;
    const element = {
      getBoundingClientRect: () => ({
        left: 900,
        top: 100,
        width,
        height: 130,
      }),
    };
    const camera = new THREE.PerspectiveCamera(60, 1024 / 768, 0.1, 1000);
    const preview = new MenuHullPreview(THREE, camera);
    preview.setHull('default-hull');
    preview.update(1 / 60, element, false);
    expect(preview.root.visible).toBe(false);
    width = 120;
    preview.update(1 / 60, element, false);
    expect(preview.root.visible).toBe(true);
  });
});

// the hull's livery paints in a canvas
beforeEach(() => vi.stubGlobal('document', createCanvasDocumentStub()));
afterEach(() => vi.unstubAllGlobals());
