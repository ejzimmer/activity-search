import './ActivitiesTable.css';
import type { ActivitySort } from '../lib/sorting.ts';
import { ActivityName } from './ActivityName.tsx';
import { SortableColumnHeader } from './SortableColumnHeader.tsx';
import type { Activity } from './types.ts';
import {
  formatDate,
  formatDistance,
  formatDuration,
  formatElevation,
  formatSportType,
} from './format.ts';

type ActivitiesTableProps = {
  activities: Activity[];
  isLoading: boolean;
  selectedActivityId: string | null;
  onSelectActivity: (activityId: string) => void;
  sort: ActivitySort;
  onSortChange: (sort: ActivitySort) => void;
};

export function ActivitiesTable({
  activities,
  isLoading,
  selectedActivityId,
  onSelectActivity,
  sort,
  onSortChange,
}: ActivitiesTableProps) {
  const sortProps = { sort, onSortChange };
  return (
    <div className="table-wrap" aria-busy={isLoading}>
      <table>
        <caption className="visually-hidden">Your activities</caption>
        <thead>
          <tr>
            <SortableColumnHeader label="Date" column="date" {...sortProps} />
            <SortableColumnHeader label="Name" column="name" {...sortProps} />
            <SortableColumnHeader label="Type" column="type" {...sortProps} />
            <SortableColumnHeader
              label="Distance"
              column="distance"
              isNumeric
              {...sortProps}
            />
            <SortableColumnHeader
              label="Moving time"
              column="movingTime"
              isNumeric
              {...sortProps}
            />
            <SortableColumnHeader
              label="Elevation"
              column="elevation"
              isNumeric
              {...sortProps}
            />
          </tr>
        </thead>
        <tbody>
          {activities.map((activity) => (
            <tr
              key={activity.id}
              className={
                activity.id === selectedActivityId ? 'selected' : undefined
              }
            >
              <td>{formatDate(activity.start_date)}</td>
              <th scope="row">
                <ActivityName
                  activity={activity}
                  isSelected={activity.id === selectedActivityId}
                  onSelect={onSelectActivity}
                />
              </th>
              <td>{formatSportType(activity.sport_type)}</td>
              <td className="num">{formatDistance(activity.distance_m)}</td>
              <td className="num">{formatDuration(activity.moving_time_s)}</td>
              <td className="num">
                {formatElevation(activity.elevation_gain_m)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
