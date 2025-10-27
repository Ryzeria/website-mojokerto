// ===== GLOBAL VARIABLES =====
let map;
let currentBasemap = 'OpenStreetMap';
let layers = {
    boundaries: {},
    roads: {},
    worship: {}
};

// Measurement variables
let isMeasuring = false;
let measurementPoints = [];
let measurementPolyline = null;
let measurementMarkers = [];
let totalDistance = 0;

// Geolocation variables
let userLocationMarker = null;
let userLocationCircle = null;

// Loading state
let loadingCount = 0;
const totalLayers = 6;

// Color schemes
const populationColors = [
    { max: 20000, color: '#ffffb2' },
    { max: 40000, color: '#fed976' },
    { max: 60000, color: '#feb24c' },
    { max: 80000, color: '#fd8d3c' },
    { max: 100000, color: '#f03b20' },
    { max: Infinity, color: '#bd0026' }
];

const roadColors = {
    'Jalan Arteri': { color: '#e74c3c', weight: 4 },
    'Jalan Kolektor': { color: '#f39c12', weight: 3 },
    'Jalan Lokal': { color: '#3498db', weight: 2 },
    'Jalan Lingkungan': { color: '#95a5a6', weight: 1.5 }
};

const worshipIcons = {
    'Masjid': { icon: 'fa-mosque', color: '#27ae60' },
    'Gereja': { icon: 'fa-church', color: '#e74c3c' },
    'Pura': { icon: 'fa-place-of-worship', color: '#f39c12' },
    'Vihara': { icon: 'fa-om', color: '#e67e22' },
    'Klenteng': { icon: 'fa-torii-gate', color: '#d35400' }
};

// ===== INITIALIZATION =====
document.addEventListener('DOMContentLoaded', function() {
    initMap();
    loadAllLayers();
    loadDarkModePreference();
});

function initMap() {
    map = L.map('map', {
        center: [-7.4667, 112.4333],
        zoom: 11,
        zoomControl: false
    });

    L.control.zoom({
        position: 'topright'
    }).addTo(map);

    L.control.scale({
        position: 'bottomleft',
        imperial: false,
        metric: true
    }).addTo(map);

    // Basemap definitions
    const basemaps = {
        'OpenStreetMap': L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap contributors'
        }),
        'CartoDB Positron': L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap, © CartoDB'
        }),
        'CartoDB Dark': L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap, © CartoDB'
        }),
        'Esri WorldImagery': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
            attribution: '© Esri'
        }),
        'Esri WorldTopoMap': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}', {
            attribution: '© Esri'
        }),
        'Esri WorldStreetMap': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
            attribution: '© Esri'
        }),
        'Esri WorldGrayCanvas': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
            attribution: '© Esri'
        }),
        'OpenTopoMap': L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenTopoMap contributors'
        }),
        'Stamen Terrain': L.tileLayer('https://tiles.stadiamaps.com/tiles/stamen_terrain/{z}/{x}/{y}.png', {
            attribution: '© Stamen Design'
        }),
        'Stamen Watercolor': L.tileLayer('https://tiles.stadiamaps.com/tiles/stamen_watercolor/{z}/{x}/{y}.jpg', {
            attribution: '© Stamen Design'
        })
    };

    window.basemaps = basemaps;
    basemaps[currentBasemap].addTo(map);

    // Populate basemap list
    const basemapList = document.getElementById('basemapList');
    Object.keys(basemaps).forEach(name => {
        const item = document.createElement('div');
        item.className = 'basemap-item' + (name === currentBasemap ? ' active' : '');
        item.innerHTML = `<i class="fas fa-map"></i> ${name}`;
        item.onclick = () => changeBasemap(name);
        basemapList.appendChild(item);
    });

    // Update coordinates on mouse move
    map.on('mousemove', function(e) {
        const lat = e.latlng.lat.toFixed(6);
        const lng = e.latlng.lng.toFixed(6);
        const utm = latLngToUTM(e.latlng.lat, e.latlng.lng);

        document.getElementById('coordLat').textContent = lat;
        document.getElementById('coordLng').textContent = lng;
        document.getElementById('coordE').textContent = utm.easting;
        document.getElementById('coordN').textContent = utm.northing;
    });

    // Map click event for measurement
    map.on('click', function(e) {
        if (isMeasuring) {
            addMeasurementPoint(e.latlng);
        }
    });
}

// ===== UTILITY FUNCTIONS =====
function incrementLoading() {
    loadingCount++;
    if (loadingCount >= totalLayers) {
        setTimeout(() => {
            document.getElementById('loadingOverlay').classList.add('hidden');
        }, 500);
    }
}

function latLngToUTM(lat, lng) {
    const zone = 49;
    const a = 6378137.0;
    const e = 0.081819191;
    const k0 = 0.9996;

    const latRad = lat * Math.PI / 180;
    const lngRad = lng * Math.PI / 180;
    const lngOrigin = ((zone - 1) * 6 - 180 + 3) * Math.PI / 180;

    const N = a / Math.sqrt(1 - e * e * Math.sin(latRad) * Math.sin(latRad));
    const T = Math.tan(latRad) * Math.tan(latRad);
    const C = e * e * Math.cos(latRad) * Math.cos(latRad) / (1 - e * e);
    const A = Math.cos(latRad) * (lngRad - lngOrigin);

    const M = a * ((1 - e * e / 4 - 3 * e * e * e * e / 64) * latRad -
        (3 * e * e / 8 + 3 * e * e * e * e / 32) * Math.sin(2 * latRad) +
        (15 * e * e * e * e / 256) * Math.sin(4 * latRad));

    const easting = k0 * N * (A + (1 - T + C) * A * A * A / 6 +
        (5 - 18 * T + T * T + 72 * C) * A * A * A * A * A / 120) + 500000;

    const northing = k0 * (M + N * Math.tan(latRad) * (A * A / 2 +
        (5 - T + 9 * C + 4 * C * C) * A * A * A * A / 24 +
        (61 - 58 * T + T * T) * A * A * A * A * A * A / 720));

    return { easting: easting.toFixed(2), northing: northing.toFixed(2) };
}

function getPopulationColor(pop) {
    for (let i = 0; i < populationColors.length; i++) {
        if (pop <= populationColors[i].max) {
            return populationColors[i].color;
        }
    }
    return populationColors[populationColors.length - 1].color;
}

function createWorshipIcon(type) {
    const worship = worshipIcons[type] || { icon: 'fa-place-of-worship', color: '#3498db' };
    return L.divIcon({
        html: `<i class="fas ${worship.icon}" style="color: ${worship.color}; font-size: 20px;"></i>`,
        className: 'custom-icon',
        iconSize: [25, 25],
        iconAnchor: [12, 12]
    });
}

// ===== NOTIFICATION SYSTEM =====
function showNotification(message, type = 'info') {
    const notification = document.getElementById('notification');
    const notificationText = document.getElementById('notificationText');
    const icon = notification.querySelector('i');
    
    notificationText.textContent = message;
    notification.className = `notification ${type} show`;
    
    if (type === 'success') {
        icon.className = 'fas fa-check-circle';
    } else {
        icon.className = 'fas fa-info-circle';
    }
    
    setTimeout(() => {
        notification.classList.remove('show');
    }, 3000);
}

// ===== LAYER LOADING FUNCTIONS =====
function loadAllLayers() {
    loadBoundaryLayer('KabupatenMojokerto', 'KabupatenMojokerto.json');
    loadBoundaryLayer('KotaMojokerto', 'KotaMojokerto.json');
    loadRoadLayer('KabupatenMojokerto', 'JalanKabupatenMojokerto.json');
    loadRoadLayer('KotaMojokerto', 'JalanKotaMojokerto.json');
    loadWorshipLayer('KabupatenMojokerto', 'SaranaIbadahKabupatenMojokerto.json');
    loadWorshipLayer('KotaMojokerto', 'SaranaIbadahKotaMojokerto.json');
}

function loadBoundaryLayer(wilayah, filename) {
    fetch(`GeoJSON/${wilayah}/${filename}`)
        .then(response => response.json())
        .then(data => {
            const layerGroup = L.layerGroup();
            
            L.geoJSON(data, {
                style: feature => ({
                    fillColor: getPopulationColor(feature.properties.Jumlah_Pen || 0),
                    weight: 2,
                    opacity: 1,
                    color: wilayah === 'KabupatenMojokerto' ? '#1e88e5' : '#e65100',
                    fillOpacity: 0.6
                }),
                onEachFeature: (feature, layer) => {
                    const props = feature.properties;
                    const popupContent = `
                        <div class="popup-title">${props.WADMKC || 'Kecamatan'}</div>
                        <div class="popup-info">
                            <div class="popup-row">
                                <span class="popup-label">Kecamatan:</span>
                                <span class="popup-value">${props.WADMKC || '-'}</span>
                            </div>
                            <div class="popup-row">
                                <span class="popup-label">Jumlah Penduduk:</span>
                                <span class="popup-value">${(props.Jumlah_Pen || 0).toLocaleString('id-ID')} jiwa</span>
                            </div>
                            <div class="popup-row">
                                <span class="popup-label">Luas Wilayah:</span>
                                <span class="popup-value">${(props.Luas || props.Shape_Area || 0).toFixed(2)} km²</span>
                            </div>
                        </div>
                    `;
                    layer.bindPopup(popupContent);
                    
                    layer.kecamatanName = props.WADMKC;
                    layer.wilayahType = wilayah;
                    
                    layer.on('mouseover', function() {
                        this.setStyle({
                            weight: 3,
                            fillOpacity: 0.8
                        });
                    });
                    
                    layer.on('mouseout', function() {
                        this.setStyle({
                            weight: 2,
                            fillOpacity: 0.6
                        });
                    });
                }
            }).addTo(layerGroup);
            
            layers.boundaries[wilayah] = layerGroup;
            layerGroup.addTo(map);
            updateKecamatanFilter();
            updateLayerPanel();
            updateLegend();
            incrementLoading();
        })
        .catch(err => {
            console.error(`Error loading ${filename}:`, err);
            incrementLoading();
        });
}

function loadRoadLayer(wilayah, filename) {
    fetch(`GeoJSON/${wilayah}/${filename}`)
        .then(response => response.json())
        .then(data => {
            const roadTypes = {};
            
            data.features.forEach(feature => {
                const type = feature.properties.REMARK || 'Jalan Lainnya';
                if (!roadTypes[type]) {
                    roadTypes[type] = L.layerGroup();
                }
                
                const style = roadColors[type] || { color: '#7f8c8d', weight: 2 };
                
                L.geoJSON(feature, {
                    style: style,
                    onEachFeature: (feature, layer) => {
                        const props = feature.properties;
                        const popupContent = `
                            <div class="popup-title">Informasi Jalan</div>
                            <div class="popup-info">
                                <div class="popup-row">
                                    <span class="popup-label">Jenis Jalan:</span>
                                    <span class="popup-value">${props.REMARK || '-'}</span>
                                </div>
                                <div class="popup-row">
                                    <span class="popup-label">Panjang:</span>
                                    <span class="popup-value">${(props.Panjang || props.Shape_Leng || 0).toFixed(2)} m</span>
                                </div>
                            </div>
                        `;
                        layer.bindPopup(popupContent);
                    }
                }).addTo(roadTypes[type]);
            });
            
            if (!layers.roads[wilayah]) {
                layers.roads[wilayah] = {};
            }
            
            Object.keys(roadTypes).forEach(type => {
                layers.roads[wilayah][type] = roadTypes[type];
                roadTypes[type].addTo(map);
            });
            
            updateLayerPanel();
            incrementLoading();
        })
        .catch(err => {
            console.error(`Error loading ${filename}:`, err);
            incrementLoading();
        });
}

function loadWorshipLayer(wilayah, filename) {
    fetch(`GeoJSON/${wilayah}/${filename}`)
        .then(response => response.json())
        .then(data => {
            const worshipTypes = {};
            
            data.features.forEach(feature => {
                const type = feature.properties.REMARK || 'Tempat Ibadah Lainnya';
                if (!worshipTypes[type]) {
                    worshipTypes[type] = L.layerGroup();
                }
                
                L.geoJSON(feature, {
                    pointToLayer: (feature, latlng) => {
                        return L.marker(latlng, {
                            icon: createWorshipIcon(type)
                        });
                    },
                    onEachFeature: (feature, layer) => {
                        const props = feature.properties;
                        const popupContent = `
                            <div class="popup-title">${type}</div>
                            <div class="popup-info">
                                <div class="popup-row">
                                    <span class="popup-label">Jenis:</span>
                                    <span class="popup-value">${props.REMARK || '-'}</span>
                                </div>
                                <div class="popup-row">
                                    <span class="popup-label">Nama:</span>
                                    <span class="popup-value">${props.NAMA || '-'}</span>
                                </div>
                            </div>
                        `;
                        layer.bindPopup(popupContent);
                    }
                }).addTo(worshipTypes[type]);
            });
            
            if (!layers.worship[wilayah]) {
                layers.worship[wilayah] = {};
            }
            
            Object.keys(worshipTypes).forEach(type => {
                layers.worship[wilayah][type] = worshipTypes[type];
                worshipTypes[type].addTo(map);
            });
            
            updateLayerPanel();
            incrementLoading();
        })
        .catch(err => {
            console.error(`Error loading ${filename}:`, err);
            incrementLoading();
        });
}

// ===== LAYER CONTROL FUNCTIONS =====
function updateLayerPanel() {
    const container = document.getElementById('layerGroups');
    container.innerHTML = '';
    
    const boundaryGroup = createLayerGroup('Batas Wilayah Kecamatan', 'boundaries');
    container.appendChild(boundaryGroup);
    
    const roadGroup = createLayerGroup('Jaringan Jalan', 'roads');
    container.appendChild(roadGroup);
    
    const worshipGroup = createLayerGroup('Tempat Ibadah', 'worship');
    container.appendChild(worshipGroup);
}

function createLayerGroup(title, category) {
    const group = document.createElement('div');
    group.className = 'layer-group';
    
    const header = document.createElement('div');
    header.className = 'layer-group-header';
    header.innerHTML = `<span><i class="fas fa-layer-group"></i> ${title}</span><i class="fas fa-chevron-down"></i>`;
    header.onclick = function() {
        this.classList.toggle('collapsed');
        content.classList.toggle('hidden');
    };
    
    const content = document.createElement('div');
    content.className = 'layer-group-content';
    
    if (category === 'boundaries') {
        Object.keys(layers.boundaries).forEach(wilayah => {
            const item = createBoundaryItem(wilayah);
            content.appendChild(item);
        });
    } else if (category === 'roads') {
        Object.keys(layers.roads).forEach(wilayah => {
            Object.keys(layers.roads[wilayah]).forEach(type => {
                const item = createRoadItem(wilayah, type);
                content.appendChild(item);
            });
        });
    } else if (category === 'worship') {
        Object.keys(layers.worship).forEach(wilayah => {
            Object.keys(layers.worship[wilayah]).forEach(type => {
                const item = createWorshipItem(wilayah, type);
                content.appendChild(item);
            });
        });
    }
    
    group.appendChild(header);
    group.appendChild(content);
    return group;
}

function createBoundaryItem(wilayah) {
    const item = document.createElement('div');
    const layerObj = layers.boundaries[wilayah];
    const isVisible = map.hasLayer(layerObj);
    const color = wilayah === 'KabupatenMojokerto' ? '#1e88e5' : '#e65100';
    const label = wilayah === 'KabupatenMojokerto' ? 'Kabupaten Mojokerto' : 'Kota Mojokerto';
    
    item.innerHTML = `
        <div class="layer-item">
            <label class="layer-checkbox">
                <input type="checkbox" ${isVisible ? 'checked' : ''} onchange="toggleLayer('boundaries', '${wilayah}')">
                <div class="layer-color" style="background: ${color};"></div>
                <span>${label}</span>
            </label>
            <div class="layer-controls">
                <button onclick="zoomToLayer('boundaries', '${wilayah}')" title="Zoom ke wilayah ini"><i class="fas fa-search-plus"></i></button>
            </div>
        </div>
        <div class="opacity-control">
            <label>Opacity: <span id="opacity-boundaries-${wilayah}">60</span>%</label>
            <input type="range" min="0" max="100" value="60" 
                onchange="changeOpacity('boundaries', '${wilayah}', this.value)">
        </div>
    `;
    return item;
}

function createRoadItem(wilayah, type) {
    const item = document.createElement('div');
    const layerObj = layers.roads[wilayah][type];
    const isVisible = map.hasLayer(layerObj);
    const style = roadColors[type] || { color: '#7f8c8d' };
    const label = `${type} (${wilayah === 'KabupatenMojokerto' ? 'Kab.' : 'Kota'})`;
    
    item.innerHTML = `
        <div class="layer-item">
            <label class="layer-checkbox">
                <input type="checkbox" ${isVisible ? 'checked' : ''} onchange="toggleLayer('roads', '${wilayah}', '${type}')">
                <div class="layer-color" style="background: ${style.color}; height: ${style.weight * 2}px;"></div>
                <span>${label}</span>
            </label>
            <div class="layer-controls">
                <button onclick="zoomToLayer('roads', '${wilayah}', '${type}')" title="Zoom ke layer jalan ini"><i class="fas fa-search-plus"></i></button>
            </div>
        </div>
        <div class="opacity-control">
            <label>Opacity: <span id="opacity-roads-${wilayah}-${type}">100</span>%</label>
            <input type="range" min="0" max="100" value="100" 
                onchange="changeOpacity('roads', '${wilayah}', this.value, '${type}')">
        </div>
    `;
    return item;
}

function createWorshipItem(wilayah, type) {
    const item = document.createElement('div');
    const layerObj = layers.worship[wilayah][type];
    const isVisible = map.hasLayer(layerObj);
    const worship = worshipIcons[type] || { icon: 'fa-place-of-worship', color: '#3498db' };
    const label = `${type} (${wilayah === 'KabupatenMojokerto' ? 'Kab.' : 'Kota'})`;
    
    item.innerHTML = `
        <div class="layer-item">
            <label class="layer-checkbox">
                <input type="checkbox" ${isVisible ? 'checked' : ''} onchange="toggleLayer('worship', '${wilayah}', '${type}')">
                <i class="fas ${worship.icon}" style="color: ${worship.color}; margin-right: 8px;"></i>
                <span>${label}</span>
            </label>
            <div class="layer-controls">
                <button onclick="zoomToLayer('worship', '${wilayah}', '${type}')" title="Zoom ke tempat ibadah ini"><i class="fas fa-search-plus"></i></button>
            </div>
        </div>
        <div class="opacity-control">
            <label>Opacity: <span id="opacity-worship-${wilayah}-${type}">100</span>%</label>
            <input type="range" min="0" max="100" value="100" 
                onchange="changeOpacity('worship', '${wilayah}', this.value, '${type}')">
        </div>
    `;
    return item;
}

function toggleLayer(category, wilayah, subtype) {
    let layer;
    if (subtype) {
        layer = layers[category][wilayah][subtype];
    } else {
        layer = layers[category][wilayah];
    }
    
    if (map.hasLayer(layer)) {
        map.removeLayer(layer);
    } else {
        map.addLayer(layer);
    }
}

function changeOpacity(category, wilayah, value, subtype) {
    const opacity = value / 100;
    let layer;
    let spanId;
    
    if (subtype) {
        layer = layers[category][wilayah][subtype];
        spanId = `opacity-${category}-${wilayah}-${subtype}`;
    } else {
        layer = layers[category][wilayah];
        spanId = `opacity-${category}-${wilayah}`;
    }
    
    document.getElementById(spanId).textContent = value;
    
    layer.eachLayer(l => {
        if (l.setStyle) {
            if (category === 'boundaries') {
                l.setStyle({ fillOpacity: opacity * 0.6, opacity: opacity });
            } else {
                l.setStyle({ opacity: opacity });
            }
        } else if (l.setOpacity) {
            l.setOpacity(opacity);
        } else if (l._icon) {
            l._icon.style.opacity = opacity;
        }
    });
}

function zoomToLayer(category, wilayah, subtype) {
    let layer;
    if (subtype) {
        layer = layers[category][wilayah] && layers[category][wilayah][subtype];
    } else {
        layer = layers[category] && layers[category][wilayah];
    }
    
    if (!layer) {
        console.warn('Layer not found:', category, wilayah, subtype);
        return;
    }
    
    try {
        const allLatLngs = [];
        
        layer.eachLayer(l => {
            if (l.getLatLng) {
                allLatLngs.push(l.getLatLng());
            } else if (l.getLatLngs) {
                const latlngs = l.getLatLngs();
                if (Array.isArray(latlngs[0])) {
                    latlngs.forEach(ring => {
                        if (Array.isArray(ring[0])) {
                            ring.forEach(r => allLatLngs.push(...r));
                        } else {
                            allLatLngs.push(...ring);
                        }
                    });
                } else {
                    allLatLngs.push(...latlngs);
                }
            }
        });
        
        if (allLatLngs.length > 0) {
            const bounds = L.latLngBounds(allLatLngs);
            if (bounds.isValid()) {
                map.fitBounds(bounds, { padding: [50, 50] });
            }
        }
    } catch (e) {
        console.error('Error zooming to layer:', e);
    }
}

function selectAllLayers() {
    Object.keys(layers.boundaries).forEach(w => {
        if (!map.hasLayer(layers.boundaries[w])) {
            map.addLayer(layers.boundaries[w]);
        }
    });
    Object.keys(layers.roads).forEach(w => {
        Object.keys(layers.roads[w]).forEach(t => {
            if (!map.hasLayer(layers.roads[w][t])) {
                map.addLayer(layers.roads[w][t]);
            }
        });
    });
    Object.keys(layers.worship).forEach(w => {
        Object.keys(layers.worship[w]).forEach(t => {
            if (!map.hasLayer(layers.worship[w][t])) {
                map.addLayer(layers.worship[w][t]);
            }
        });
    });
    updateLayerPanel();
}

function deselectAllLayers() {
    Object.keys(layers.boundaries).forEach(w => {
        if (map.hasLayer(layers.boundaries[w])) {
            map.removeLayer(layers.boundaries[w]);
        }
    });
    Object.keys(layers.roads).forEach(w => {
        Object.keys(layers.roads[w]).forEach(t => {
            if (map.hasLayer(layers.roads[w][t])) {
                map.removeLayer(layers.roads[w][t]);
            }
        });
    });
    Object.keys(layers.worship).forEach(w => {
        Object.keys(layers.worship[w]).forEach(t => {
            if (map.hasLayer(layers.worship[w][t])) {
                map.removeLayer(layers.worship[w][t]);
            }
        });
    });
    updateLayerPanel();
}

function zoomToAllLayers() {
    const allBounds = L.latLngBounds();
    let hasLayers = false;
    
    Object.values(layers.boundaries).forEach(layer => {
        if (map.hasLayer(layer)) {
            try {
                const bounds = layer.getBounds();
                if (bounds && bounds.isValid()) {
                    allBounds.extend(bounds);
                    hasLayers = true;
                }
            } catch (e) {
                console.warn('Error getting bounds:', e);
            }
        }
    });
    
    Object.values(layers.roads).forEach(wilayahRoads => {
        Object.values(wilayahRoads).forEach(layer => {
            if (map.hasLayer(layer)) {
                try {
                    const bounds = layer.getBounds();
                    if (bounds && bounds.isValid()) {
                        allBounds.extend(bounds);
                        hasLayers = true;
                    }
                } catch (e) {
                    console.warn('Error getting bounds:', e);
                }
            }
        });
    });
    
    Object.values(layers.worship).forEach(wilayahWorship => {
        Object.values(wilayahWorship).forEach(layer => {
            if (map.hasLayer(layer)) {
                try {
                    const bounds = layer.getBounds();
                    if (bounds && bounds.isValid()) {
                        allBounds.extend(bounds);
                        hasLayers = true;
                    }
                } catch (e) {
                    console.warn('Error getting bounds:', e);
                }
            }
        });
    });
    
    if (hasLayers && allBounds.isValid()) {
        map.fitBounds(allBounds, { padding: [50, 50] });
    } else {
        map.setView([-7.4667, 112.4333], 11);
    }
}

// ===== FILTER FUNCTIONS =====
function updateKecamatanFilter() {
    const select = document.getElementById('kecamatanFilter');
    const kecamatanSet = new Set();
    
    Object.keys(layers.boundaries).forEach(wilayah => {
        const layerGroup = layers.boundaries[wilayah];
        layerGroup.eachLayer(layer => {
            if (layer.kecamatanName) {
                kecamatanSet.add(JSON.stringify({
                    name: layer.kecamatanName,
                    wilayah: layer.wilayahType
                }));
            }
        });
    });
    
    const kecamatanArray = Array.from(kecamatanSet).map(s => JSON.parse(s));
    kecamatanArray.sort((a, b) => a.name.localeCompare(b.name));
    
    select.innerHTML = '<option value="all">Semua Kecamatan</option>';
    kecamatanArray.forEach(kec => {
        const wilayahLabel = kec.wilayah === 'KabupatenMojokerto' ? '(Kab.)' : '(Kota)';
        const option = document.createElement('option');
        option.value = JSON.stringify(kec);
        option.textContent = `${kec.name} ${wilayahLabel}`;
        select.appendChild(option);
    });
    
    console.log('Kecamatan filter updated with', kecamatanArray.length, 'items');
}

function filterWilayah() {
    const value = document.getElementById('wilayahFilter').value;
    
    if (value === 'all') {
        selectAllLayers();
        showNotification('Menampilkan semua wilayah', 'info');
    } else if (value === 'kabupaten') {
        Object.keys(layers).forEach(category => {
            Object.keys(layers[category]).forEach(wilayah => {
                if (wilayah === 'KabupatenMojokerto') {
                    if (category === 'boundaries') {
                        map.addLayer(layers[category][wilayah]);
                    } else {
                        Object.values(layers[category][wilayah]).forEach(l => map.addLayer(l));
                    }
                } else {
                    if (category === 'boundaries') {
                        map.removeLayer(layers[category][wilayah]);
                    } else {
                        Object.values(layers[category][wilayah]).forEach(l => map.removeLayer(l));
                    }
                }
            });
        });
        showNotification('Filter: Kabupaten Mojokerto', 'success');
    } else if (value === 'kota') {
        Object.keys(layers).forEach(category => {
            Object.keys(layers[category]).forEach(wilayah => {
                if (wilayah === 'KotaMojokerto') {
                    if (category === 'boundaries') {
                        map.addLayer(layers[category][wilayah]);
                    } else {
                        Object.values(layers[category][wilayah]).forEach(l => map.addLayer(l));
                    }
                } else {
                    if (category === 'boundaries') {
                        map.removeLayer(layers[category][wilayah]);
                    } else {
                        Object.values(layers[category][wilayah]).forEach(l => map.removeLayer(l));
                    }
                }
            });
        });
        showNotification('Filter: Kota Mojokerto', 'success');
    }
    updateLayerPanel();
}

function filterKecamatan() {
    const selectValue = document.getElementById('kecamatanFilter').value;
    
    if (selectValue === 'all') {
        Object.keys(layers.boundaries).forEach(wilayah => {
            const layerGroup = layers.boundaries[wilayah];
            layerGroup.eachLayer(layer => {
                layer.setStyle({ 
                    opacity: 1, 
                    fillOpacity: 0.6,
                    weight: 2
                });
            });
        });
        
        const allBounds = L.latLngBounds();
        let hasLayers = false;
        Object.keys(layers.boundaries).forEach(wilayah => {
            const layerGroup = layers.boundaries[wilayah];
            if (map.hasLayer(layerGroup)) {
                try {
                    const bounds = layerGroup.getBounds();
                    if (bounds && bounds.isValid()) {
                        allBounds.extend(bounds);
                        hasLayers = true;
                    }
                } catch (e) {
                    console.warn('Error getting bounds:', e);
                }
            }
        });
        
        if (hasLayers && allBounds.isValid()) {
            map.fitBounds(allBounds, { padding: [50, 50] });
        }
        
        showNotification('Menampilkan semua kecamatan', 'info');
    } else {
        try {
            const selected = JSON.parse(selectValue);
            let targetLayer = null;
            
            console.log('Filtering to kecamatan:', selected.name, 'in', selected.wilayah);
            
            Object.keys(layers.boundaries).forEach(wilayah => {
                const layerGroup = layers.boundaries[wilayah];
                layerGroup.eachLayer(layer => {
                    if (layer.kecamatanName === selected.name && layer.wilayahType === selected.wilayah) {
                        layer.setStyle({ 
                            opacity: 1, 
                            fillOpacity: 0.8,
                            weight: 3
                        });
                        targetLayer = layer;
                        console.log('Found and highlighted:', layer.kecamatanName);
                    } else {
                        layer.setStyle({ 
                            opacity: 0.3, 
                            fillOpacity: 0.2,
                            weight: 1
                        });
                    }
                });
            });
            
            if (targetLayer) {
                const bounds = targetLayer.getBounds();
                if (bounds && bounds.isValid()) {
                    map.fitBounds(bounds, { padding: [50, 50] });
                    setTimeout(() => {
                        targetLayer.openPopup();
                    }, 300);
                }
                showNotification(`Filter diterapkan: ${selected.name}`, 'success');
            } else {
                console.warn('Target layer not found for:', selected.name);
                showNotification('Kecamatan tidak ditemukan', 'info');
            }
        } catch (e) {
            console.error('Error filtering kecamatan:', e);
            showNotification('Terjadi kesalahan saat memfilter', 'info');
        }
    }
}

// ===== BASEMAP FUNCTIONS =====
function changeBasemap(name) {
    map.removeLayer(window.basemaps[currentBasemap]);
    currentBasemap = name;
    window.basemaps[currentBasemap].addTo(map);
    
    document.querySelectorAll('.basemap-item').forEach(item => {
        item.classList.remove('active');
    });
    event.target.closest('.basemap-item').classList.add('active');
}

// ===== LEGEND FUNCTIONS =====
function updateLegend() {
    const legendContent = document.getElementById('legendContent');
    legendContent.innerHTML = `
        <div style="font-size: 12px; margin-bottom: 8px; font-weight: 600; color: #555;">Jumlah Penduduk (Jiwa)</div>
        ${populationColors.map((item, i) => {
            const min = i === 0 ? 0 : populationColors[i-1].max;
            const max = item.max === Infinity ? '+' : item.max.toLocaleString('id-ID');
            const minText = min.toLocaleString('id-ID');
            return `
                <div class="legend-item">
                    <div class="legend-color" style="background: ${item.color};"></div>
                    <span>${minText} - ${max}</span>
                </div>
            `;
        }).join('')}
    `;
}

// ===== TOGGLE FUNCTIONS =====
function togglePanel() {
    const header = document.querySelector('.layer-header');
    const content = document.querySelector('.layer-content');
    header.classList.toggle('collapsed');
    content.classList.toggle('hidden');
}

function toggleBasemap() {
    const list = document.getElementById('basemapList');
    const header = document.querySelector('.basemap-header');
    list.classList.toggle('visible');
    header.classList.toggle('collapsed');
}

function toggleLegend() {
    const title = document.querySelector('.legend-title');
    const content = document.getElementById('legendContent');
    title.classList.toggle('collapsed');
    content.classList.toggle('hidden');
}

// ===== MEASUREMENT FUNCTIONS =====
function toggleMeasurement() {
    isMeasuring = !isMeasuring;
    const toolBtn = event.target.closest('.tool-btn');
    
    if (isMeasuring) {
        toolBtn.classList.add('active');
        map.getContainer().style.cursor = 'crosshair';
        document.getElementById('measurementInfo').style.display = 'block';
        showNotification('Mode pengukuran aktif. Klik di peta untuk menambah titik.', 'info');
    } else {
        toolBtn.classList.remove('active');
        map.getContainer().style.cursor = '';
        showNotification('Mode pengukuran dinonaktifkan', 'info');
    }
}

function addMeasurementPoint(latlng) {
    measurementPoints.push(latlng);
    
    const marker = L.circleMarker(latlng, {
        radius: 6,
        fillColor: '#ff0000',
        color: '#fff',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.8
    }).addTo(map);
    
    measurementMarkers.push(marker);
    
    if (measurementPoints.length > 1) {
        if (measurementPolyline) {
            map.removeLayer(measurementPolyline);
        }
        
        measurementPolyline = L.polyline(measurementPoints, {
            color: '#ff0000',
            weight: 3,
            opacity: 0.7
        }).addTo(map);
        
        calculateDistance();
    }
    
    document.getElementById('pointCount').textContent = measurementPoints.length;
}

function calculateDistance() {
    totalDistance = 0;
    
    for (let i = 0; i < measurementPoints.length - 1; i++) {
        totalDistance += measurementPoints[i].distanceTo(measurementPoints[i + 1]);
    }
    
    let distanceText;
    if (totalDistance < 1000) {
        distanceText = totalDistance.toFixed(2) + ' m';
    } else {
        distanceText = (totalDistance / 1000).toFixed(2) + ' km';
    }
    
    document.getElementById('totalDistance').textContent = distanceText;
}

function clearMeasurements() {
    if (measurementPolyline) {
        map.removeLayer(measurementPolyline);
        measurementPolyline = null;
    }
    
    measurementMarkers.forEach(marker => map.removeLayer(marker));
    measurementMarkers = [];
    measurementPoints = [];
    totalDistance = 0;
    
    document.getElementById('totalDistance').textContent = '0 m';
    document.getElementById('pointCount').textContent = '0';
    
    showNotification('Pengukuran dihapus', 'success');
}

function closeMeasurementInfo() {
    document.getElementById('measurementInfo').style.display = 'none';
    isMeasuring = false;
    map.getContainer().style.cursor = '';
    document.querySelectorAll('.tool-btn').forEach(btn => btn.classList.remove('active'));
}

// ===== GEOLOCATION FUNCTIONS =====
function getCurrentLocation() {
    if (!navigator.geolocation) {
        showNotification('Geolocation tidak didukung oleh browser Anda', 'info');
        return;
    }
    
    showNotification('Mencari lokasi Anda...', 'info');
    
    navigator.geolocation.getCurrentPosition(
        function(position) {
            const lat = position.coords.latitude;
            const lng = position.coords.longitude;
            const accuracy = position.coords.accuracy;
            
            if (userLocationMarker) {
                map.removeLayer(userLocationMarker);
                map.removeLayer(userLocationCircle);
            }
            
            userLocationMarker = L.marker([lat, lng], {
                icon: L.divIcon({
                    html: '<i class="fas fa-location-arrow" style="color: #2196f3; font-size: 24px;"></i>',
                    className: 'custom-icon',
                    iconSize: [30, 30],
                    iconAnchor: [15, 15]
                })
            }).addTo(map);
            
            userLocationCircle = L.circle([lat, lng], {
                color: '#2196f3',
                fillColor: '#2196f3',
                fillOpacity: 0.2,
                radius: accuracy
            }).addTo(map);
            
            userLocationMarker.bindPopup(`
                <div class="popup-title">Lokasi Anda</div>
                <div class="popup-info">
                    <div class="popup-row">
                        <span class="popup-label">Latitude:</span>
                        <span class="popup-value">${lat.toFixed(6)}</span>
                    </div>
                    <div class="popup-row">
                        <span class="popup-label">Longitude:</span>
                        <span class="popup-value">${lng.toFixed(6)}</span>
                    </div>
                    <div class="popup-row">
                        <span class="popup-label">Akurasi:</span>
                        <span class="popup-value">${accuracy.toFixed(0)} m</span>
                    </div>
                </div>
            `).openPopup();
            
            map.setView([lat, lng], 16);
            showNotification('Lokasi Anda ditemukan!', 'success');
        },
        function(error) {
            let message = 'Gagal mendapatkan lokasi';
            switch(error.code) {
                case error.PERMISSION_DENIED:
                    message = 'Izin lokasi ditolak';
                    break;
                case error.POSITION_UNAVAILABLE:
                    message = 'Informasi lokasi tidak tersedia';
                    break;
                case error.TIMEOUT:
                    message = 'Waktu pencarian lokasi habis';
                    break;
            }
            showNotification(message, 'info');
        },
        {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 0
        }
    );
}

// ===== MODAL FUNCTIONS =====
function showAbout() {
    document.getElementById('modalAbout').classList.add('show');
}

function showHelp() {
    document.getElementById('modalHelp').classList.add('show');
}

function closeModal(modalId) {
    document.getElementById(modalId).classList.remove('show');
}

function generateReport() {
    document.getElementById('modalExport').classList.add('show');
}

// Close modal when clicking outside
window.onclick = function(event) {
    if (event.target.classList.contains('modal')) {
        event.target.classList.remove('show');
    }
}

// ===== EXPORT FUNCTIONS =====
function collectDataForExport() {
    const data = {
        boundaries: [],
        roads: [],
        worship: []
    };
    
    Object.keys(layers.boundaries).forEach(wilayah => {
        layers.boundaries[wilayah].eachLayer(layer => {
            if (layer.feature) {
                data.boundaries.push({
                    wilayah: wilayah,
                    kecamatan: layer.feature.properties.WADMKC,
                    penduduk: layer.feature.properties.Jumlah_Pen,
                    luas: layer.feature.properties.Luas || layer.feature.properties.Shape_Area
                });
            }
        });
    });
    
    Object.keys(layers.roads).forEach(wilayah => {
        Object.keys(layers.roads[wilayah]).forEach(type => {
            layers.roads[wilayah][type].eachLayer(layer => {
                if (layer.feature) {
                    data.roads.push({
                        wilayah: wilayah,
                        jenis: type,
                        panjang: layer.feature.properties.Panjang || layer.feature.properties.Shape_Leng
                    });
                }
            });
        });
    });
    
    Object.keys(layers.worship).forEach(wilayah => {
        Object.keys(layers.worship[wilayah]).forEach(type => {
            layers.worship[wilayah][type].eachLayer(layer => {
                if (layer.feature) {
                    data.worship.push({
                        wilayah: wilayah,
                        jenis: type,
                        nama: layer.feature.properties.NAMA
                    });
                }
            });
        });
    });
    
    return data;
}

function exportToPDF() {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    
    // Header
    doc.setFontSize(20);
    doc.setFont(undefined, 'bold');
    doc.text('LAPORAN WEBGIS MOJOKERTO', 105, 20, { align: 'center' });
    
    doc.setFontSize(12);
    doc.setFont(undefined, 'normal');
    doc.text('Sistem Informasi Geografis', 105, 28, { align: 'center' });
    doc.text('Kabupaten & Kota Mojokerto', 105, 35, { align: 'center' });
    
    // Divider line
    doc.setLineWidth(0.5);
    doc.line(20, 40, 190, 40);
    
    doc.setFontSize(10);
    doc.text(`Tanggal Export: ${new Date().toLocaleDateString('id-ID', { 
        day: 'numeric', 
        month: 'long', 
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    })}`, 20, 48);
    
    const data = collectDataForExport();
    let yPos = 58;
    
    // Section 1: Data Kecamatan
    doc.setFontSize(14);
    doc.setFont(undefined, 'bold');
    doc.text('1. DATA KECAMATAN', 20, yPos);
    yPos += 8;
    
    doc.setFontSize(10);
    doc.setFont(undefined, 'normal');
    
    // Table header
    doc.setFont(undefined, 'bold');
    doc.text('No', 22, yPos);
    doc.text('Kecamatan', 35, yPos);
    doc.text('Wilayah', 90, yPos);
    doc.text('Penduduk', 130, yPos);
    doc.text('Luas (km²)', 165, yPos);
    yPos += 2;
    doc.line(20, yPos, 190, yPos);
    yPos += 6;
    
    doc.setFont(undefined, 'normal');
    data.boundaries.forEach((item, i) => {
        if (yPos > 270) {
            doc.addPage();
            yPos = 20;
        }
        
        const wilayahLabel = item.wilayah === 'KabupatenMojokerto' ? 'Kab.' : 'Kota';
        doc.text(`${i + 1}`, 22, yPos);
        doc.text(item.kecamatan || '-', 35, yPos);
        doc.text(wilayahLabel, 90, yPos);
        doc.text((item.penduduk || 0).toLocaleString('id-ID'), 130, yPos);
        doc.text((item.luas || 0).toFixed(2), 165, yPos);
        yPos += 7;
    });
    
    // Total
    yPos += 2;
    doc.line(20, yPos, 190, yPos);
    yPos += 6;
    const totalPenduduk = data.boundaries.reduce((sum, item) => sum + (item.penduduk || 0), 0);
    const totalLuas = data.boundaries.reduce((sum, item) => sum + (item.luas || 0), 0);
    doc.setFont(undefined, 'bold');
    doc.text('TOTAL', 35, yPos);
    doc.text(totalPenduduk.toLocaleString('id-ID'), 130, yPos);
    doc.text(totalLuas.toFixed(2), 165, yPos);
    
    // Section 2: Statistik Jalan
    yPos += 12;
    if (yPos > 250) {
        doc.addPage();
        yPos = 20;
    }
    
    doc.setFontSize(14);
    doc.setFont(undefined, 'bold');
    doc.text('2. STATISTIK JALAN', 20, yPos);
    yPos += 8;
    
    doc.setFontSize(10);
    doc.setFont(undefined, 'bold');
    doc.text('Jenis Jalan', 35, yPos);
    doc.text('Jumlah Ruas', 100, yPos);
    doc.text('Total Panjang (km)', 145, yPos);
    yPos += 2;
    doc.line(20, yPos, 190, yPos);
    yPos += 6;
    
    doc.setFont(undefined, 'normal');
    const roadStats = {};
    data.roads.forEach(item => {
        if (!roadStats[item.jenis]) {
            roadStats[item.jenis] = { count: 0, totalLength: 0 };
        }
        roadStats[item.jenis].count++;
        roadStats[item.jenis].totalLength += item.panjang || 0;
    });
    
    Object.keys(roadStats).sort().forEach(jenis => {
        if (yPos > 270) {
            doc.addPage();
            yPos = 20;
        }
        doc.text(jenis, 35, yPos);
        doc.text(roadStats[jenis].count.toString(), 100, yPos);
        doc.text((roadStats[jenis].totalLength / 1000).toFixed(2), 145, yPos);
        yPos += 7;
    });
    
    // Section 3: Statistik Tempat Ibadah
    yPos += 8;
    if (yPos > 250) {
        doc.addPage();
        yPos = 20;
    }
    
    doc.setFontSize(14);
    doc.setFont(undefined, 'bold');
    doc.text('3. STATISTIK TEMPAT IBADAH', 20, yPos);
    yPos += 8;
    
    doc.setFontSize(10);
    doc.setFont(undefined, 'bold');
    doc.text('Jenis', 35, yPos);
    doc.text('Jumlah Unit', 100, yPos);
    yPos += 2;
    doc.line(20, yPos, 190, yPos);
    yPos += 6;
    
    doc.setFont(undefined, 'normal');
    const worshipStats = {};
    data.worship.forEach(item => {
        worshipStats[item.jenis] = (worshipStats[item.jenis] || 0) + 1;
    });
    
    Object.keys(worshipStats).sort().forEach(jenis => {
        if (yPos > 270) {
            doc.addPage();
            yPos = 20;
        }
        doc.text(jenis, 35, yPos);
        doc.text(worshipStats[jenis].toString(), 100, yPos);
        yPos += 7;
    });
    
    // Footer
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setFont(undefined, 'normal');
        doc.text(`Halaman ${i} dari ${pageCount}`, 105, 290, { align: 'center' });
        doc.text('WebGIS Mojokerto - Sistem Informasi Geografis', 105, 295, { align: 'center' });
    }
    
    doc.save(`Laporan_WebGIS_Mojokerto_${new Date().toISOString().split('T')[0]}.pdf`);
    closeModal('modalExport');
    showNotification('Laporan PDF berhasil diunduh', 'success');
}

function exportToCSV() {
    const data = collectDataForExport();
    
    let csv = 'LAPORAN WEBGIS MOJOKERTO\n';
    csv += `Tanggal Export,${new Date().toLocaleString('id-ID')}\n\n`;
    
    // Section 1: Data Kecamatan
    csv += '===== DATA KECAMATAN =====\n';
    csv += 'No,Wilayah,Kecamatan,Jumlah Penduduk,Luas (km2)\n';
    data.boundaries.forEach((item, i) => {
        const wilayahLabel = item.wilayah === 'KabupatenMojokerto' ? 'Kabupaten Mojokerto' : 'Kota Mojokerto';
        csv += `${i + 1},${wilayahLabel},${item.kecamatan || '-'},${item.penduduk || 0},${(item.luas || 0).toFixed(2)}\n`;
    });
    
    const totalPenduduk = data.boundaries.reduce((sum, item) => sum + (item.penduduk || 0), 0);
    const totalLuas = data.boundaries.reduce((sum, item) => sum + (item.luas || 0), 0);
    csv += `TOTAL,,,${totalPenduduk},${totalLuas.toFixed(2)}\n`;
    
    // Section 2: Statistik Jalan
    csv += '\n===== STATISTIK JALAN =====\n';
    csv += 'Jenis Jalan,Jumlah Ruas,Total Panjang (km)\n';
    
    const roadStats = {};
    data.roads.forEach(item => {
        if (!roadStats[item.jenis]) {
            roadStats[item.jenis] = { count: 0, totalLength: 0 };
        }
        roadStats[item.jenis].count++;
        roadStats[item.jenis].totalLength += item.panjang || 0;
    });
    
    Object.keys(roadStats).sort().forEach(jenis => {
        csv += `${jenis},${roadStats[jenis].count},${(roadStats[jenis].totalLength / 1000).toFixed(2)}\n`;
    });
    
    // Section 3: Statistik Tempat Ibadah
    csv += '\n===== STATISTIK TEMPAT IBADAH =====\n';
    csv += 'Jenis,Jumlah Unit\n';
    
    const worshipStats = {};
    data.worship.forEach(item => {
        worshipStats[item.jenis] = (worshipStats[item.jenis] || 0) + 1;
    });
    
    Object.keys(worshipStats).sort().forEach(jenis => {
        csv += `${jenis},${worshipStats[jenis]}\n`;
    });
    
    csv += '\n===== END OF REPORT =====\n';
    
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `Laporan_WebGIS_Mojokerto_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    
    closeModal('modalExport');
    showNotification('Laporan CSV berhasil diunduh', 'success');
}

function exportToTXT() {
    const data = collectDataForExport();
    
    let txt = '═══════════════════════════════════════════════════════════════\n';
    txt += '                  LAPORAN WEBGIS MOJOKERTO\n';
    txt += '        Sistem Informasi Geografis Kabupaten & Kota Mojokerto\n';
    txt += '═══════════════════════════════════════════════════════════════\n\n';
    txt += `Tanggal Export  : ${new Date().toLocaleDateString('id-ID', { 
        day: 'numeric', 
        month: 'long', 
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    })}\n\n`;
    
    // Section 1: Data Kecamatan
    txt += '───────────────────────────────────────────────────────────────\n';
    txt += '1. DATA KECAMATAN\n';
    txt += '───────────────────────────────────────────────────────────────\n\n';
    
    txt += String('#').padEnd(5) + 
           String('Kecamatan').padEnd(25) + 
           String('Wilayah').padEnd(20) + 
           String('Penduduk').padEnd(15) + 
           String('Luas (km²)').padEnd(12) + '\n';
    txt += '─'.repeat(77) + '\n';
    
    data.boundaries.forEach((item, i) => {
        const wilayahLabel = item.wilayah === 'KabupatenMojokerto' ? 'Kabupaten' : 'Kota';
        txt += String(i + 1).padEnd(5) +
               String(item.kecamatan || '-').padEnd(25) +
               String(wilayahLabel).padEnd(20) +
               String((item.penduduk || 0).toLocaleString('id-ID')).padEnd(15) +
               String((item.luas || 0).toFixed(2)).padEnd(12) + '\n';
    });
    
    const totalPenduduk = data.boundaries.reduce((sum, item) => sum + (item.penduduk || 0), 0);
    const totalLuas = data.boundaries.reduce((sum, item) => sum + (item.luas || 0), 0);
    txt += '─'.repeat(77) + '\n';
    txt += String('').padEnd(5) +
           String('TOTAL').padEnd(45) +
           String(totalPenduduk.toLocaleString('id-ID')).padEnd(15) +
           String(totalLuas.toFixed(2)).padEnd(12) + '\n\n';
    
    // Section 2: Statistik Jalan
    txt += '───────────────────────────────────────────────────────────────\n';
    txt += '2. STATISTIK JALAN\n';
    txt += '───────────────────────────────────────────────────────────────\n\n';
    
    txt += String('Jenis Jalan').padEnd(30) + 
           String('Jumlah Ruas').padEnd(20) + 
           String('Total (km)').padEnd(15) + '\n';
    txt += '─'.repeat(65) + '\n';
    
    const roadStats = {};
    data.roads.forEach(item => {
        if (!roadStats[item.jenis]) {
            roadStats[item.jenis] = { count: 0, totalLength: 0 };
        }
        roadStats[item.jenis].count++;
        roadStats[item.jenis].totalLength += item.panjang || 0;
    });
    
    Object.keys(roadStats).sort().forEach(jenis => {
        txt += String(jenis).padEnd(30) +
               String(roadStats[jenis].count).padEnd(20) +
               String((roadStats[jenis].totalLength / 1000).toFixed(2)).padEnd(15) + '\n';
    });
    txt += '\n';
    
    // Section 3: Statistik Tempat Ibadah
    txt += '───────────────────────────────────────────────────────────────\n';
    txt += '3. STATISTIK TEMPAT IBADAH\n';
    txt += '───────────────────────────────────────────────────────────────\n\n';
    
    txt += String('Jenis Tempat Ibadah').padEnd(40) + 
           String('Jumlah Unit').padEnd(15) + '\n';
    txt += '─'.repeat(55) + '\n';
    
    const worshipStats = {};
    data.worship.forEach(item => {
        worshipStats[item.jenis] = (worshipStats[item.jenis] || 0) + 1;
    });
    
    Object.keys(worshipStats).sort().forEach(jenis => {
        txt += String(jenis).padEnd(40) +
               String(worshipStats[jenis]).padEnd(15) + '\n';
    });
    
    txt += '\n═══════════════════════════════════════════════════════════════\n';
    txt += '                        END OF REPORT\n';
    txt += '═══════════════════════════════════════════════════════════════\n';
    
    const blob = new Blob([txt], { type: 'text/plain;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `Laporan_WebGIS_Mojokerto_${new Date().toISOString().split('T')[0]}.txt`;
    link.click();
    
    closeModal('modalExport');
    showNotification('Laporan TXT berhasil diunduh', 'success');
}

// ===== DARK MODE FUNCTIONS =====
function toggleDarkMode() {
    const body = document.body;
    const darkModeBtn = document.getElementById('darkModeBtn');
    
    if (!darkModeBtn) {
        console.error('Dark mode button not found');
        return;
    }
    
    const icon = darkModeBtn.querySelector('i');
    
    if (!icon) {
        console.error('Dark mode icon not found');
        return;
    }
    
    body.classList.toggle('dark-mode');
    
    if (body.classList.contains('dark-mode')) {
        icon.className = 'fas fa-sun';
        localStorage.setItem('darkMode', 'enabled');
        showNotification('Dark Mode diaktifkan', 'success');
    } else {
        icon.className = 'fas fa-moon';
        localStorage.setItem('darkMode', 'disabled');
        showNotification('Light Mode diaktifkan', 'success');
    }
}

function loadDarkModePreference() {
    const darkMode = localStorage.getItem('darkMode');
    const darkModeBtn = document.getElementById('darkModeBtn');
    
    if (!darkModeBtn) {
        console.error('Dark mode button not found on load');
        return;
    }
    
    const icon = darkModeBtn.querySelector('i');
    
    if (!icon) {
        console.error('Dark mode icon not found on load');
        return;
    }
    
    if (darkMode === 'enabled') {
        document.body.classList.add('dark-mode');
        icon.className = 'fas fa-sun';
    } else {
        icon.className = 'fas fa-moon';
    }
}