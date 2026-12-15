import React, {useEffect, useRef, useState} from 'react';
import {Button} from './shared';

const tileUrl = process.env.MASARI_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const attribution = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

// Leaflet owns only the map canvas; React owns selection, forms, readings and error states.
export function GeoMap({points = [], line = [], onSelect, onPick, selectedKey, id = 'live-map', height = 460}) {
  const host = useRef(null), map = useRef(null), layers = useRef(new Map()), route = useRef(null);
  const tiles = useRef(null), focusedKey = useRef(null);
  const handlers = useRef({onSelect,onPick});
  handlers.current = {onSelect,onPick};
  const [tileError,setTileError] = useState(false);
  useEffect(() => {
    if (!window.L) return;
    const instance = L.map(host.current).setView([13.9667,44.1833],13);
    map.current = instance;
    tiles.current = L.tileLayer(tileUrl,{maxZoom:19,attribution})
      .on('tileerror',() => setTileError(true))
      .on('load',() => {
        if (host.current?.querySelector('.leaflet-tile-loaded')) setTileError(false);
      }).addTo(instance);
    instance.on('click',e => handlers.current.onPick?.(e.latlng));
    route.current = L.polyline([], {color:'#38bdf8',weight:4,dashArray:'8 6'}).addTo(instance);
    const observer = new ResizeObserver(() => instance.invalidateSize());
    observer.observe(host.current);
    return () => {observer.disconnect(); layers.current.clear(); instance.remove(); map.current=null; tiles.current=null;};
  },[]);
  useEffect(() => {
    if (!map.current) return;
    const keep = new Set();
    for (const point of points) {
      if (point.lat == null || point.lng == null || !Number.isFinite(Number(point.lat)) || !Number.isFinite(Number(point.lng))) continue;
      const key = String(point.key); keep.add(key);
      let marker = layers.current.get(key);
      const color = point.kind === 'sos' ? '#dc2626' : point.kind === 'landmark' ? '#d97706' : point.stale ? '#64748b' : '#2563eb';
      const selected = key === selectedKey;
      if (!marker) {
        marker = L.circleMarker([point.lat,point.lng],{radius:point.kind === 'landmark' ? 6 : 10,weight:3,fillOpacity:0.85,color,fillColor:color}).addTo(map.current);
        marker.on('click',() => handlers.current.onSelect?.(marker.point));
        layers.current.set(key,marker);
      }
      marker.point = point;
      marker.setLatLng([point.lat,point.lng]).setRadius(selected ? 14 : point.kind === 'landmark' ? 6 : 10)
        .setStyle({color,fillColor:color,weight:selected ? 5 : 3});
      const element = marker.getElement();
      if (element && element.getAttribute('aria-label') !== point.label) {
        const label = document.createElement('div'); label.dir = 'rtl'; label.textContent = point.label;
        marker.bindPopup(label);
        element.dataset.mapKey = key; element.setAttribute('aria-label',point.label);
      }
      if (element) {
        element.setAttribute('role','button'); element.setAttribute('tabindex','0');
        if (point.driverId) element.setAttribute('aria-pressed',String(selected));
        element.onkeydown = event => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          marker.fire('click');
        };
      }
    }
    for (const [key,marker] of layers.current) if (!keep.has(key)) {marker.remove(); layers.current.delete(key);}
    const selected = layers.current.get(selectedKey);
    if (!selected) focusedKey.current = null;
    else if (focusedKey.current !== selectedKey) {
      map.current.panTo(selected.getLatLng(), {animate:false});
      focusedKey.current = selectedKey;
    }
  },[points,selectedKey]);
  useEffect(() => {route.current?.setLatLngs(line.map(p => Array.isArray(p) ? p : [p.lat,p.lng]));},[line]);
  return <div id={`${id}-container`}>
    {!window.L && <p role="alert">تعذر تحميل Leaflet؛ الإحداثيات النصية متاحة أدناه.</p>}
    {tileError && <div id={`${id === 'live-map' ? 'map' : id}-tiles-state`} role="status" className="text-red-600 text-sm my-2">تعذّر تحميل خلفية الخريطة. تبقى العلامات وبيانات الرصد متاحة. <Button onClick={() => {setTileError(false); tiles.current?.redraw();}}>إعادة المحاولة</Button></div>}
    <div id={id} ref={host} style={{height}} className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-slate-100"/>
  </div>;
}
