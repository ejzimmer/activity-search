import { describe, expect, it } from 'vitest';
import {
  createApiSearchParams,
  createFilterSearchKey,
  createNearFilterValues,
  hasActiveFilters,
  NO_FILTERS,
  readActivityQuery,
  writeActivityQuery,
  type ActivityQuery,
  type FilterValues,
} from '../src/activityQuery.ts';
import { DEFAULT_SORT } from '../lib/sorting.ts';

const createQuery = (filters: Partial<FilterValues>) => ({
  page: 1,
  filters: { ...NO_FILTERS, ...filters },
  sort: DEFAULT_SORT,
});

describe('readActivityQuery', () => {
  describe('with an empty URL', () => {
    it('starts on the first page with no filters, newest first', () => {
      expect(readActivityQuery(new URLSearchParams())).toEqual({
        page: 1,
        filters: NO_FILTERS,
        sort: DEFAULT_SORT,
      });
    });
  });

  describe('with a URL that writeActivityQuery wrote', () => {
    it('reads back the same query', () => {
      const query: ActivityQuery = {
        page: 3,
        filters: {
          sportType: 'running',
          name: 'park',
          distanceKm: '20',
          hours: '2',
          minutes: '',
          nearLat: '-37.81000',
          nearLng: '144.96000',
        },
        sort: { column: 'distance', direction: 'ascending' },
      };
      const url = new URL('https://example.com/');
      writeActivityQuery(url, query);
      expect(readActivityQuery(url.searchParams)).toEqual(query);
    });
  });
});

describe('createApiSearchParams', () => {
  describe('with a distance in kilometres', () => {
    it('sends it in metres', () => {
      expect(
        createApiSearchParams(createQuery({ distanceKm: '20.5' })).get(
          'distance',
        ),
      ).toBe('20500');
    });
  });

  describe('with hours and minutes', () => {
    it('sends the duration in seconds', () => {
      expect(
        createApiSearchParams(createQuery({ hours: '1', minutes: '45' })).get(
          'duration',
        ),
      ).toBe('6300');
    });

    describe('when only minutes are filled in', () => {
      it('sends the minutes in seconds', () => {
        expect(
          createApiSearchParams(createQuery({ minutes: '90' })).get('duration'),
        ).toBe('5400');
      });
    });
  });

  describe('with a name', () => {
    it('sends it trimmed', () => {
      expect(
        createApiSearchParams(createQuery({ name: '  park ' })).get('name'),
      ).toBe('park');
    });
  });

  describe('with a point to be near', () => {
    it('sends its latitude and longitude', () => {
      const params = createApiSearchParams(
        createQuery(createNearFilterValues({ lat: -37.8136, lng: 144.9631 })),
      );
      expect([params.get('lat'), params.get('lng')]).toEqual([
        '-37.8136',
        '144.9631',
      ]);
    });
  });

  describe('with a sort', () => {
    it('sends the column and direction', () => {
      const params = createApiSearchParams({
        ...createQuery({}),
        sort: { column: 'movingTime', direction: 'ascending' },
      });
      expect([params.get('sort'), params.get('order')]).toEqual([
        'movingTime',
        'ascending',
      ]);
    });
  });
});

describe('createNearFilterValues', () => {
  it('rounds the point to five decimal places', () => {
    expect(
      createNearFilterValues({ lat: -37.813628, lng: 144.963058 }),
    ).toEqual({ nearLat: '-37.81363', nearLng: '144.96306' });
  });
});

describe('createFilterSearchKey', () => {
  describe('for filters that send the API the same search', () => {
    it('gives the same key', () => {
      expect(
        createFilterSearchKey({ ...NO_FILTERS, name: ' parkrun ', hours: '0' }),
      ).toBe(createFilterSearchKey({ ...NO_FILTERS, name: 'parkrun' }));
    });
  });

  describe('for filters that send the API different searches', () => {
    it('gives different keys', () => {
      expect(
        createFilterSearchKey({ ...NO_FILTERS, name: 'parkrun' }),
      ).not.toBe(
        createFilterSearchKey({
          ...NO_FILTERS,
          name: 'parkrun',
          distanceKm: '5',
        }),
      );
    });
  });
});

describe('hasActiveFilters', () => {
  describe('when a filter is filled in', () => {
    it('is true', () => {
      expect(hasActiveFilters(createQuery({ sportType: 'running' }))).toBe(
        true,
      );
    });
  });

  describe('when only the sort has changed', () => {
    it('is false', () => {
      expect(
        hasActiveFilters({
          ...createQuery({}),
          sort: { column: 'name', direction: 'ascending' },
        }),
      ).toBe(false);
    });
  });

  describe('when the only values typed in filter nothing', () => {
    it('is false', () => {
      expect(
        hasActiveFilters(createQuery({ name: '  ', hours: '0', minutes: '' })),
      ).toBe(false);
    });
  });
});
