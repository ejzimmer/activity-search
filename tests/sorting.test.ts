import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SORT,
  parseActivitySort,
  writeActivitySort,
} from '../lib/sorting.ts';

describe('parseActivitySort', () => {
  describe('with no sort', () => {
    it('sorts newest first', () => {
      expect(parseActivitySort(new URLSearchParams())).toEqual(DEFAULT_SORT);
    });
  });

  describe('with a column nobody can sort by', () => {
    it('sorts newest first', () => {
      expect(
        parseActivitySort(
          new URLSearchParams({ sort: 'id', order: 'ascending' }),
        ),
      ).toEqual(DEFAULT_SORT);
    });
  });

  describe('with a column but no direction', () => {
    describe('when the column holds text', () => {
      it('sorts A to Z', () => {
        expect(
          parseActivitySort(new URLSearchParams({ sort: 'name' })),
        ).toEqual({ column: 'name', direction: 'ascending' });
      });
    });

    describe('when the column holds a measurement', () => {
      it('sorts biggest first', () => {
        expect(
          parseActivitySort(new URLSearchParams({ sort: 'distance' })),
        ).toEqual({ column: 'distance', direction: 'descending' });
      });
    });
  });
});

describe('writeActivitySort', () => {
  describe('with the default sort', () => {
    it('leaves the sort out of the URL', () => {
      const params = new URLSearchParams({ sort: 'name', order: 'ascending' });
      writeActivitySort(params, DEFAULT_SORT);
      expect(params.toString()).toBe('');
    });
  });

  describe('with any other sort', () => {
    it('writes a sort that parseActivitySort reads back', () => {
      const sort = { column: 'elevation', direction: 'ascending' } as const;
      const params = new URLSearchParams();
      writeActivitySort(params, sort);
      expect(parseActivitySort(params)).toEqual(sort);
    });
  });
});
