import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';

// Import Leaflet CSS only on client side
if (typeof window !== 'undefined') {
  import('leaflet/dist/leaflet.css');
}

// Dynamically import Leaflet components to avoid SSR issues
const MapContainer = dynamic(
  () => import('react-leaflet').then((mod) => mod.MapContainer),
  { ssr: false }
);
const TileLayer = dynamic(
  () => import('react-leaflet').then((mod) => mod.TileLayer),
  { ssr: false }
);
const Marker = dynamic(
  () => import('react-leaflet').then((mod) => mod.Marker),
  { ssr: false }
);
const Popup = dynamic(
  () => import('react-leaflet').then((mod) => mod.Popup),
  { ssr: false }
);

// O banco de dados e a fonte das coordenadas. Este fallback fica vazio para evitar
// exibir pins de listas antigas quando um bairro ainda nao foi revisado.
const neighborhoodCoordinates = {};

const Map = ({ neighborhoods = [] }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Garantir que neighborhoods seja sempre um array
  const safeNeighborhoods = Array.isArray(neighborhoods) ? neighborhoods : [];

  const getMarkerColor = (status) => {
    switch (status) {
      case 'normal':
        return '#3b82f6'; // blue
      case 'intermitente':
        return '#f59e0b'; // yellow
      case 'falta':
        return '#ef4444'; // red
      default:
        return '#6b7280'; // gray
    }
  };

  const createCustomIcon = (color) => {
    if (typeof window !== 'undefined') {
      const L = require('leaflet');
      return new L.DivIcon({
        className: 'custom-marker',
        html: `<div style="background-color: ${color}; width: 20px; height: 20px; border-radius: 50%; border: 3px solid white; box-shadow: 0 2px 4px rgba(0,0,0,0.3);"></div>`,
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      });
    }
    return null;
  };

  const getStatusText = (status) => {
    switch (status) {
      case 'normal': return 'Normal';
      case 'intermitente': return 'Intermitente';
      case 'falta': return 'Sem Água';
      case 'sem_informacao': return 'Sem Informação';
      default: return 'Status Desconhecido';
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'normal': return 'text-blue-600';
      case 'intermitente': return 'text-orange-600';
      case 'falta': return 'text-red-600';
      case 'sem_informacao': return 'text-gray-600';
      default: return 'text-gray-600';
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-lg">Carregando mapa...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-lg text-red-600">Erro ao carregar dados: {error}</div>
      </div>
    );
  }

  return (
    <div className="h-96 w-full">
      <MapContainer
        center={[-19.8108, -43.1756]} // Centro de João Monlevade
        zoom={13}
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        {safeNeighborhoods.map((neighborhood) => {
          // Usar coordenadas do banco de dados se disponíveis, senão usar coordenadas estáticas
          let coordinates = null;
          
          if (neighborhood.latitude && neighborhood.longitude) {
            // Coordenadas do banco de dados
            coordinates = [parseFloat(neighborhood.latitude), parseFloat(neighborhood.longitude)];
          } else {
            // Fallback para coordenadas estáticas
            coordinates = neighborhoodCoordinates[neighborhood.bairro];
          }
          
          if (!coordinates) {
            console.warn(`Coordinates not found for neighborhood: ${neighborhood.bairro}`);
            return null;
          }

          const icon = createCustomIcon(getMarkerColor(neighborhood.status));
          if (!icon) return null;

          return (
            <Marker
              key={neighborhood.id}
              position={coordinates}
              icon={icon}
            >
              <Popup>
                <div className="p-2">
                  <h3 className="font-bold text-lg">{neighborhood.bairro}</h3>
                  <p className="text-sm">
                    Status: <span className={`font-semibold ${
                      neighborhood.status === 'normal' ? 'text-green-600' :
                      neighborhood.status === 'intermitente' ? 'text-yellow-600' :
                      neighborhood.status === 'falta' ? 'text-red-600' :
                      'text-gray-600'
                    }`}>
                      {neighborhood.status === 'normal' ? 'Normal' :
                       neighborhood.status === 'intermitente' ? 'Intermitente' :
                       neighborhood.status === 'falta' ? 'Sem água' :
                       neighborhood.status === 'sem_informacao' ? 'Sem Informação' :
                       'Desconhecido'}
                    </span>
                  </p>
                  {/* Mostrar coordenadas se disponíveis */}
                  {neighborhood.latitude && neighborhood.longitude && (
                    <p className="text-xs text-gray-500">
                      Coordenadas: {parseFloat(neighborhood.latitude).toFixed(6)}, {parseFloat(neighborhood.longitude).toFixed(6)}
                    </p>
                  )}
                  <p className="text-xs text-gray-500">
                    Última atualização: {new Date(neighborhood.updatedAt).toLocaleString('pt-BR')}
                  </p>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
};

export default Map;
