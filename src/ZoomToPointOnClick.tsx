import { useMapEvents } from 'react-leaflet';

export function ZoomToPointOnClick() {
  const map = useMapEvents({
    click: ({ latlng }) => map.setView(latlng, map.getZoom() + 1),
  });
  return null;
}
