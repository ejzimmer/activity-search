import type { SortDirection } from '../../lib/sorting.ts';

type SortArrowIconProps = {
  direction: SortDirection;
  width?: string;
};

export function SortArrowIcon({
  direction,
  width = '100%',
}: SortArrowIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      width={width}
      fill="none"
      aria-hidden="true"
    >
      {direction === 'ascending' ? (
        <polyline points="6,15 12,9 18,15" />
      ) : (
        <polyline points="6,9 12,15 18,9" />
      )}
    </svg>
  );
}
