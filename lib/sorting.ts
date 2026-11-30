export const SORT_COLUMNS = [
  'date',
  'name',
  'type',
  'distance',
  'movingTime',
  'elevation',
] as const;

export type SortColumn = (typeof SORT_COLUMNS)[number];
export type SortDirection = 'ascending' | 'descending';

export interface ActivitySort {
  column: SortColumn;
  direction: SortDirection;
}

export const DEFAULT_SORT: ActivitySort = {
  column: 'date',
  direction: 'descending',
};

/** Text reads best A to Z first; dates and measurements read best newest or biggest first. */
export function chooseFirstSortDirection(column: SortColumn): SortDirection {
  return column === 'name' || column === 'type' ? 'ascending' : 'descending';
}

function isSortColumn(text: string | null): text is SortColumn {
  return SORT_COLUMNS.some((column) => column === text);
}

function isSortDirection(text: string | null): text is SortDirection {
  return text === 'ascending' || text === 'descending';
}

export function parseActivitySort(params: URLSearchParams): ActivitySort {
  const column = params.get('sort');
  const direction = params.get('order');
  if (!isSortColumn(column)) return DEFAULT_SORT;
  return {
    column,
    direction: isSortDirection(direction)
      ? direction
      : chooseFirstSortDirection(column),
  };
}

export function writeActivitySort(
  params: URLSearchParams,
  { column, direction }: ActivitySort,
) {
  if (column === DEFAULT_SORT.column && direction === DEFAULT_SORT.direction) {
    params.delete('sort');
    params.delete('order');
    return;
  }
  params.set('sort', column);
  params.set('order', direction);
}
