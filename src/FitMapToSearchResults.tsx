import { useEffect, useRef } from 'react';
import { useMap } from 'react-leaflet';
import type { LatLng } from './types.ts';

type FitMapToSearchResultsProps = {
  points: LatLng[];
  searchKey: string | null;
};

export function FitMapToSearchResults({
  points,
  searchKey,
}: FitMapToSearchResultsProps) {
  const map = useMap();
  const fittedSearchKey = useRef<string | null>(null);

  useEffect(() => {
    if (searchKey === null || searchKey === fittedSearchKey.current) return;
    if (points.length === 0) {
      fittedSearchKey.current = null;
      return;
    }
    map.fitBounds(points, { padding: [8, 8] });
    fittedSearchKey.current = searchKey;
  }, [map, points, searchKey]);

  return null;
}
