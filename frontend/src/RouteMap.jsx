import {useEffect} from 'react';
import {MapContainer,TileLayer,Polyline,CircleMarker,Popup,useMap} from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
const bengaluru=[12.913,77.57];
function FitRoute({route}){
  const map=useMap();
  useEffect(()=>{if(route.length>1) map.fitBounds(route,{padding:[45,45],maxZoom:16});},[map,JSON.stringify(route)]);
  return null;
}
export default function RouteMap({route=[],latest,path=[]}){
  return <div className="map-wrap"><MapContainer center={bengaluru} zoom={14} scrollWheelZoom className="route-map">
    <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors · <a href="https://routing.openstreetmap.de/about.html">OSRM routing</a> · <a href="https://www.openstreetmap.org/fixthemap">Fix the map</a>' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"/>
    {route.length>1&&<><Polyline positions={route} pathOptions={{color:'#627cf7',weight:6}}/>
      <CircleMarker center={route[0]} radius={6} pathOptions={{color:'#d8e2ff',fillOpacity:1}}><Popup>Origin</Popup></CircleMarker>
      <CircleMarker center={route.at(-1)} radius={7} pathOptions={{color:'#31d9a3',fillOpacity:1}}><Popup>Destination</Popup></CircleMarker></>}
    {path.length>1&&<Polyline positions={path} pathOptions={{color:'#16bf92',weight:4}}/>}
    {latest&&<CircleMarker center={[latest.lat,latest.lng]} radius={9} pathOptions={{color:'#fff',weight:3,fillColor:'#6a7dff',fillOpacity:1}}><Popup>Latest location</Popup></CircleMarker>}
    <FitRoute route={route}/>
  </MapContainer></div>;
}
