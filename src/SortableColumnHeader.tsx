import './SortableColumnHeader.css';
import {
  chooseFirstSortDirection,
  type ActivitySort,
  type SortColumn,
} from '../lib/sorting.ts';
import { SortArrowIcon } from './icons/SortArrowIcon.tsx';

type SortableColumnHeaderProps = {
  label: string;
  column: SortColumn;
  sort: ActivitySort;
  isNumeric?: boolean;
  onSortChange: (sort: ActivitySort) => void;
};

function toggleSortDirection(sort: ActivitySort): ActivitySort {
  return {
    ...sort,
    direction: sort.direction === 'ascending' ? 'descending' : 'ascending',
  };
}

export function SortableColumnHeader({
  label,
  column,
  sort,
  isNumeric = false,
  onSortChange,
}: SortableColumnHeaderProps) {
  const isSorted = sort.column === column;
  const sortByThisColumn = () =>
    onSortChange(
      isSorted
        ? toggleSortDirection(sort)
        : { column, direction: chooseFirstSortDirection(column) },
    );

  return (
    <th
      scope="col"
      className={
        isNumeric ? 'sortable-column-header num' : 'sortable-column-header'
      }
      aria-sort={isSorted ? sort.direction : undefined}
    >
      <button type="button" onClick={sortByThisColumn}>
        {label}
        <span className="sort-arrow">
          {isSorted && <SortArrowIcon direction={sort.direction} />}
        </span>
      </button>
    </th>
  );
}
