// src/__tests__/core/SpatialHash.test.js
import { describe, it, expect, beforeAll } from 'vitest';
import { SpatialHash } from '../../src/core/SpatialHash.js';
import RandomService from '../../src/core/RandomService.js';

const testRandom = new RandomService('spatial-hash-test');

// The key of the cell at (column, row).
const cellAt = (hash, column, row) =>
  hash.getCellsForBounds({
    minX: column * hash.cellSize,
    minY: row * hash.cellSize,
    maxX: column * hash.cellSize,
    maxY: row * hash.cellSize,
  })[0];

// The hash as it was before numeric cell keys and the query stamp (string
// keys, a Map of results): the reference the query must match, result for
// result and in the same order.
class StringKeyHash {
  constructor(cellSize) {
    this.cellSize = cellSize;
    this.grid = new Map();
    this.objects = new Map();
    this.objectChecks = 0;
  }
  cells(minX, minY, maxX, maxY) {
    const cells = [];
    const cs = this.cellSize;
    for (let x = Math.floor(minX / cs); x <= Math.floor(maxX / cs); x++) {
      for (let y = Math.floor(minY / cs); y <= Math.floor(maxY / cs); y++) {
        cells.push(`${x},${y}`);
      }
    }
    return cells;
  }
  remove(object) {
    const data = this.objects.get(object);
    if (!data) return;
    for (const key of data.cells) this.grid.get(key)?.delete(object);
    this.objects.delete(object);
  }
  update(object, x, y, radius) {
    const bounds = {
      minX: x - radius,
      minY: y - radius,
      maxX: x + radius,
      maxY: y + radius,
    };
    const cells = this.cells(
      bounds.minX,
      bounds.minY,
      bounds.maxX,
      bounds.maxY
    );
    const data = this.objects.get(object);
    const same =
      data &&
      data.cells.size === cells.length &&
      cells.every((key) => data.cells.has(key));
    if (data && !same) this.remove(object);
    if (!data || !same) {
      for (const key of cells) {
        if (!this.grid.has(key)) this.grid.set(key, new Set());
        this.grid.get(key).add(object);
      }
    }
    this.objects.set(object, { x, y, bounds, cells: new Set(cells) });
  }
  query(x, y, radius, { filter, sorted = true } = {}) {
    const q = {
      minX: x - radius,
      minY: y - radius,
      maxX: x + radius,
      maxY: y + radius,
    };
    const results = new Map();
    for (const key of this.cells(q.minX, q.minY, q.maxX, q.maxY)) {
      const cell = this.grid.get(key);
      if (!cell) continue;
      for (const object of cell) {
        if (results.has(object)) continue;
        this.objectChecks++;
        if (filter && !filter(object)) continue;
        const { bounds: b, x: ox, y: oy } = this.objects.get(object);
        if (
          !(
            q.maxX < b.minX ||
            b.maxX < q.minX ||
            q.maxY < b.minY ||
            b.maxY < q.minY
          )
        ) {
          results.set(object, (ox - x) ** 2 + (oy - y) ** 2);
        }
      }
    }
    if (!sorted) return [...results.keys()];
    return [...results.entries()].sort((a, b) => a[1] - b[1]).map(([o]) => o);
  }
}

function legacyUpdate(hash, object, x, y, radius) {
  const objectData = hash.objects.get(object);
  if (!objectData) return hash.insert(object, x, y, radius);

  const newBounds = hash.calculateBounds(x, y, radius);
  const newCells = hash.getCellsForBounds(newBounds);
  const newCellSet = new Set(newCells);
  const oldCells = objectData.cells;
  const cellsChanged =
    oldCells.size !== newCellSet.size ||
    [...oldCells].some((cell) => !newCellSet.has(cell));

  if (cellsChanged) {
    for (const cellKey of oldCells) {
      const cell = hash.grid.get(cellKey);
      if (cell) {
        cell.delete(object);
        if (cell.size === 0) hash.dirtyCells.add(cellKey);
      }
    }
    for (const cellKey of newCells) {
      if (!hash.grid.has(cellKey)) hash.grid.set(cellKey, new Set());
      hash.grid.get(cellKey).add(object);
    }
  }

  objectData.x = x;
  objectData.y = y;
  objectData.radius = radius;
  objectData.bounds = newBounds;
  objectData.cells = newCellSet;
  return true;
}

describe('SpatialHash', () => {
  const createFixture = () => ({
    spatialHash: new SpatialHash(32), // 32px cell size for testing
    testObjects: {
      bullet: { id: 'bullet1', type: 'bullet' },
      asteroid: { id: 'asteroid1', type: 'asteroid' },
      player: { id: 'player1', type: 'player' },
      enemy: { id: 'enemy1', type: 'enemy' },
    },
  });

  const withInsertedObjects = () => {
    const fixture = createFixture();
    const { spatialHash, testObjects } = fixture;
    spatialHash.insert(testObjects.bullet, 50, 50, 5);
    spatialHash.insert(testObjects.asteroid, 100, 100, 15);
    spatialHash.insert(testObjects.player, 60, 60, 10);
    spatialHash.insert(testObjects.enemy, 200, 200, 12);
    return fixture;
  };

  const withRemovalSetup = () => {
    const fixture = createFixture();
    const { spatialHash, testObjects } = fixture;
    spatialHash.insert(testObjects.bullet, 50, 50, 5);
    spatialHash.insert(testObjects.asteroid, 100, 100, 15);
    return fixture;
  };

  // Optimization: describe.concurrent (independent suites)
  describe.concurrent('Constructor', () => {
    it('should create with default parameters', () => {
      const hash = new SpatialHash();
      expect(hash.baseCellSize).toBe(64);
      expect(hash.cellSize).toBe(64);
      expect(hash.maxObjects).toBe(10);
      expect(hash.maxDepth).toBe(4);
      expect(hash.dynamicResize).toBe(true);
    });

    it('should create with custom parameters', () => {
      const hash = new SpatialHash(128, {
        maxObjects: 20,
        maxDepth: 6,
        dynamicResize: false,
      });
      expect(hash.baseCellSize).toBe(128);
      expect(hash.cellSize).toBe(128);
      expect(hash.maxObjects).toBe(20);
      expect(hash.maxDepth).toBe(6);
      expect(hash.dynamicResize).toBe(false);
    });

    it('should initialize empty collections', () => {
      const { spatialHash } = createFixture();
      expect(spatialHash.grid.size).toBe(0);
      expect(spatialHash.objects.size).toBe(0);
      expect(spatialHash.objectCount).toBe(0);
    });
  });

  describe.concurrent('Insert Operations', () => {
    it('should insert object successfully', () => {
      const { spatialHash, testObjects } = createFixture();
      const result = spatialHash.insert(testObjects.bullet, 50, 50, 5);

      expect(result).toBe(true);
      expect(spatialHash.objectCount).toBe(1);
      expect(spatialHash.objects.has(testObjects.bullet)).toBe(true);

      const objectData = spatialHash.objects.get(testObjects.bullet);
      expect(objectData.x).toBe(50);
      expect(objectData.y).toBe(50);
      expect(objectData.radius).toBe(5);
    });

    it('should not insert same object twice', () => {
      const { spatialHash, testObjects } = createFixture();
      spatialHash.insert(testObjects.bullet, 50, 50, 5);
      const result = spatialHash.insert(testObjects.bullet, 60, 60, 5);

      expect(result).toBe(true); // Should update position
      expect(spatialHash.objectCount).toBe(1); // Count should not increase

      const objectData = spatialHash.objects.get(testObjects.bullet);
      expect(objectData.x).toBe(60); // Position should be updated
      expect(objectData.y).toBe(60);
    });

    it('should place objects in correct grid cells', () => {
      const { spatialHash, testObjects } = createFixture();
      spatialHash.insert(testObjects.bullet, 16, 16, 5);

      // Object at (16,16) with radius 5 should span cells (0,0)
      const key = cellAt(spatialHash, 0, 0);
      expect(spatialHash.grid.has(key)).toBe(true);
      expect(spatialHash.grid.get(key).has(testObjects.bullet)).toBe(true);
    });

    it('should place large objects in multiple cells', () => {
      const { spatialHash, testObjects } = createFixture();
      spatialHash.insert(testObjects.asteroid, 32, 32, 20);

      // Large object at (32,32) with radius 20 should span multiple cells
      const objectData = spatialHash.objects.get(testObjects.asteroid);
      expect(objectData.cells.size).toBeGreaterThan(1);
    });

    it('should update statistics on insert', () => {
      const { spatialHash, testObjects } = createFixture();
      const initialInsertions = spatialHash.stats.insertions;
      spatialHash.insert(testObjects.bullet, 50, 50, 5);

      expect(spatialHash.stats.insertions).toBe(initialInsertions + 1);
    });
  });

  describe.concurrent('Remove Operations', () => {
    it('should remove object successfully', () => {
      const { spatialHash, testObjects } = withRemovalSetup();
      const result = spatialHash.remove(testObjects.bullet);

      expect(result).toBe(true);
      expect(spatialHash.objectCount).toBe(1);
      expect(spatialHash.objects.has(testObjects.bullet)).toBe(false);
    });

    it('should not remove non-existent object', () => {
      const { spatialHash, testObjects } = withRemovalSetup();
      const result = spatialHash.remove(testObjects.player);

      expect(result).toBe(false);
      expect(spatialHash.objectCount).toBe(2); // No change
    });

    it('should remove object from all grid cells', () => {
      const { spatialHash, testObjects } = withRemovalSetup();
      spatialHash.remove(testObjects.asteroid);

      // Check that asteroid is removed from all cells
      for (const cell of spatialHash.grid.values()) {
        expect(cell.has(testObjects.asteroid)).toBe(false);
      }
    });

    it('should mark empty cells as dirty', () => {
      const { spatialHash, testObjects } = withRemovalSetup();
      spatialHash.remove(testObjects.bullet);
      spatialHash.remove(testObjects.asteroid);

      expect(spatialHash.dirtyCells.size).toBeGreaterThan(0);
    });

    it('should update statistics on remove', () => {
      const { spatialHash, testObjects } = withRemovalSetup();
      const initialRemovals = spatialHash.stats.removals;
      spatialHash.remove(testObjects.bullet);

      expect(spatialHash.stats.removals).toBe(initialRemovals + 1);
    });
  });

  describe.concurrent('Update Operations', () => {
    it('should update object position', () => {
      const { spatialHash, testObjects } = createFixture();
      spatialHash.insert(testObjects.bullet, 50, 50, 5);
      const result = spatialHash.update(testObjects.bullet, 100, 100, 5);

      expect(result).toBe(true);
      const objectData = spatialHash.objects.get(testObjects.bullet);
      expect(objectData.x).toBe(100);
      expect(objectData.y).toBe(100);
    });

    it('should update object size', () => {
      const { spatialHash, testObjects } = createFixture();
      spatialHash.insert(testObjects.bullet, 50, 50, 5);
      const result = spatialHash.update(testObjects.bullet, 50, 50, 10);

      expect(result).toBe(true);
      const objectData = spatialHash.objects.get(testObjects.bullet);
      expect(objectData.radius).toBe(10);
    });

    it('should handle cell changes on position update', () => {
      const { spatialHash, testObjects } = createFixture();
      spatialHash.insert(testObjects.bullet, 50, 50, 5);
      // Move object to a different cell
      spatialHash.update(testObjects.bullet, 200, 200, 5);

      const objectData = spatialHash.objects.get(testObjects.bullet);
      expect(objectData.cells.has(cellAt(spatialHash, 6, 6))).toBe(true); // New cell
    });

    it('should insert non-existent object on update', () => {
      const { spatialHash, testObjects } = createFixture();
      spatialHash.insert(testObjects.bullet, 50, 50, 5);
      const result = spatialHash.update(testObjects.player, 50, 50, 8);

      expect(result).toBe(true);
      expect(spatialHash.objectCount).toBe(2);
      expect(spatialHash.objects.has(testObjects.player)).toBe(true);
    });

    it('keeps bounds and cell metadata when movement stays in the same cell range', () => {
      const { spatialHash, testObjects } = createFixture();
      spatialHash.insert(testObjects.bullet, 50, 50, 5);
      const objectData = spatialHash.objects.get(testObjects.bullet);
      const { bounds, cells } = objectData;

      spatialHash.update(testObjects.bullet, 52, 49, 5);

      expect(objectData.bounds).toBe(bounds);
      expect(objectData.cells).toBe(cells);
      expect(objectData).toMatchObject({
        x: 52,
        y: 49,
        radius: 5,
        bounds: { minX: 47, minY: 44, maxX: 57, maxY: 54 },
      });
    });

    it('matches legacy query membership and order across movement and rebucketing', () => {
      const actual = new SpatialHash(32, { dynamicResize: false });
      const reference = new SpatialHash(32, { dynamicResize: false });
      const objects = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
      const initial = [
        [objects[0], 10, 10, 4],
        [objects[1], -20, -15, 9],
        [objects[2], 66, 40, 12],
      ];
      for (const [object, x, y, radius] of initial) {
        actual.insert(object, x, y, radius);
        reference.insert(object, x, y, radius);
      }

      const assertEquivalent = () => {
        expect([...actual.grid.keys()]).toEqual([...reference.grid.keys()]);
        for (const [key, actualCell] of actual.grid) {
          expect([...actualCell]).toEqual([...reference.grid.get(key)]);
        }
        for (const object of objects) {
          const actualData = actual.objects.get(object);
          const referenceData = reference.objects.get(object);
          if (!referenceData) {
            expect(actualData).toBeUndefined();
            continue;
          }
          expect(actualData).toMatchObject({
            x: referenceData.x,
            y: referenceData.y,
            radius: referenceData.radius,
            bounds: referenceData.bounds,
          });
          expect([...actualData.cells]).toEqual([...referenceData.cells]);
        }
        for (const [x, y, radius] of [
          [0, 0, 100],
          [-30, -20, 24],
          [64, 32, 18],
        ]) {
          expect(actual.query(x, y, radius)).toEqual(
            reference.query(x, y, radius)
          );
          expect(actual.query(x, y, radius, { sorted: false })).toEqual(
            reference.query(x, y, radius, { sorted: false })
          );
        }
      };

      const updates = [
        [objects[0], 12, 11, 4], // same range
        [objects[1], -23, -18, 9], // same negative range
        [objects[0], 30, 11, 4], // cross a cell boundary
        [objects[2], 66, 40, 25], // radius changes the range
        [objects[1], -23, -18, 18], // larger negative range
      ];
      for (const [object, x, y, radius] of updates) {
        actual.update(object, x, y, radius);
        legacyUpdate(reference, object, x, y, radius);
        assertEquivalent();
      }

      actual.remove(objects[1]);
      reference.remove(objects[1]);
      assertEquivalent();
      actual.insert(objects[1], -4, -4, 6);
      reference.insert(objects[1], -4, -4, 6);
      assertEquivalent();

      actual.resize(48);
      reference.resize(48);
      assertEquivalent();
    });
  });

  describe.concurrent('Query Operations', () => {
    it('should find nearby objects', () => {
      const { spatialHash, testObjects } = withInsertedObjects();
      const results = spatialHash.query(55, 55, 20);

      expect(results).toContain(testObjects.bullet);
      expect(results).toContain(testObjects.player);
      expect(results).not.toContain(testObjects.enemy); // Too far away
    });

    it('should return empty array when no objects nearby', () => {
      const { spatialHash } = withInsertedObjects();
      const results = spatialHash.query(500, 500, 10);

      expect(results).toEqual([]);
    });

    it('should respect maxResults option', () => {
      const { spatialHash } = withInsertedObjects();
      const results = spatialHash.query(0, 0, 1000, { maxResults: 2 });

      expect(results.length).toBeLessThanOrEqual(2);
    });

    it('should apply filter function', () => {
      const { spatialHash, testObjects } = withInsertedObjects();
      const filter = (obj) => obj.type === 'bullet';
      const results = spatialHash.query(0, 0, 1000, { filter });

      expect(results).toEqual([testObjects.bullet]);
    });

    it.each([32, 96])(
      'returns what the string-key hash returned, in its order (cell %i)',
      (cellSize) => {
        const random = new RandomService(`spatial-hash-reference-${cellSize}`);
        const actual = new SpatialHash(cellSize, { dynamicResize: false });
        const reference = new StringKeyHash(cellSize);
        const objects = Array.from({ length: 60 }, (_, id) => ({ id }));
        // The arena (800 x 600) plus a wide margin on every side, negative
        // coordinates included; radii up to 160 span many cells.
        const place = (object) => {
          const x = random.range(-1200, 2000);
          const y = random.range(-1200, 1800);
          const radius = random.chance(0.2)
            ? random.range(60, 160)
            : random.range(0, 40);
          actual.update(object, x, y, radius);
          reference.update(object, x, y, radius);
        };
        objects.forEach(place);
        let checks = 0;
        for (let i = 0; i < 4000; i += 1) {
          const roll = random.float();
          if (roll < 0.3) place(random.pick(objects));
          else if (roll < 0.35) {
            const object = random.pick(objects);
            actual.remove(object);
            reference.remove(object);
          }
          const x = random.range(-1300, 2100);
          const y = random.range(-1300, 1900);
          const radius = random.range(0, 260);
          const odd = random.chance(0.5);
          const filter = odd ? (object) => object.id % 2 === 1 : undefined;
          const before = actual.stats.objectChecks;
          const got = actual.query(x, y, radius, { filter, sorted: false });
          const want = reference.query(x, y, radius, { filter, sorted: false });
          expect(got).toEqual(want);
          expect(actual.stats.objectChecks - before).toBe(
            reference.objectChecks - checks
          );
          checks = reference.objectChecks;
          expect(actual.query(x, y, radius, { filter })).toEqual(
            reference.query(x, y, radius, { filter })
          );
          checks = reference.objectChecks;
        }
      }
    );

    it('keeps every result past the cell range, where the edge cell holds them', () => {
      const hash = new SpatialHash(96, { dynamicResize: false });
      const far = { id: 'far' };
      const farther = { id: 'farther' };
      hash.insert(far, 2e9, -2e9, 10);
      hash.insert(farther, 3e9, -3e9, 10);
      expect(hash.query(2e9, -2e9, 20)).toEqual([far]);
      expect(hash.query(3e9, -3e9, 20)).toEqual([farther]);
      expect(hash.query(2.5e9, -2.5e9, 20)).toEqual([]);
    });

    it('should update query statistics', () => {
      const { spatialHash } = withInsertedObjects();
      const initialQueries = spatialHash.stats.queries;
      spatialHash.query(50, 50, 20);

      expect(spatialHash.stats.queries).toBe(initialQueries + 1);
      expect(spatialHash.stats.cellHits).toBeGreaterThan(0);
    });
  });

  describe.concurrent('Bounds Calculations', () => {
    // Optimization: beforeAll instead of beforeEach (immutable setup for read-only tests)
    let calculatedBounds;
    let cellsForBounds;
    let boundsHash;

    beforeAll(() => {
      boundsHash = new SpatialHash(32);
      calculatedBounds = boundsHash.calculateBounds(50, 50, 10);
      cellsForBounds = boundsHash.getCellsForBounds({
        minX: 30,
        minY: 30,
        maxX: 70,
        maxY: 70,
      });
    });

    it('should calculate correct bounds for object', () => {
      expect(calculatedBounds).toEqual({
        minX: 40,
        minY: 40,
        maxX: 60,
        maxY: 60,
      });
    });

    it('should get correct cells for bounds', () => {
      expect(cellsForBounds).toHaveLength(9);
      expect(cellsForBounds).toContain(cellAt(boundsHash, 0, 0));
      expect(cellsForBounds).toContain(cellAt(boundsHash, 1, 1));
      expect(cellsForBounds).toContain(cellAt(boundsHash, 2, 2));
    });
  });

  describe.concurrent('Cleanup and Maintenance', () => {
    it('should cleanup empty cells', () => {
      const { spatialHash, testObjects } = withRemovalSetup();
      spatialHash.remove(testObjects.bullet);
      spatialHash.remove(testObjects.asteroid);

      const initialCells = spatialHash.grid.size;
      spatialHash.cleanup();

      expect(spatialHash.grid.size).toBeLessThanOrEqual(initialCells);
      expect(spatialHash.dirtyCells.size).toBe(0);
    });

    it('should clear all objects', () => {
      const { spatialHash } = withRemovalSetup();
      spatialHash.clear();

      expect(spatialHash.grid.size).toBe(0);
      expect(spatialHash.objects.size).toBe(0);
      expect(spatialHash.objectCount).toBe(0);
      expect(spatialHash.dirtyCells.size).toBe(0);
    });

    it('should remove orphaned object data on cleanup', () => {
      const { spatialHash } = withRemovalSetup();
      // Manually corrupt data to test cleanup
      spatialHash.objects.set(
        { id: 'orphan' },
        { x: 0, y: 0, radius: 5, cells: new Set() }
      );
      const initialObjectCount = spatialHash.objects.size;

      spatialHash.cleanup();

      expect(spatialHash.objects.size).toBeLessThan(initialObjectCount);
    });
  });

  describe.concurrent('Dynamic Resizing', () => {
    it('should resize when cells become too crowded', () => {
      const hash = new SpatialHash(64, { maxObjects: 2 });

      // Add many objects to same area to trigger resize
      for (let i = 0; i < 10; i++) {
        hash.insert({ id: `obj${i}` }, 32 + i * 2, 32 + i * 2, 5);
      }

      // Force resize check
      hash.checkDynamicResize();

      expect(hash.stats.dynamicResizes).toBeGreaterThan(0);
    });

    it('should not resize when disabled', () => {
      const hash = new SpatialHash(64, { dynamicResize: false });
      const initialCellSize = hash.cellSize;

      // Add many objects
      for (let i = 0; i < 20; i++) {
        hash.insert({ id: `obj${i}` }, 32 + i * 2, 32 + i * 2, 5);
      }

      hash.checkDynamicResize();

      expect(hash.cellSize).toBe(initialCellSize);
      expect(hash.stats.dynamicResizes).toBe(0);
    });

    it('should preserve all objects after resize', () => {
      const hash = new SpatialHash(64);
      const objects = [];

      // Add objects
      for (let i = 0; i < 10; i++) {
        const obj = { id: `obj${i}` };
        objects.push(obj);
        hash.insert(obj, i * 10, i * 10, 5);
      }

      const initialCount = hash.objectCount;
      hash.resize(32); // Manual resize

      expect(hash.objectCount).toBe(initialCount);
      for (const obj of objects) {
        expect(hash.objects.has(obj)).toBe(true);
      }
    });
  });

  describe.concurrent('Statistics and Validation', () => {
    it('should provide comprehensive statistics', () => {
      const { spatialHash } = withRemovalSetup();
      const stats = spatialHash.getStats();

      expect(stats).toHaveProperty('objectCount');
      expect(stats).toHaveProperty('activeCells');
      expect(stats).toHaveProperty('cellSize');
      expect(stats).toHaveProperty('avgObjectsPerCell');
      expect(stats).toHaveProperty('memoryUsage');
      expect(stats).toHaveProperty('performance');
      expect(stats).toHaveProperty('efficiency');
    });

    it('should validate spatial hash integrity', () => {
      const { spatialHash } = withRemovalSetup();
      const validation = spatialHash.validate();

      expect(validation).toHaveProperty('valid');
      expect(validation).toHaveProperty('errors');
      expect(validation).toHaveProperty('stats');
      expect(validation.valid).toBe(true);
      expect(validation.errors).toEqual([]);
    });

    it('should detect integrity violations', () => {
      const { spatialHash } = withRemovalSetup();
      // Manually corrupt the spatial hash
      spatialHash.objectCount = 999; // Wrong count

      const validation = spatialHash.validate();

      expect(validation.valid).toBe(false);
      expect(validation.errors.length).toBeGreaterThan(0);
    });

    it('should provide meaningful toString representation', () => {
      const { spatialHash } = withRemovalSetup();
      const str = spatialHash.toString();

      expect(str).toContain('SpatialHash');
      expect(str).toContain('objects: 2');
      expect(str).toContain('cells:');
      expect(str).toContain('size: 32');
    });
  });

  describe.concurrent('Edge Cases', () => {
    it('should handle zero radius objects', () => {
      const { spatialHash, testObjects } = createFixture();
      const result = spatialHash.insert(testObjects.bullet, 50, 50, 0);

      expect(result).toBe(true);
      expect(spatialHash.objects.has(testObjects.bullet)).toBe(true);
    });

    it('should handle negative coordinates', () => {
      const { spatialHash, testObjects } = createFixture();
      const result = spatialHash.insert(testObjects.bullet, -50, -50, 10);

      expect(result).toBe(true);
      const results = spatialHash.query(-50, -50, 15);
      expect(results).toContain(testObjects.bullet);
    });

    it('should handle very large coordinates', () => {
      const { spatialHash, testObjects } = createFixture();
      const result = spatialHash.insert(testObjects.bullet, 10000, 10000, 5);

      expect(result).toBe(true);
      const results = spatialHash.query(10000, 10000, 10);
      expect(results).toContain(testObjects.bullet);
    });

    it('should handle objects with very large radius', () => {
      const { spatialHash, testObjects } = createFixture();
      const result = spatialHash.insert(testObjects.asteroid, 100, 100, 1000);

      expect(result).toBe(true);
      const objectData = spatialHash.objects.get(testObjects.asteroid);
      expect(objectData.cells.size).toBeGreaterThan(10); // Should span many cells
    });

    it('should handle empty queries gracefully', () => {
      const { spatialHash } = createFixture();
      spatialHash.clear();
      const results = spatialHash.query(50, 50, 100);

      expect(results).toEqual([]);
    });
  });

  describe.concurrent('Performance Characteristics', () => {
    it('should maintain reasonable memory usage', () => {
      const spatialHash = new SpatialHash(32);
      // Add many objects
      for (let i = 0; i < 1000; i++) {
        spatialHash.insert(
          { id: `obj${i}` },
          testRandom.float() * 1000,
          testRandom.float() * 1000,
          5
        );
      }

      const stats = spatialHash.getStats();

      // Memory usage should be reasonable
      expect(stats.memoryUsage.gridCells).toBeLessThan(10000);
      expect(stats.memoryUsage.objectEntries).toBe(1000);
    });
  });
});
