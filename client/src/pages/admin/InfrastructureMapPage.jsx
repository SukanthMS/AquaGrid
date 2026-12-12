import L from 'leaflet';
import { MapPin } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMapEvents } from 'react-leaflet';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { InputField, SelectField } from '../../components/common/FormFields';
import { PageHeader } from '../../components/common/PageHeader';
import { EmptyState, LoadingSkeleton } from '../../components/common/States';
import { StatusBadge } from '../../components/common/StatusBadge';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { api, getApiErrorMessage } from '../../services/api';
import { ROLES } from '../../utils/constants';

const PIN_COLORS = {
  ORGANIZATION: '#0B1F3A',
  BUILDING: '#0284C7',
  TANK: '#06B6D4',
  TANKER: '#D97706',
  COMPLAINT: '#E11D48',
};

const createPinIcon = (type) => {
  const color = PIN_COLORS[type] || '#0284C7';
  return L.divIcon({
    className: 'aquagrid-map-pin',
    html: `<div style="width:18px;height:18px;border-radius:9999px;background:${color};border:3px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></div>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });
};

const MapClickSelector = ({ active, onPick }) => {
  useMapEvents({
    click(e) {
      if (active) {
        onPick(e.latlng.lat, e.latlng.lng);
      }
    },
  });
  return null;
};

export const InfrastructureMapPage = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [markers, setMarkers] = useState([]);
  const [unmapped, setUnmapped] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState('');

  const [selectedUnmapped, setSelectedUnmapped] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');

  const isAdmin = user?.role === ROLES.ORG_ADMIN;

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/maps/locations');
      setMarkers(res.data.data.markers || []);
      setUnmapped(res.data.data.unmapped || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const visibleMarkers = useMemo(
    () => (filterType ? markers.filter((m) => m.type === filterType) : markers),
    [markers, filterType]
  );

  // Use first saved coordinate as center; fallback to neutral world view only for viewport framing when 0 saved pins
  const mapCenter = markers.length ? [markers[0].lat, markers[0].lng] : [20.5937, 78.9629];
  const mapZoom = markers.length ? 16 : 5;

  const saveCoordinates = async (e) => {
    e.preventDefault();
    const item = unmapped.find((u) => `${u.type}:${u.id}` === selectedUnmapped);
    if (!item) return;

    try {
      const endpoint =
        item.type === 'BUILDING' ? `/buildings/${item.id}` : `/tanks/${item.id}`;
      await api.put(endpoint, {
        location: { lat: Number(lat), lng: Number(lng) },
      });
      toast.success(`Coordinates saved for ${item.name}`);
      setSelectedUnmapped('');
      setLat('');
      setLng('');
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <div>
      <PageHeader
        title="Water Infrastructure & Incident Map"
        description="OpenStreetMap visualization using only verified saved coordinates for buildings, tanks, tankers, and complaints."
        breadcrumbs={[{ label: 'Location Map' }]}
        actions={
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="">All Layers ({markers.length})</option>
            <option value="BUILDING">Buildings</option>
            <option value="TANK">Water Tanks</option>
            <option value="TANKER">Tanker Deliveries</option>
            <option value="COMPLAINT">Complaints</option>
          </select>
        }
      />

      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2" noPadding>
            <div className="h-[500px] w-full overflow-hidden rounded-xl">
              <MapContainer center={mapCenter} zoom={mapZoom} className="h-full w-full">
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <MapClickSelector
                  active={Boolean(isAdmin && selectedUnmapped)}
                  onPick={(pickedLat, pickedLng) => {
                    setLat(pickedLat.toFixed(6));
                    setLng(pickedLng.toFixed(6));
                  }}
                />
                {visibleMarkers.map((m) => (
                  <Marker key={`${m.type}-${m.id}`} position={[m.lat, m.lng]} icon={createPinIcon(m.type)}>
                    <Popup>
                      <div className="text-xs">
                        <p className="font-bold">{m.title}</p>
                        <p className="text-slate-600">{m.subtitle}</p>
                        <p className="mt-1 text-[10px] text-slate-400">
                          {m.type} • {m.lat.toFixed(5)}, {m.lng.toFixed(5)}
                        </p>
                      </div>
                    </Popup>
                  </Marker>
                ))}
              </MapContainer>
            </div>
          </Card>

          <div className="space-y-4">
            <Card title="Map Legend" subtitle="Active plotted assets & incidents">
              <div className="space-y-2 text-xs">
                {Object.entries(PIN_COLORS).map(([type, color]) => (
                  <div key={type} className="flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <span
                        className="inline-block h-3 w-3 rounded-full"
                        style={{ backgroundColor: color }}
                      />
                      {type}
                    </span>
                    <span className="font-semibold">
                      {markers.filter((m) => m.type === type).length}
                    </span>
                  </div>
                ))}
              </div>
            </Card>

            {isAdmin && (
              <Card
                title="Assign Missing Coordinates"
                subtitle="Select an unmapped building or tank, then enter coordinates or click the map."
              >
                {!unmapped.length ? (
                  <EmptyState
                    icon={MapPin}
                    title="All buildings & tanks mapped"
                    description="Every active building and tank has saved GPS coordinates."
                  />
                ) : (
                  <form onSubmit={saveCoordinates} className="space-y-3">
                    <SelectField
                      label="Unmapped Asset"
                      placeholder="Select building or tank"
                      value={selectedUnmapped}
                      onChange={(e) => setSelectedUnmapped(e.target.value)}
                      options={unmapped.map((u) => ({
                        value: `${u.type}:${u.id}`,
                        label: `[${u.type}] ${u.name}`,
                      }))}
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <InputField
                        label="Latitude"
                        type="number"
                        step="any"
                        value={lat}
                        onChange={(e) => setLat(e.target.value)}
                        required
                      />
                      <InputField
                        label="Longitude"
                        type="number"
                        step="any"
                        value={lng}
                        onChange={(e) => setLng(e.target.value)}
                        required
                      />
                    </div>
                    <Button type="submit" size="sm" className="w-full" disabled={!selectedUnmapped}>
                      Save Coordinates
                    </Button>
                  </form>
                )}
              </Card>
            )}

            {!markers.length && (
              <Card title="No Saved Coordinates">
                <p className="text-xs text-slate-500">
                  AquaGrid never invents GPS coordinates. Enter coordinates in Buildings, Tanks, or
                  using the panel above to plot assets on OpenStreetMap.
                </p>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
