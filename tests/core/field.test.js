import { afterEach, describe, expect, it } from 'vitest';
import {
  field,
  fieldFromSearch,
  isDefaultField,
  setField,
} from '../../src/core/field.js';

describe('the field', () => {
  afterEach(() => setField());

  it('with nothing given is today’s 800×600 with wrap', () => {
    setField({ width: 1600, height: 1200, edges: 'walls' });
    setField();
    expect(field).toEqual({
      width: 800,
      height: 600,
      edges: 'wrap',
      halfWidth: 400,
      halfHeight: 300,
    });
    expect(isDefaultField(field)).toBe(true);
  });

  it('the dev address asks for a size and an edge', () => {
    expect(fieldFromSearch('?arena=1600x1200&edges=walls')).toEqual({
      width: 1600,
      height: 1200,
      edges: 'walls',
    });
    expect(fieldFromSearch('?edges=walls')).toEqual({
      width: 800,
      height: 600,
      edges: 'walls',
    });
    expect(fieldFromSearch('?arena=2000x1000')).toEqual({
      width: 2000,
      height: 1000,
      edges: 'wrap',
    });
  });

  it.each([
    ['nothing', ''],
    ['today’s field', '?arena=800x600&edges=wrap'],
    ['a size under today’s', '?arena=400x300'],
    ['an absurd size', '?arena=100000x1200'],
    ['a size it cannot read', '?arena=big'],
    ['an unknown edge', '?edges=bounce'],
  ])('falls back to today’s field for %s', (_name, search) => {
    expect(fieldFromSearch(search)).toBeNull();
  });
});
