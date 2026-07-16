/* ============================================================
 * 奥维互动地图 网页版 (复刻 PC v10.6.2)
 * 地图引擎：Leaflet  |  多地图源切换
 * ============================================================ */

/* ---------- 地图源定义（对应奥维"地图切换"） ---------- */
// 离线优先：默认使用本地矢量底图；以下在线源在联网时可选，离线时不强制请求。
const MAP_SOURCES = {
  offline: {
    name: '离线地图 (矢量底图)',
    type: 'canvas', custom: true,
    maxZoom: 18
  },
  local_tiles: {
    name: '本地瓦片目录 (tiles/)',
    type: 'localtiles', dir: 'tiles',
    maxZoom: 19
  },
  local_sat: {
    name: '本地卫星瓦片 (tiles_sat/)',
    type: 'localtiles', dir: 'tiles_sat',
    maxZoom: 19
  },
  local_road: {
    name: '本地路网瓦片 (tiles_road/)',
    type: 'localtiles', dir: 'tiles_road',
    maxZoom: 19
  },
  esri_sat: {
    name: 'Esri 卫星影像 (需联网·19级)',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 19, sub: 'Esri'
  },
  gaode_road: {
    name: '高德路网 (需联网·19级)',
    url: 'https://webrd0{sub}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}',
    maxZoom: 19, sub: '1234'
  },
  osm: {
    name: 'OpenStreetMap 街道 (需联网)',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    maxZoom: 19, sub: 'OSM'
  },
  tianditu_sat: {
    name: '天地图 卫星 (需key/联网)',
    url: 'https://t0.tianditu.gov.cn/img_w/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=img&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk=YOUR_KEY',
    maxZoom: 18, sub: 'TDT'
  },
  esri_terrain: {
    name: 'Esri 地形阴影 (需联网·19级)',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 19, sub: 'Esri'
  },
  local_terrain: {
    name: '本地地形瓦片 (tiles_terrain/)',
    type: 'localtiles', dir: 'tiles_terrain',
    maxZoom: 19
  }
};

let currentSourceKey = 'offline';
// 自定义地图（提前声明，供菜单构建时引用，避免 TDZ）
var customMaps = [];
var customLayer = null;

/* 预设下载区域（一键框选） */
const PRESET_REGIONS = {
  qinghai: { name:'青海省', bounds:[[31.5,89.5],[39.2,103.1]] },
  xining:  { name:'西宁市区', bounds:[[36.4,101.6],[36.7,102.0]] },
  haidong: { name:'海东市', bounds:[[35.5,101.8],[37.0,103.1]] },
  haixi:   { name:'海西州', bounds:[[35.2,90.5],[39.2,99.0]] },
  guoluo:  { name:'果洛州', bounds:[[32.4,96.5],[37.5,101.5]] },
  yushu:   { name:'玉树州', bounds:[[31.6,92.5],[36.5,98.5]] },
  haibei:  { name:'海北州', bounds:[[36.2,98.5],[38.6,102.0]] },
  hainan:  { name:'海南州', bounds:[[34.3,98.7],[37.6,102.0]] },
  huangnan:{ name:'黄南州', bounds:[[34.3,100.8],[36.2,102.8]] }
};

/* 叠加路网图层（在卫星底图之上叠加路网透明层） */
let overlayRoadLayer = null;
function toggleRoadOverlay(on){
  if(on){
    if(!overlayRoadLayer){
      overlayRoadLayer = buildTileLayer('local_road');
      overlayRoadLayer.setOpacity(0.55);
    }
    if(!map.hasLayer(overlayRoadLayer)) overlayRoadLayer.addTo(map);
    showTip('已叠加路网图层（tiles_road/）。如未显示路网，请先下载路网瓦片到 tiles_road/ 目录。');
    setTimeout(hideTip,3000);
  } else {
    if(overlayRoadLayer && map.hasLayer(overlayRoadLayer)) map.removeLayer(overlayRoadLayer);
  }
}

/* 叠加地形阴影图层（在卫星底图之上叠加半透明地形晕渲，用于3D地形查看） */
let overlayTerrainLayer = null;
let terrainSourceKey = 'esri_terrain'; // 默认在线地形阴影源；离线时可切换为 local_terrain
function toggleTerrainOverlay(on){
  if(on){
    if(!overlayTerrainLayer){
      overlayTerrainLayer = buildTileLayer(terrainSourceKey);
      overlayTerrainLayer.setOpacity(0.45); // 半透明，让卫星图透出
    }
    if(!map.hasLayer(overlayTerrainLayer)) overlayTerrainLayer.addTo(map);
    showTip('已叠加地形阴影图层（' + MAP_SOURCES[terrainSourceKey].name + '）。可配合3D模式查看地形起伏。');
    setTimeout(hideTip,3500);
  } else {
    if(overlayTerrainLayer && map.hasLayer(overlayTerrainLayer)) map.removeLayer(overlayTerrainLayer);
  }
}

// 大陆简化多边形，用于离线矢量底图 (每个数组是闭合的 [lng,lat] 列表)
const LAND_POLYS = [
  // 亚洲+欧洲 (欧亚大陆简化)
  [[20,72],[50,70],[80,75],[110,72],[140,60],[170,55],[180,45],[180,25],[150,10],[120,5],[100,10],[80,8],[60,12],[40,15],[20,10],[10,20],[0,30],[-10,35],[-15,45],[-10,55],[0,60],[10,70],[20,72]],
  // 非洲
  [[-18,35],[12,37],[35,32],[42,20],[50,12],[45,-5],[35,-20],[25,-35],[15,-35],[10,-20],[5,-5],[0,10],[-10,20],[-15,30],[-18,35]],
  // 北美
  [[-170,65],[-150,70],[-130,70],[-110,70],[-90,60],[-80,50],[-60,45],[-50,35],[-60,20],[-80,15],[-100,20],[-120,30],[-140,45],[-160,55],[-170,65]],
  // 南美
  [[-80,12],[-70,10],[-55,5],[-45,-5],[-35,-15],[-35,-30],[-40,-45],[-55,-55],[-70,-55],[-75,-45],[-78,-25],[-80,-5],[-80,12]],
  // 澳洲
  [[113,-12],[130,-12],[145,-17],[150,-25],[145,-38],[135,-45],[120,-38],[115,-28],[113,-20],[113,-12]],
  // 南极洲
  [[-180,-60],[180,-60],[180,-90],[-180,-90],[-180,-60]],
  // 格陵兰
  [[-75,78],[-60,83],[-30,82],[-20,75],[-30,65],[-55,62],[-75,68],[-75,78]],
  // 日本列岛
  [[129,46],[142,45],[145,35],[140,30],[135,35],[130,38],[129,46]],
  // 不列颠群岛
  [[-11,51],[2,51],[2,59],[-8,60],[-11,51]]
];

// 经纬网格 GeoJSON
function makeGridGeoJSON(step=10){
  const features=[];
  for (let lat=-80; lat<=80; lat+=step){
    features.push({type:'Feature',properties:{type:'grid'},geometry:{type:'LineString',coordinates:[[-180,lat],[180,lat]]}});
  }
  for (let lng=-180; lng<=180; lng+=step){
    features.push({type:'Feature',properties:{type:'grid'},geometry:{type:'LineString',coordinates:[[lng,-85],[lng,85]]}});
  }
  // 赤道、回归线、本初子午线
  [[0,2],[-23.5,1],[23.5,1]].forEach(([lat,w])=>features.push({type:'Feature',properties:{type:'major'},geometry:{type:'LineString',coordinates:[[-180,lat],[180,lat]]}}));
  [0].forEach(lng=>features.push({type:'Feature',properties:{type:'major'},geometry:{type:'LineString',coordinates:[[lng,-85],[lng,85]]}}));
  return {type:'FeatureCollection',features};
}

function buildWorldGeoJSON(){
  const landFeatures = LAND_POLYS.map((ring, i)=>({
    type:'Feature', properties:{type:'land'}, geometry:{type:'Polygon', coordinates:[ring.concat([ring[0]])]}
  }));
  const grid = makeGridGeoJSON(20);
  return {
    land: {type:'FeatureCollection', features: landFeatures},
    grid: {type:'FeatureCollection', features: [...grid.features, ...makeGridGeoJSON(20).features.filter(f=>f.properties.type==='major')]}
  };
}
const WORLD = buildWorldGeoJSON();
const LAND_STYLE = { color:'#6a8fa6', weight:1, fillColor:'#d7ead0', fillOpacity:1 };
const GRID_STYLE = f => f.properties.type==='major'
  ? {color:'#4a6b82', weight:1.2, opacity:0.7}
  : {color:'#9ec0d6', weight:0.4, opacity:0.5};

const offlineLandMain = L.geoJSON(WORLD.land, { style: LAND_STYLE, renderer: L.canvas({padding:0.5}) });
const offlineGridMain = L.geoJSON(WORLD.grid, { style: GRID_STYLE, renderer: L.canvas({padding:0.5}) });
const offlineLandEagle = L.geoJSON(WORLD.land, { style: LAND_STYLE, renderer: L.canvas({padding:0.5}) });
const offlineGridEagle = L.geoJSON(WORLD.grid, { style: GRID_STYLE, renderer: L.canvas({padding:0.5}) });

function buildTileLayer(key) {
  const s = MAP_SOURCES[key];
  if (s.type === 'canvas') return L.layerGroup(); // 离线矢量层单独管理
  if (s.type === 'localtiles') {
    // 奥维导出的 XYZ 瓦片：tiles/{z}/{x}/{y}.png
    return L.tileLayer(s.dir + '/{z}/{x}/{y}.png', { maxZoom: s.maxZoom, errorTileUrl: '' });
  }
  const opts = { maxZoom: s.maxZoom, subdomains: s.sub === 'OSM' ? 'abc' : '1234', tms: false };
  return L.tileLayer(s.url, opts);
}

/* ---------- 初始化主地图 ---------- */
const map = L.map('map', {
  center: [36.62, 101.78], // 默认西宁（青海省会）
  zoom: 7,
  zoomControl: false,
  attributionControl: false,
  preferCanvas: true,
  maxZoom: 19,          // 支持放大到19级（卫星图清晰可见）
  minZoom: 2,
  maxBounds: [[-90, -180], [90, 180]],
  maxBoundsViscosity: 1.0,
  worldCopyJump: false,
  zoomSnap: 0.5,        // 支持半级缩放，更平滑
  wheelPxPerZoomLevel: 60  // 滚轮灵敏度
});
let tileLayer = buildTileLayer(currentSourceKey).addTo(map);
offlineLandMain.addTo(map); // 离线陆地底图
// 网格层仅在低级别显示，提升缩放流畅度
function syncGrid(){
  const z = map.getZoom();
  if (z <= 4) { if (!map.hasLayer(offlineGridMain)) offlineGridMain.addTo(map); }
  else { if (map.hasLayer(offlineGridMain)) map.removeLayer(offlineGridMain); }
}
syncGrid();

/* ---------- 鹰眼地图 ---------- */
const eagleMap = L.map('eagleMap', {
  center: map.getCenter(),
  zoom: 2,
  zoomControl: false, attributionControl: false, interactive: false
});
const eagleLayer = buildTileLayer(currentSourceKey).addTo(eagleMap);
offlineLandEagle.addTo(eagleMap); // 鹰眼底图
offlineGridEagle.addTo(eagleMap);
const eagleRect = L.rectangle(map.getBounds().pad(-0.5), { color: '#0A59F7', weight: 1.5, fill: false }).addTo(eagleMap);

/* ---------- 状态栏 / 标题栏实时更新 ---------- */
const $ = id => document.getElementById(id);
function pad(n, d = 6) { return n.toFixed(d); }

let _altThrottleTimer = null;
map.on('mousemove', e => {
  $('st-lng').textContent = pad(e.latlng.lng);
  $('st-lat').textContent = pad(e.latlng.lat);
  $('st-alt').textContent = elevationEstimate(e.latlng.lat, e.latlng.lng) + ' m (估算)';
  // 节流在线高程查询（600ms间隔）
  clearTimeout(_altThrottleTimer);
  _altThrottleTimer = setTimeout(() => {
    queryElevationOnline(e.latlng.lat, e.latlng.lng).then(h => {
      if (h !== null) $('st-alt').textContent = h + ' m';
    }).catch(() => {});
  }, 600);
});
map.on('zoomend moveend', () => {
  const z = map.getZoom();
  $('st-zoom').textContent = z;
  $('tb-zoom').textContent = z;
  $('zLvl').textContent = z;
  syncGrid();
  eagleMap.setView(map.getCenter(), Math.max(1, z - 3));
  eagleRect.setBounds(map.getBounds().pad(-0.5));
});

/* 海拔/高程查询：在线时调用 open-elevation API，离线时使用地形感知估算 */
let elevationOnline = navigator.onLine;
let elevationCache = new Map(); // 缓存 "lat,lng" -> elevation(m)
const ELEV_CACHE_MAX = 2000;

function updateAltitude(lat, lng) {
  // 先显示估算值，联网时异步查询真实值
  const est = elevationEstimate(lat, lng);
  $('st-alt').textContent = est + ' m (估算)';
  if (elevationOnline) {
    queryElevationOnline(lat, lng).then(h => {
      if (h !== null) {
        $('st-alt').textContent = h + ' m';
      }
    }).catch(() => {});
  }
}

/* 在线高程查询（open-elevation API，免费无需key） */
let elevationFailCount = 0; // 连续失败计数
const ELEV_FAIL_THRESHOLD = 3; // 连续失败3次后暂停在线查询
async function queryElevationOnline(lat, lng) {
  if (!navigator.onLine) return null;
  if (elevationFailCount >= ELEV_FAIL_THRESHOLD) return null; // 暂停在线查询
  const key = lat.toFixed(5) + ',' + lng.toFixed(5);
  if (elevationCache.has(key)) return elevationCache.get(key);
  try {
    const url = `https://api.open-elevation.com/api/v1/lookup?locations=${lat.toFixed(6)},${lng.toFixed(6)}`;
    const ctrl = new AbortController();
    const tid = setTimeout(() => ctrl.abort(), 4000);
    const resp = await fetch(url, { signal: ctrl.signal });
    clearTimeout(tid);
    if (!resp.ok) { elevationFailCount++; return null; }
    const data = await resp.json();
    const h = data && data.results && data.results[0] ? data.results[0].elevation : null;
    if (h !== null) {
      elevationFailCount = 0; // 成功则重置失败计数
      if (elevationCache.size >= ELEV_CACHE_MAX) {
        elevationCache.delete(elevationCache.keys().next().value);
      }
      elevationCache.set(key, h);
    }
    return h;
  } catch (e) {
    elevationFailCount++;
    return null;
  }
}
/* 网络恢复时重置在线高程查询 */
window.addEventListener('online', () => { elevationFailCount = 0; });

/* 离线高程估算：基于纬度带与确定性伪地形模型
 * 针对中国西部/青藏高原区域优化（青海省平均海拔3000m+）
 */
function elevationEstimate(lat, lng) {
  // 青藏高原区域（北纬28-40, 东经78-105）海拔显著偏高
  const isQinghaiTibet = (lat >= 28 && lat <= 40 && lng >= 78 && lng <= 105);
  const plateauBase = isQinghaiTibet ? 3500 : Math.max(0, (Math.abs(lat) - 20) * 15);
  // 多频率叠加模拟山地起伏
  const n1 = Math.sin(lat * 0.7) * Math.cos(lng * 0.5) * 600;
  const n2 = Math.sin(lat * 0.13 + lng * 0.21) * 900;
  const n3 = Math.sin(lat * 2.1 + lng * 1.7) * 150;  // 高频细节
  const n4 = Math.cos(lat * 0.05 - lng * 0.08) * 400; // 大范围趋势
  const h = Math.round(plateauBase + n1 + n2 + n3 + n4 + 200);
  return Math.max(0, h);
}

/* ---------- 缩放工具条 ---------- */
$('zIn').onclick = () => map.zoomIn();
$('zOut').onclick = () => map.zoomOut();
$('zUp').onclick = () => map.panBy([0, 60]);
$('zDo').onclick = () => map.panBy([0, -60]);
$('zLe').onclick = () => map.panBy([60, 0]);
$('zRi').onclick = () => map.panBy([-60, 0]);

/* ---------- 鹰眼开关 ---------- */
let eagleOpen = true;
$('eagleToggle').onclick = () => {
  eagleOpen = !eagleOpen;
  $('eagle').style.display = eagleOpen ? 'block' : 'none';
};
$('eagleClose').onclick = () => { eagleOpen = false; $('eagle').style.display = 'none'; };

/* ============================================================
 * 收藏夹数据（复刻"我的收藏"树结构）
 * ============================================================ */
let favId = 1;
const favStore = [
  { id: favId++, name: '我的轨迹', type: 'folder', open: true, children: [] },
  { id: favId++, name: '我的标签', type: 'folder', open: true, children: [] },
  { id: favId++, name: '我的图形', type: 'folder', open: false, children: [] }
];
/* ============================================================
 * 海量点高性能图层（支持 200 万+ 点，Canvas 批量渲染 + 视口裁剪 + 网格索引）
 * 用于：基站、CAD 点位、各类经纬度大数据集的离线流畅展示与查询
 * ============================================================ */
const BIG_THRESHOLD = 2000; // 超过此数量的点自动进入海量点图层
/* 海量点图层（普通构造函数，兼容本环境 Leaflet 变体，不继承 L.Layer） */
function LargePointLayer(pts, options) {
  this.pts = pts;                 // [{lat,lng,name,extra}]
  this.radius = (options && options.radius) || 2.2;
  this.color  = (options && options.color) || '#e63946';
  this.name   = (options && options.name) || '海量点图层';
  this._grid = new Map();         // "gb_lat,gb_lng" -> [idx,...]
  this._GB = 0.5;                 // 网格大小（度）
  this._map = null; this._canvas = null; this._ctx = null; this._added = false;
  this._buildGrid();
}
LargePointLayer.prototype._gb = function(lat,lng){ return [Math.floor(lat/this._GB), Math.floor(lng/this._GB)]; };
LargePointLayer.prototype._buildGrid = function(){
  for (let i=0;i<this.pts.length;i++){
    const p=this.pts[i]; const [a,b]=this._gb(p.lat,p.lng);
    const k=a+','+b; let arr=this._grid.get(k); if(!arr){arr=[];this._grid.set(k,arr);} arr.push(i);
  }
};
LargePointLayer.prototype.addTo = function(map){
  if (this._added) return this;
  this._map = map;
  const canvas = L.DomUtil.create('canvas','', map.getPanes().overlayPane);
  canvas.style.pointerEvents = 'auto';
  this._canvas = canvas; this._ctx = canvas.getContext('2d');
  map.on('moveend zoomend resize', this._reset, this);
  map.on('zoomanim', this._animZoom, this);
  map.on('click', this._onClick, this);
  this._reset(); this._added = true;
  return this;
};
LargePointLayer.prototype.remove = function(){
  if (!this._added || !this._map) return this;
  const map = this._map;
  map.off('moveend zoomend resize', this._reset, this);
  map.off('zoomanim', this._animZoom, this);
  map.off('click', this._onClick, this);
  if (this._canvas && this._canvas.parentNode) this._canvas.parentNode.removeChild(this._canvas);
  this._added = false; this._canvas = null; this._ctx = null;
  return this;
};
LargePointLayer.prototype.isOnMap = function(){ return this._added; };
LargePointLayer.prototype._reset = function(){
  if(!this._map || !this._canvas) return;
  // 防抖：连续缩放/平移时避免频繁重绘
  if (this._resetTimer) { clearTimeout(this._resetTimer); }
  this._resetTimer = setTimeout(() => {
    if (!this._canvas || !this._map) return;
    const size = this._map.getSize();
    const topLeft = this._map.containerPointToLayerPoint([0,0]);
    L.DomUtil.setPosition(this._canvas, topLeft);
    this._canvas.width = size.x; this._canvas.height = size.y;
    this._canvas.style.width = size.x+'px'; this._canvas.style.height = size.y+'px';
    this._redraw();
    this._resetTimer = null;
  }, 50);
};
LargePointLayer.prototype._animZoom = function(ev){
  if(!this._canvas) return;
  const scale = this._map.getZoomScale(ev.zoom), offset = this._map._getCenterOffset(ev.center).multiplyBy(-scale).subtract(this._map._getMapPanePos().multiplyBy(scale));
  L.DomUtil.setTransform(this._canvas, offset, scale);
};
LargePointLayer.prototype._redraw = function(){
  if(!this._ctx||!this._map) return;
  const ctx=this._ctx, map=this._map, size=map.getSize();
  ctx.clearRect(0,0,size.x,size.y);
  const b = map.getBounds().pad(0.3);
  const nE=b.getNorthEast(), sW=b.getSouthWest();
  const [ga0,gb0]=this._gb(sW.lat,sW.lng), [ga1,gb1]=this._gb(nE.lat,nE.lng);
  const totalInView = this._countInView(ga0,gb0,ga1,gb1);
  let limit = 999999;
  if (totalInView > 40000) limit = Math.max(1, Math.floor(40000/(Math.max(1,(ga1-ga0+1)*(gb1-gb0+1)))));
  ctx.fillStyle=this.color;
  for(let a=ga0;a<=ga1;a++) for(let b=gb0;b<=gb1;b++){
    const arr=this._grid.get(a+','+b); if(!arr) continue;
    const stride = arr.length>limit? Math.ceil(arr.length/limit):1;
    for(let k=0;k<arr.length;k+=stride){
      const p=this.pts[arr[k]];
      const pt=map.latLngToContainerPoint([p.lat,p.lng]);
      if(pt.x<-5||pt.y<-5||pt.x>size.x+5||pt.y>size.y+5) continue;
      ctx.beginPath(); ctx.arc(pt.x,pt.y,this.radius,0,6.2832); ctx.fill();
    }
  }
};
LargePointLayer.prototype._countInView = function(ga0,gb0,ga1,gb1){
  let c=0; for(let a=ga0;a<=ga1;a++) for(let b=gb0;b<=gb1;b++){ const arr=this._grid.get(a+','+b); if(arr) c+=arr.length; } return c;
};
LargePointLayer.prototype.queryNearest = function(latlng, maxMeters){
  maxMeters = maxMeters===undefined?Infinity:maxMeters;
  const [ga,gb]=this._gb(latlng.lat,latlng.lng);
  let best=-1, bestD=Infinity;
  for(let da=-2;da<=2;da++) for(let db=-2;db<=2;db++){
    const arr=this._grid.get((ga+da)+','+(gb+db)); if(!arr) continue;
    for(const i of arr){
      const p=this.pts[i];
      const d=latlng.distanceTo(L.latLng(p.lat,p.lng));
      if(d<bestD){ bestD=d; best=i; }
    }
  }
  if(bestD>maxMeters) return null;
  return { idx:best, point:this.pts[best], dist:bestD };
};
LargePointLayer.prototype.findByName = function(q){
  q=q.toLowerCase(); const out=[];
  for(const p of this.pts){ if(p.name && p.name.toLowerCase().includes(q)) out.push(p); if(out.length>200) break; }
  return out;
};
LargePointLayer.prototype.getBounds = function(){
  if(!this.pts.length) return null;
  let nS=90,sN=-90,wW=180,eE=-180;
  for(const p of this.pts){ if(p.lat<nS)nS=p.lat; if(p.lat>sN)sN=p.lat; if(p.lng<wW)wW=p.lng; if(p.lng>eE)eE=p.lng; }
  return L.latLngBounds([nS,wW],[sN,eE]);
};
LargePointLayer.prototype._onClick = function(e){
  if(!this._map||!this._canvas) return;
  if(e.originalEvent && e.originalEvent._ovHandled) return;
  const near=this.queryNearest(e.latlng, 60); // 60m 内吸附
  if(near){
      const p=near.point;
      L.popup({className:'ov-popup'}).setLatLng([p.lat,p.lng])
        .setContent(`<div class="ov-popup"><div class="pp-name">${p.name||'海量点'}</div><div class="pp-meta">${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}</div>${p.extra?`<div class="pp-meta">${p.extra}</div>`:''}</div>`)
        .openOn(this._map);
      if(e.originalEvent) e.originalEvent._ovHandled=true;
    }
}
L.largePointLayer = function(pts, opts){ return new LargePointLayer(pts, opts); };

/* 海量点图层注册表（用于收藏夹显隐/删除/搜索） */
const bigLayers = []; // {name, layer, folderNode}

const favObjs = {}; // id -> 地图对象

function renderFav() {
  const body = $('dock-body');
  body.innerHTML = '';
  favStore.forEach(n => body.appendChild(renderNode(n, 0)));
  // 统计对象数
  let cnt = 0;
  favStore.forEach(c => cnt += countObj(c));
  $('st-obj').textContent = cnt;
}
function countObj(n){ if(n.type!=='folder') return 1; return (n.children||[]).reduce((a,c)=>a+countObj(c),0); }

function renderNode(node, depth) {
  const el = document.createElement('div');
  el.className = 'fav-item' + (node.type === 'folder' ? ' fav-group' : '');
  el.style.paddingLeft = (8 + depth * 14) + 'px';
  const eye = node.hidden ? '🚫' : '👁';
  if (node.type === 'folder') {
    el.innerHTML = `<span class="fi-ico">${node.open ? '📂' : '📁'}</span>
      <span class="fi-name">${node.name}</span>
      <span class="fi-eye" title="显示/隐藏">${eye}</span>`;
    el.querySelector('.fi-name').onclick = () => { node.open = !node.open; renderFav(); };
    el.querySelector('.fi-eye').onclick = (e) => { e.stopPropagation(); node.hidden = !node.hidden; applyVisibility(); renderFav(); };
  } else if (node.type === 'biglayer') {
    el.innerHTML = `<span class="fi-ico" style="color:#e63946">▦</span>
      <span class="fi-name">${node.name} <span style="color:#8a96a3;font-size:11px">(${node.count||''})</span></span>
      <span class="fi-eye" title="显示/隐藏">${eye}</span>`;
    el.onclick = () => flyToObj(node);
    el.ondblclick = (e) => { e.stopPropagation(); if(confirm('删除该海量点图层「'+node.name+'」？（将从地图移除 '+node.count+' 个点）')) deleteBigLayer(node); };
  } else {
    el.innerHTML = `<span class="fi-ico" style="color:${node.color||'#2b6fd6'}">●</span>
      <span class="fi-name">${node.name}</span>
      <span class="fi-eye" title="显示/隐藏">${eye}</span>`;
    el.onclick = () => flyToObj(node);
    el.ondblclick = (e) => { e.stopPropagation(); openObjProps(node); };
    el.querySelector('.fi-eye').onclick = (e) => { e.stopPropagation(); node.hidden = !node.hidden; applyVisibility(); renderFav(); };
  }
  const wrap = document.createElement('div');
  wrap.appendChild(el);
  if (node.type === 'folder' && node.open && node.children) {
    node.children.forEach(c => wrap.appendChild(renderNode(c, depth + 1)));
  }
  return wrap;
}
function applyVisibility() {
  favStore.forEach(applyVisNode);
}
function applyVisNode(node){
  const obj = favObjs[node.id];
  if (node.type === 'biglayer') {
    if (node.layer) { if (node.hidden) { if (node.layer.isOnMap()) node.layer.remove(); } else { if (!node.layer.isOnMap()) node.layer.addTo(map); } }
  } else if (node.type !== 'folder') {
    if (obj) { if (node.hidden) { if (map.hasLayer(obj)) map.removeLayer(obj); } else if (!map.hasLayer(obj)) obj.addTo(map); }
  }
  if (node.children) node.children.forEach(applyVisNode);
}
function flyToObj(node){
  if (node.type === 'biglayer' && node.layer) {
    const b = node.layer.getBounds ? node.layer.getBounds() : null;
    if (b) map.fitBounds(b, { padding:[40,40] }); else map.setView(map.getCenter(), 5);
    return;
  }
  if (node.lat != null) map.setView([node.lat, node.lng], Math.max(map.getZoom(), 14));
}

/* 收藏夹新增文件/文件夹 */
$('favAdd').onclick = () => {
  const name = prompt('新建名称（文件夹请用"文件夹:xxx"前缀，或留空建标签）：', '新建文件夹');
  if (name == null) return;
  if (name.startsWith('文件夹:')) {
    favStore.push({ id: favId++, name: name.slice(3), type: 'folder', open: true, children: [] });
  } else {
    favStore.push({ id: favId++, name, type: 'folder', open: true, children: [] });
  }
  renderFav();
};
$('favImport').onclick = () => openImportDialog();
$('favExport').onclick = () => exportKML();

/* 收藏夹选项卡切换 */
document.querySelectorAll('.dock-tab').forEach(t => {
  t.onclick = () => {
    document.querySelectorAll('.dock-tab').forEach(x => x.classList.remove('active'));
    t.classList.add('active');
    if (t.dataset.tab === 'fav') renderFav();
    else if (t.dataset.tab === 'search') { $('dock-body').innerHTML = '<div style="padding:14px;color:#8a96a3">在上方搜索框输入地址或经纬度进行搜索，结果将显示在此。</div>'; }
    else { $('dock-body').innerHTML = '<div style="padding:14px;color:#8a96a3">未登录企业/好友账号。登录后可查看队伍位置与好友共享。</div>'; }
  };
});

/* ============================================================
 * 工具栏 & 绘制逻辑
 * ============================================================ */
let drawMode = null;       // label|track|polygon|measure-len|measure-area
let drawPoints = [];       // 当前绘制点
let drawLayer = L.layerGroup().addTo(map);
let tempLayer = L.layerGroup().addTo(map);
let measureLayer = L.layerGroup().addTo(map);
const drawnItems = L.featureGroup().addTo(map); // 已保存对象

function setTool(tool) {
  if (drawMode === tool) { cancelDraw(); return; }
  cancelDraw();
  drawMode = tool;
  document.querySelectorAll('.tbtn').forEach(b => b.classList.remove('active'));
  const btn = document.querySelector(`.tbtn[data-tool="${tool}"]`);
  if (btn) btn.classList.add('active');
  showHint(tool);
}

let editMode = false;
function toggleEditMode(){
  editMode = !editMode;
  document.querySelectorAll('.tbtn').forEach(b => b.classList.remove('active'));
  if (editMode){
    document.querySelector('.tbtn[data-tool="edit"]')?.classList.add('active');
    // 开启所有标签可拖拽
    favStore.forEach(n=>{ if(n.children) n.children.forEach(en=>{ if(en.type==='label'){ const o=favObjs[en.id]; if(o&&o.dragging) o.dragging.enable(); } }); if(n.type==='label'){ const o=favObjs[n.id]; if(o&&o.dragging) o.dragging.enable(); } });
    showTip('✎ 编辑模式：<b>拖动标签</b>调整位置，<b>点击对象</b>改属性/删除，<b>再次点编辑</b>退出。');
  } else { hideTip(); }
}

function cancelDraw() {
  drawMode = null;
  drawPoints = [];
  drawLayer.clearLayers();
  hideHint();
  document.querySelectorAll('.tbtn').forEach(b => b.classList.remove('active'));
  if (map.getContainer()) map.getContainer().style.cursor = '';
}

const hintText = {
  'label': '点击地图位置添加标签 · <b>Enter</b>完成 / <b>Esc</b>取消',
  'track': '点击添加轨迹节点，双击结束 · <b>Esc</b>取消',
  'polygon': '点击添加顶点，双击闭合图形 · <b>Esc</b>取消',
  'measure-len': '点击测量距离，双击结束 · <b>Esc</b>取消',
  'measure-area': '点击测量面积，双击闭合 · <b>Esc</b>取消'
};
function showHint(t){ $('drawhint').innerHTML = hintText[t] + ' <b id="hintCancel">[取消]</b>'; $('drawhint').style.display='block';
  $('hintCancel').onclick = cancelDraw; map.getContainer().style.cursor='crosshair'; }
function hideHint(){ $('drawhint').style.display='none'; }

/* 工具栏按钮绑定（统一入口，避免重复绑定覆盖） */
document.querySelectorAll('.tbtn').forEach(b => {
  b.onclick = () => {
    const t = b.dataset.tool;
    if (t === 'del') { tempLayer.clearLayers(); drawLayer.clearLayers(); measureLayer.clearLayers(); drawnItems.clearLayers(); drawPoints=[]; $('st-measure').style.display='none'; showTip('已清空临时标记'); setTimeout(hideTip,1500); return; }
    if (t === 'gps') { doLocate(); return; }
    if (t === 'capture') { captureMap(); return; }
    if (t === 'search') { doSearch(); return; }
    if (t === 'edit') { toggleEditMode(); return; }
    if (t === 'tile-dl') { setTileDlMode(!tileDlMode); return; }
    if (t === 'cable') { openCableTool(); return; }
    if (t === '3d') { enter3DMode(); return; }
    setTool(t); // label / track / polygon / measure-len / measure-area
  };
});

/* 地图点击事件：根据绘制模式处理 */
map.on('click', e => {
  if (!drawMode) return;
  if (drawMode === 'label') {
    openLabelDialog(e.latlng);
    return;
  }
  drawPoints.push(e.latlng);
  redrawDraft();
});
map.on('dblclick', e => {
  if (!drawMode) return;
  if (e && e.originalEvent) L.DomEvent.preventDefault(e);
  if ((drawMode === 'track' || drawMode === 'measure-len') && drawPoints.length > 1) finishLine();
  if ((drawMode === 'polygon' || drawMode === 'measure-area') && drawPoints.length > 2) finishPolygon();
});

function redrawDraft() {
  drawLayer.clearLayers();
  if (drawPoints.length === 0) return;
  // 顶点
  drawPoints.forEach(p => L.circleMarker(p, { radius: 4, color: '#1e6fd9', fillColor: '#fff', fillOpacity: 1, weight: 2 }).addTo(drawLayer));
  // 连线
  if (drawMode === 'track' || drawMode === 'measure-len' || drawMode === 'polygon' || drawMode === 'measure-area') {
    if (drawPoints.length > 1) {
      const color = (drawMode === 'measure-len' || drawMode === 'measure-area') ? '#ff6b00' : '#1e6fd9';
      L.polyline(drawPoints, { color, weight: 2, dashArray: '5,4' }).addTo(drawLayer);
    }
    if ((drawMode === 'polygon' || drawMode === 'measure-area') && drawPoints.length > 2) {
      L.polygon([...drawPoints, drawPoints[0]], { color: '#1e6fd9', weight: 1, fillColor: '#1e6fd9', fillOpacity: 0.1 }).addTo(drawLayer);
    }
  }
  // 实时测量
  if (drawMode === 'measure-len' || drawMode === 'measure-area') updateLiveMeasure();
}

function updateLiveMeasure(){
  let dist = 0;
  for (let i=1;i<drawPoints.length;i++) dist += drawPoints[i-1].distanceTo(drawPoints[i]);
  $('st-measure').style.display='flex';
  if (drawMode==='measure-len') $('st-dist').textContent = fmtLen(dist);
  else { const area = ringArea(drawPoints); $('st-dist').textContent = fmtLen(dist)+' / '+fmtArea(area); }
}
function finishLine(){
  if (drawMode === 'track') {
    const latlngs = [...drawPoints];
    const name = '轨迹' + new Date().toLocaleString('zh-CN',{hour12:false});
    addToFav({ id: favId++, name, type: 'track', latlngs });
  } else {
    let d=0; for(let i=1;i<drawPoints.length;i++) d+=drawPoints[i-1].distanceTo(drawPoints[i]);
    measureLayer.addLayer(L.polyline(drawPoints,{color:'#ff6b00',weight:3}).addTo(measureLayer));
    L.marker(drawPoints[drawPoints.length-1],{icon:labelDivIcon(fmtLen(d),'#ff6b00')}).addTo(measureLayer);
  }
  finalizeDraft();
}
function finishPolygon(){
  if (drawMode === 'polygon') {
    const name = '图形' + new Date().toLocaleString('zh-CN',{hour12:false});
    addToFav({ id: favId++, name, type: 'polygon', latlngs: drawPoints.slice() });
  } else {
    const area = ringArea(drawPoints);
    let d=0; for(let i=1;i<drawPoints.length;i++) d+=drawPoints[i-1].distanceTo(drawPoints[i]);
    measureLayer.addLayer(L.polygon(drawPoints,{color:'#ff6b00',weight:2,fillColor:'#ff6b00',fillOpacity:0.12}).addTo(measureLayer));
    L.marker(centroid(drawPoints),{icon:labelDivIcon(fmtArea(area),'#ff6b00')}).addTo(measureLayer);
  }
  finalizeDraft();
}
function finalizeDraft(){ drawPoints=[]; drawLayer.clearLayers(); cancelDraw(); renderFav(); }

/* 工具函数 */
function fmtLen(m){ return m>=1000 ? (m/1000).toFixed(2)+' km' : m.toFixed(1)+' m'; }
function fmtArea(sqm){ return sqm>=1e6 ? (sqm/1e6).toFixed(3)+' km²' : sqm.toFixed(1)+' m²'; }
function trackLen(arr){ let d=0; for(let i=1;i<arr.length;i++) d+=arr[i-1].distanceTo(arr[i]); return d; }
function ringArea(ll){ // 球面多边形面积
  const R=6378137; if(ll.length<3) return 0;
  let area=0; const n=ll.length;
  for(let i=0;i<n;i++){ const p1=ll[i], p2=ll[(i+1)%n];
    area += (p2.lng-p1.lng)* (2+Math.sin(p1.lat*Math.PI/180)+Math.sin(p2.lat*Math.PI/180)); }
  area = area*R*R/2; return Math.abs(area);
}
function centroid(ll){ let s=0,la=0,lo=0; ll.forEach(p=>{la+=p.lat;lo+=p.lng;s++;}); return L.latLng(la/s,lo/s); }
function pickColor(){ const c=['#e63946','#1e6fd6','#2a9d8f','#e76f51','#9b5de5']; return c[Math.floor(Math.random()*c.length)]; }
function labelDivIcon(txt,color){ return L.divIcon({className:'',html:`<div style="background:${color};color:#fff;padding:2px 6px;border-radius:4px;font-size:11px;white-space:nowrap;box-shadow:0 1px 3px rgba(0,0,0,.3)">${txt}</div>`,iconSize:null,iconAnchor:[20,10]}); }
function popupHtml(name, ll, meta){ return `<div class="ov-popup"><div class="pp-name">${name}</div><div class="pp-meta">${pad(ll.lat)}, ${pad(ll.lng)}</div><div class="pp-meta">${meta}</div></div>`; }

/* 标签对话框 */
function openLabelDialog(latlng, preset){
  openModal('标签设置', `
    <label>名称</label>
    <input type="text" id="lblName" value="${preset?.name||'新标签'}" />
    <div class="row">
      <div><label>经度</label><input type="number" step="0.000001" id="lblLng" value="${latlng.lng}" /></div>
      <div><label>纬度</label><input type="number" step="0.000001" id="lblLat" value="${latlng.lat}" /></div>
    </div>
    <label>备注</label>
    <textarea id="lblNote" rows="2" placeholder="输入标签备注信息…"></textarea>
    <label>颜色</label>
    <div style="display:flex;gap:6px;margin-top:4px">
      ${['#e63946','#1e6fd6','#2a9d8f','#e9c46a','#9b5de5','#222'].map(c=>`<div class="swatch" style="background:${c}" data-c="${c}"></div>`).join('')}
    </div>
  `, [
    { text: '取消', onclick: closeModal },
    { text: '确定', primary: true, onclick: () => {
        const name=$('lblName').value||'新标签';
        const lng=parseFloat($('lblLng').value), lat=parseFloat($('lblLat').value);
        const color = document.querySelector('.swatch.sel')?.dataset.c || '#e63946';
        const note = $('lblNote').value;
        addToFav({ id: favId++, name, type:'label', lat, lng, color, note });
        closeModal(); finalizeDraft(); renderFav();
      }}
  ]);
  document.querySelectorAll('.swatch').forEach(s=> s.onclick=()=>{document.querySelectorAll('.swatch').forEach(x=>x.classList.remove('sel')); s.classList.add('sel');});
  document.querySelector('.swatch').classList.add('sel');
}
function ovMarker(color){ return L.divIcon({className:'',iconSize:[14,14],iconAnchor:[7,7],
  html:`<div style="width:12px;height:12px;border-radius:50%;background:${color};border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.4)"></div>`}); }
function addToFav(obj){ favObjs[obj.id]=null; // 占位
  if (!obj.color) obj.color = pickColor();
  // 放入"我的标签/我的轨迹/我的图形"对应文件夹
  const folderName = obj.type==='label'?'我的标签':obj.type==='track'?'我的轨迹':'我的图形';
  const f = favStore.find(n=>n.name===folderName);
  if (f){ obj._fav=true; f.children.push(obj); registerFavObj(obj); }
}
function registerFavObj(obj){
  if (obj.type==='label'){
    const m=L.marker([obj.lat,obj.lng],{icon:ovMarker(obj.color)}).addTo(map);
    m.on('click',()=>openObjProps(obj));
    if(m.dragging){ m.dragging.enable(); m.on('dragend',()=>{ const p=m.getLatLng(); obj.lat=p.lat; obj.lng=p.lng; renderFav(); }); }
    favObjs[obj.id]=m;
  }
  if (obj.type==='track'){ const l=L.polyline(obj.latlngs,{color:obj.color||pickColor(),weight:3}).addTo(map); favObjs[obj.id]=l; l.on('click',()=>openObjProps(obj)); }
  if (obj.type==='polygon'){ const p=L.polygon(obj.latlngs,{color:obj.color||pickColor(),weight:2,fillOpacity:.2}).addTo(map); favObjs[obj.id]=p; p.on('click',()=>openObjProps(obj)); }
}
/* 对象属性编辑（复刻奥维：双击/点击对象→属性） */
function openObjProps(node){
  const isLine = node.type==='track'||node.type==='polygon';
  let stats='';
  if(node.type==='label') stats=`坐标：${node.lat?.toFixed(6)}, ${node.lng?.toFixed(6)}`;
  else if(node.latlngs){ const d=trackLen(node.latlngs); stats= isLine&&node.type==='track'?`长度：${fmtLen(d)}`:`面积：${fmtArea(ringArea(node.latlngs))}`; }
  openModal('对象属性', `
    <label>名称</label><input id="opName" value="${node.name||''}" />
    <label>颜色</label>
    <div style="display:flex;gap:6px;margin-top:4px" id="opColors">
      ${['#e63946','#1e6fd6','#2a9d8f','#e9c46a','#9b5de5','#ff6b00','#222'].map(c=>`<div class="swatch" style="background:${c}" data-c="${c}"></div>`).join('')}
    </div>
    ${node.type==='label'?`<label>备注</label><textarea id="opNote" rows="2" placeholder="备注信息">${node.note||''}</textarea>`:''}
    <div class="cmap-tip" style="margin-top:8px">${stats}</div>
  `, [
    { text:'删除', onclick:()=>{ deleteObj(node); closeModal(); } },
    { text:'转到', onclick:()=>{ flyToObj(node); closeModal(); } },
    { text:'确定', primary:true, onclick:()=>{
      node.name=$('opName').value||node.name;
      const col=document.querySelector('#opColors .swatch.sel')?.dataset.c||node.color;
      node.color=col;
      if(node.type==='label') node.note=$('opNote').value;
      refreshObjStyle(node); renderFav(); closeModal();
    }}
  ]);
  document.querySelectorAll('#opColors .swatch').forEach(s=>{ s.onclick=()=>{document.querySelectorAll('#opColors .swatch').forEach(x=>x.classList.remove('sel')); s.classList.add('sel');};
    if(s.dataset.c===node.color) s.classList.add('sel'); });
}
function refreshObjStyle(node){
  const o=favObjs[node.id]; if(!o) return;
  if(node.type==='label'){ o.setIcon(ovMarker(node.color)); }
  else if(node.type==='track'){ o.setStyle({color:node.color}); }
  else if(node.type==='polygon'){ o.setStyle({color:node.color}); }
}
function deleteObj(node){
  const o=favObjs[node.id]; if(o&&map.hasLayer(o)) map.removeLayer(o);
  delete favObjs[node.id];
  // 从收藏夹树中移除
  function rm(list){ for(let i=list.length-1;i>=0;i--){ const n=list[i]; if(n===node){ list.splice(i,1); return true; } if(n.children&&rm(n.children)) return true; } return false; }
  favStore.forEach(rm);
  renderFav();
}

/* ============================================================
 * 搜索（经纬度 / 内置城市表，纯离线）
 * ============================================================ */
const CITY_DB = [
  ['北京',39.9042,116.4074],['天安门',39.9055,116.3976],['故宫',39.9163,116.3972],
  ['上海',31.2304,121.4737],['广州',23.1291,113.2644],['深圳',22.5431,114.0579],
  ['成都',30.5728,104.0668],['重庆',29.5630,106.5516],['西安',34.3416,108.9398],
  ['武汉',30.5928,114.3055],['南京',32.0603,118.7969],['杭州',30.2741,120.1551],
  ['哈尔滨',45.8038,126.5350],['沈阳',41.8057,123.4315],['济南',36.6512,117.1201],
  ['郑州',34.7466,113.6254],['长沙',28.2282,112.9388],['昆明',24.8801,102.8329],
  ['兰州',36.0611,103.8343],['乌鲁木齐',43.8256,87.6168],['拉萨',29.6520,91.1721],
  ['呼和浩特',40.8426,111.7519],['南宁',22.8170,108.3665],['香港',22.3193,114.1694],
  ['澳门',22.1987,113.5439],['台北',25.0330,121.5654],['东京',35.6762,139.6503],
  ['首尔',37.5665,126.9780],['纽约',40.7128,-74.0060],['伦敦',51.5074,-0.1278],
  ['巴黎',48.8566,2.3522],['莫斯科',55.7558,37.6173],['悉尼',-33.8688,151.2093],
  ['洛杉矶',34.0522,-118.2437],['新加坡',1.3521,103.8198],['曼谷',13.7563,100.5018]
];
function doSearch() {
  const q = $('searchInput').value.trim();
  if (!q) return;
  // 经纬度 "经度,纬度" 或 "纬度,经度"
  const m = q.match(/^(-?\d+(\.\d+)?)\s*[,，]\s*(-?\d+(\.\d+)?)$/);
  if (m) {
    let a = parseFloat(m[1]), b = parseFloat(m[3]);
    let lat, lng;
    if (a >= -180 && a <= 180 && b >= -90 && b <= 90) { lng = a; lat = b; }
    else { lat = a; lng = b; }
    flyAndSave(lat, lng, `坐标:${lng.toFixed(4)},${lat.toFixed(4)}`);
    return;
  }
  // 内置城市表匹配
  const hit = CITY_DB.find(c => c[0].includes(q) || q.includes(c[0]));
  if (hit) {
    flyAndSave(hit[1], hit[2], hit[0]);
    return;
  }
  // 否则在收藏夹里模糊搜索
  const favHit = [];
  function walk(n){ if(n.name && n.name.includes(q)) favHit.push(n); if(n.children) n.children.forEach(walk); }
  favStore.forEach(walk);
  if (favHit.length) { flyAndSave(favHit[0].lat ?? map.getCenter().lat, favHit[0].lng ?? map.getCenter().lng, favHit[0].name); return; }
  // 再在「海量点图层」（百万级基站/数据点）中按名称检索
  for (const b of bigLayers) {
    const arr = b.layer.findByName(q);
    if (arr.length) {
      const p = arr[0];
      map.setView([p.lat, p.lng], 14);
      L.popup({className:'ov-popup'}).setLatLng([p.lat,p.lng])
        .setContent(`<div class="ov-popup"><div class="pp-name">${p.name||'海量点'}</div><div class="pp-meta">${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}</div>${p.extra?`<div class="pp-meta">${p.extra}</div>`:''}</div>`).openOn(map);
      $('searchInput').value = '';
      return;
    }
  }
  alert('离线模式仅支持：\n· 经纬度 (如 116.3976,39.9055)\n· 内置城市名 (如 北京/纽约)\n· 收藏夹 / 海量点图层中已有对象名称');
}
function flyAndSave(lat, lng, name){
  map.setView([lat, lng], 12);
  addToFav({ id: favId++, name, type:'label', lat, lng, color:'#1e6fd6' });
  renderFav();
}
$('searchGo').onclick = doSearch;
$('searchInput').addEventListener('keydown', e => { if (e.key === 'Enter') doSearch(); });

/* 提示栏 */
let tipTimer; function showTip(html){ const t=$('tipbar'); t.innerHTML=html; t.style.display='block'; }
function hideTip(){ $('tipbar').style.display='none'; }

/* ============================================================
 * 截图导出（Electron 环境由主进程截图，网页环境降级为map canvas）
 * ============================================================ */
function captureMap(){
  if (window.electronAPI && window.electronAPI.capture) {
    window.electronAPI.capture();
    return;
  }
  // 网页降级：尝试对地图 canvas 导出
  try {
    const c = document.querySelector('#map canvas');
    if (c) {
      const a = document.createElement('a');
      a.href = c.toDataURL('image/png');
      a.download = 'ovital-capture.png';
      a.click();
      return;
    }
  } catch (_) {}
  alert('当前环境不直接支持截图，请使用系统截图工具 (Win+Shift+S)。');
}

/* ============================================================
 * 通用对话框
 * ============================================================ */
function openModal(title, bodyHtml, footBtns){
  $('modalTitle').textContent = title;
  $('modalBody').innerHTML = bodyHtml;
  const foot = $('modalFoot'); foot.innerHTML='';
  (footBtns||[{text:'关闭',onclick:closeModal}]).forEach(b=>{
    const btn=document.createElement('button'); btn.textContent=b.text; if(b.primary) btn.className='primary';
    btn.onclick=b.onclick; foot.appendChild(btn);
  });
  $('modalMask').classList.add('show');
}
function closeModal(){ $('modalMask').classList.remove('show'); }
$('modalClose').onclick = closeModal;
$('modalMask').onclick = e => { if(e.target===$('modalMask')) closeModal(); };

/* ============================================================
 * 离线兴趣点（POI）库 + 周边搜索（复刻奥维"探索→周边"）
 * ============================================================ */

/* ============================================================
 * 菜单栏
 * ============================================================ */
const MENUS = {
  system: {
    title:'系统',
    items:[
      { label:'导入对象', act:()=>$('favImport').click() },
      { label:'导出对象(KML)', act:()=>$('favExport').click() },
      { sep:true },
      { label:'保存工程', act:()=>saveProject() },
      { label:'打开工程', act:()=>openProject() },
      { sep:true },
      { label:'坐标转换', act:()=>openCoordConvert() },
      { label:'本地瓦片目录', act:()=>openTileDirDialog() },
      { label:'叠加路网图层', act:()=>toggleRoadOverlay(!overlayRoadLayer || !map.hasLayer(overlayRoadLayer)) },
      { label:'叠加地形阴影', act:()=>toggleTerrainOverlay(!(overlayTerrainLayer && map.hasLayer(overlayTerrainLayer))) },
      { label:'图层管理', act:()=>openLayerManager() },
      { sep:true },
      { label:'系统设置', act:()=>openSettings() },
      { label:'退出', short:'Alt+F4', act:()=>{ if(window.electronAPI&&window.electronAPI.quit) window.electronAPI.quit(); else if(confirm('确定退出？')) window.close(); } }
    ]
  },
  mapswitch: {
    title:'地图切换',
    items: Object.keys(MAP_SOURCES).map(k => ({
      label: MAP_SOURCES[k].name,
      act: () => switchMap(k),
      mark: k === currentSourceKey ? '●' : ''
    }))
  },
  custommap: {
    title:'自定义地图',
    items:[
      { label:'添加共享地图 (二维码/链接)', act:()=>openCustomMapDialog() },
      { label:'我的自定义地图', sub:true, items: customMapMenuItems() }
    ]
  },
  operate: {
    title:'操作',
    items:[
      { label:'添加标签', short:'Enter', act:()=>setTool('label') },
      { label:'画线 / 轨迹', act:()=>setTool('track') },
      { label:'画图形', act:()=>setTool('polygon') },
      { label:'光缆模拟布放', short:'', act:()=>openCableTool() },
      { sep:true },
      { label:'测量距离', short:'Ctrl+L', act:()=>setTool('measure-len') },
      { label:'测量面积', short:'Ctrl+A', act:()=>setTool('measure-area') },
      { sep:true },
      { label:'清空临时对象', act:()=>document.querySelector('.tbtn[data-tool="del"]').click() }
    ]
  },
  view: {
    title:'视图',
    items:[
      { label:'放大', short:'+', act:()=>map.zoomIn() },
      { label:'缩小', short:'-', act:()=>map.zoomOut() },
      { sep:true },
      { label:'工具栏和停靠窗口', sub:true, items:[
        { label:'收藏夹', act:()=>toggleDock() },
        { label:'鹰眼', act:()=>$('eagleToggle').click() },
        { label:'状态栏', act:()=>{ const s=document.getElementById('statusbar'); s.style.display = s.style.display==='none'?'flex':'none'; setTimeout(()=>map.invalidateSize(),50); } }
      ]},
      { label:'全屏', short:'F11', act:()=>toggleFullscreen() },
      { label:'3D 模式', act:()=>enter3DMode() },
      { label:'高程查询', act:()=>queryElevationAtCenter() }
    ]
  },
  help: {
    title:'帮助',
    items:[
      { label:'数据导入说明', act:()=>openHelp('import') },
      { label:'快捷键说明', act:()=>openHelp('shortcut') },
      { sep:true },
      { label:'关于', act:()=>aboutDialog() }
    ]
  }
};

function buildMenu(key){
  const menu = MENUS[key];
  const dd = document.createElement('div'); dd.className='dropdown';
  function render(items){
    items.forEach(it=>{
      if (it.sep){ const s=document.createElement('div'); s.className='sep'; dd.appendChild(s); return; }
      const di=document.createElement('div'); di.className='di'+(it.items?' sub':''); di.style.position='relative';
      di.innerHTML = (it.mark?`<span style="color:#1e6fd6;margin-right:4px">${it.mark}</span>`:'') + it.label +
        (it.short?`<span class="short">${it.short}</span>`:'') + (it.items?' <span style="position:absolute;right:10px;color:#bbb">›</span>':'');
      dd.appendChild(di);
      if (it.items){
        const sub = document.createElement('div'); sub.className='dropdown';
        sub.style.cssText='left:100%;top:-6px;display:none;';
        it.items.forEach(sit=>{
          if (sit.sep){ const s=document.createElement('div'); s.className='sep'; sub.appendChild(s); return; }
          const si=document.createElement('div'); si.className='di';
          si.innerHTML=(sit.mark?`<span style="color:#1e6fd6;margin-right:4px">${sit.mark}</span>`:'')+sit.label+(sit.short?`<span class="short">${sit.short}</span>`:'');
          si.onclick=(e)=>{ e.stopPropagation(); closeAllMenus(); if(sit.act) sit.act(); };
          sub.appendChild(si);
        });
        di.appendChild(sub);
        di.onmouseenter=()=>{ sub.style.display='block'; const r=di.getBoundingClientRect(); if(r.right+210>window.innerWidth){sub.style.left='auto';sub.style.right='100%';}else{sub.style.left='100%';sub.style.right='auto';} };
        di.onmouseleave=()=>{ sub.style.display='none'; };
        di.onclick=(e)=>{ e.stopPropagation(); };
      } else {
        di.onclick = (e)=>{ e.stopPropagation(); closeAllMenus(); if(it.act) it.act(); };
      }
    });
  }
  render(menu.items);
  return dd;
}
function closeAllMenus(){ document.querySelectorAll('.dropdown').forEach(d=>d.remove()); document.querySelectorAll('.menu-item').forEach(m=>m.classList.remove('active')); }

document.querySelectorAll('.menu-item').forEach(mi=>{
  mi.onclick = (e)=>{
    e.stopPropagation();
    const isOpen = mi.classList.contains('active');
    closeAllMenus();
    if (isOpen) return;
    mi.classList.add('active');
    const dd = buildMenu(mi.dataset.menu);
    mi.appendChild(dd);
    // 定位
    const rect = mi.getBoundingClientRect();
    dd.style.left = (rect.left) + 'px';
    dd.style.top = '52px';
    dd.classList.add('show');
  };
});
document.addEventListener('click', closeAllMenus);

function switchMap(key){
  currentSourceKey = key;
  const s = MAP_SOURCES[key];
  map.removeLayer(tileLayer);
  tileLayer = buildTileLayer(key).addTo(map);
  // 离线矢量底图仅在 offline 模式显示
  if (key === 'offline') { if (!map.hasLayer(offlineLandMain)) offlineLandMain.addTo(map); syncGrid(); }
  else { if (map.hasLayer(offlineLandMain)) map.removeLayer(offlineLandMain); if (map.hasLayer(offlineGridMain)) map.removeLayer(offlineGridMain); }
  // 重建鹰眼图层
  eagleMap.eachLayer(l=>eagleMap.removeLayer(l));
  buildTileLayer(key).addTo(eagleMap);
  offlineLandEagle.addTo(eagleMap);
  if (key === 'offline') offlineGridEagle.addTo(eagleMap);
  eagleRect.addTo(eagleMap);
  $('tb-mapname').textContent = s.name;
  renderFav();
}
function toggleDock(){ const d=$('dock'); d.style.display = d.style.display==='none'?'flex':'none'; setTimeout(()=>map.invalidateSize(),50); }
function toggleFullscreen(){ if(!document.fullscreenElement) document.documentElement.requestFullscreen?.(); else document.exitFullscreen?.(); }

/* 图层管理面板（复刻奥维"图层"窗口） */
function openLayerManager(){
  const folderRows = favStore.map(f=>`<div style="display:flex;align-items:center;justify-content:space-between;padding:8px 6px;border-bottom:1px solid #f3f3f3">
    <label style="margin:0;display:flex;gap:8px;align-items:center"><input type="checkbox" ${f.hidden?'':'checked'} onchange="lvFolder('${f.id}',this.checked)"/> ${f.type==='biglayer'?'▦':'📁'} ${f.name}</label>
    <span style="color:#8a96a3;font-size:11px">${f.type==='biglayer'?(f.count+' 点'):(f.children?f.children.length+' 个':'')}</span></div>`).join('');
  const roadOn = overlayRoadLayer && map.hasLayer(overlayRoadLayer);
  const terrainOn = overlayTerrainLayer && map.hasLayer(overlayTerrainLayer);
  openModal('图层管理', `
    <div style="font-size:12px;color:#8a96a3;margin:4px 6px 6px">底图图层</div>
    <div style="display:flex;align-items:center;justify-content:space-between;padding:6px">
      <label style="margin:0;display:flex;gap:8px;align-items:center"><input type="checkbox" id="lvLand" ${map.hasLayer(offlineLandMain)?'checked':''} onchange="lvLand(this.checked)"/> 陆地底图</label>
      <label style="margin:0;display:flex;gap:8px;align-items:center"><input type="checkbox" id="lvGrid" ${map.hasLayer(offlineGridMain)?'checked':''} onchange="lvGrid(this.checked)"/> 经纬网格</label>
    </div>
    <div style="display:flex;align-items:center;justify-content:space-between;padding:6px;border-top:1px solid #f5f5f5">
      <label style="margin:0;display:flex;gap:8px;align-items:center"><input type="checkbox" id="lvRoad" ${roadOn?'checked':''} onchange="lvRoad(this.checked)"/> 叠加路网层 (tiles_road/)</label>
      <span style="color:#8a96a3;font-size:11px">透明叠加</span>
    </div>
    <div style="display:flex;align-items:center;justify-content:space-between;padding:6px;border-top:1px solid #f5f5f5">
      <label style="margin:0;display:flex;gap:8px;align-items:center"><input type="checkbox" id="lvTerrain" ${terrainOn?'checked':''} onchange="lvTerrain(this.checked)"/> 叠加地形阴影 (${terrainSourceKey})</label>
      <span style="color:#8a96a3;font-size:11px">3D地形</span>
    </div>
    <hr style="border:none;border-top:1px solid #eee">
    <div style="font-size:12px;color:#8a96a3;margin:6px">收藏夹 / 海量点图层</div>
    ${folderRows||'<div style="color:#8a96a3;padding:8px">暂无文件夹</div>'}
    <div class="cmap-tip" style="margin-top:10px">
      <b>使用提示</b>：在「地图切换」选择「本地卫星瓦片」加载卫星图，再勾选「叠加路网层」即可在卫星图上看到路网。<br>
      勾选「叠加地形阴影」可查看地形起伏，配合「视图→3D模式」获得立体地形效果。<br>
      卫星/路网/地形瓦片需提前在有网设备用「下载」按钮下载（预设含青海省范围，支持19级）。
    </div>
  `, [{text:'关闭',onclick:closeModal,primary:true}]);
  window.lvLand=on=>{ if(on&&!map.hasLayer(offlineLandMain)) offlineLandMain.addTo(map); if(!on&&map.hasLayer(offlineLandMain)) map.removeLayer(offlineLandMain); };
  window.lvGrid=on=>{ if(on){ syncGridForced(); } else { if(map.hasLayer(offlineGridMain)) map.removeLayer(offlineGridMain); } };
  window.lvRoad=on=>{ toggleRoadOverlay(on); };
  window.lvTerrain=on=>{ toggleTerrainOverlay(on); };
  window.lvFolder=(id,on)=>{ const f=favStore.find(x=>x.id==id); if(!f) return; f.hidden=!on; applyVisibility(); renderFav(); };
}
function syncGridForced(){ if(!map.hasLayer(offlineGridMain)) offlineGridMain.addTo(map); }

/* ============================================================
 * 光缆模拟布放（核心业务：站点×基站 之间测距 + 随遇接入估算）
 * ============================================================ */
let cableMode = false;
function openCableTool(){
  const bsCount = bigLayers.reduce((a,b)=>a+b.layer.pts.length,0);
  openModal('光缆模拟布放', `
    <p style="color:#8a96a3;font-size:12px;line-height:1.7">
      用于某地点到基站的测距与光缆布放模拟（随遇接入）。可直接输入坐标/名称，或在地图上依次点选两点（自动吸附最近的导入点/基站）。
    </p>
    <label>起点（名称或 经度,纬度）</label>
    <input id="cbA" placeholder="如：114.05,22.55 或 OLT-A" />
    <label>终点基站（名称，将从已导入 ${bsCount.toLocaleString()} 个点中匹配）</label>
    <input id="cbB" placeholder="如：基站-编号001" />
    <label>光缆余量系数</label>
    <select id="cbMargin"><option value="1.05">5%</option><option value="1.07" selected>7%</option><option value="1.10">10%</option><option value="1.00">无余量</option></select>
    <div id="cbRes" style="margin-top:8px;font-size:12px;line-height:1.8;background:rgba(10,89,247,.05);padding:10px 12px;border-radius:12px;display:none"></div>
  `, [
    { text:'地图点选两点', onclick:()=>{ closeModal(); startCablePick(); } },
    { text:'生成光缆', primary:true, onclick:()=>{
      const A=resolvePlace($('cbA').value), B=resolveStation($('cbB').value);
      if(!A){ alert('无法解析起点，请输入正确的 经度,纬度 或已存在对象名'); return; }
      if(!B){ alert('未找到匹配的终点基站，请检查名称（当前已导入 '+bsCount+' 个点）'); return; }
      drawCable(A,B, parseFloat($('cbMargin').value));
      closeModal();
    }}
  ]);
}
// 名称/坐标解析：先查收藏夹对象，再查海量点图层，最后当坐标
function resolvePlace(q){
  q=(q||'').trim(); if(!q) return null;
  if(/^[-+]?[\d.]+[,，\s]+[-+]?[\d.]+$/.test(q)){ const [a,b]=q.split(/[,，\s]+/).map(Number); return {lat:b,lng:a, name:q}; }
  // 收藏夹对象
  let hit=null;
  favStore.forEach(n=>{ (n.children||[]).forEach(c=>{ if(c.name===q||(c.name&&c.name.includes(q))) hit=c; }); if(n.name===q) hit=n; });
  if(hit) return {lat:hit.lat, lng:hit.lng, name:hit.name};
  // 海量点
  for(const b of bigLayers){ const arr=b.layer.findByName(q); if(arr.length){ return {lat:arr[0].lat,lng:arr[0].lng,name:arr[0].name}; } }
  return null;
}
function resolveStation(q){
  q=(q||'').trim(); if(!q) return null;
  for(const b of bigLayers){
    const arr=b.layer.findByName(q);
    if(arr.length) return {lat:arr[0].lat,lng:arr[0].lng,name:arr[0].name};
  }
  // 退化为普通地点
  return resolvePlace(q);
}
function drawCable(A,B,margin){
  const latlngs=[L.latLng(A.lat,A.lng), L.latLng(B.lat,B.lng)];
  const d=A && B ? L.latLng(A.lat,A.lng).distanceTo(L.latLng(B.lat,B.lng)) : 0;
  const line=L.polyline(latlngs,{color:'#e63946',weight:3,dashArray:'8,5'}).addTo(map);
  const label=L.marker(L.latLng((A.lat+B.lat)/2,(A.lng+B.lng)/2),{icon:labelDivIcon(fmtLen(d)+' (缆'+fmtLen(d*(margin||1))+')','#e63946')}).addTo(map);
  addToFav({ id:favId++, name:`光缆 ${A.name}→${B.name}`, type:'track', latlngs });
  map.fitBounds(latlngs, {padding:[60,60]});
  alert(`光缆布放模拟完成：\n${A.name} → ${B.name}\n直线距离：${fmtLen(d)}\n含余量光缆长度：${fmtLen(d*(margin||1))}`);
}
function startCablePick(){
  cableMode=true; let picks=[]; showTip('光缆模式：<b>点击地图第 1 点</b>（自动吸附最近导入点），再点第 2 点结束。Esc 取消。');
  const handler=e=>{
    const snap = nearestImported(e.latlng);
    const p = snap ? {lat:snap.lat,lng:snap.lng,name:snap.name} : {lat:e.latlng.lat,lng:e.latlng.lng,name:e.latlng.lat.toFixed(4)+','+e.latlng.lng.toFixed(4)};
    picks.push(p);
    L.circleMarker([p.lat,p.lng],{radius:5,color:'#e63946',fillColor:'#fff',fillOpacity:1}).addTo(map);
    if(picks.length===2){ map.off('click',handler); cableMode=false; hideTip(); drawCable(picks[0],picks[1],1.07); }
  };
  map.on('click', handler);
  const esc=e=>{ if(e.key==='Escape'){ map.off('click',handler); cableMode=false; hideTip(); } };
  document.addEventListener('keydown',esc,{once:true});
}
function nearestImported(latlng){
  let best=null,bd=Infinity;
  for(const b of bigLayers){ const r=b.layer.queryNearest(latlng, 5000); if(r && r.dist<bd){ bd=r.dist; best=r.point; } }
  return best;
}

/* 本地瓦片目录：选择文件夹或指向 tiles/ 并加载 */
function openTileDirDialog(){
  openModal('本地瓦片目录', `
    <p style="color:var(--hw-sub);font-size:12px;line-height:1.7">
      将奥维导出的离线瓦片（XYZ 结构 <code>tiles/{z}/{x}/{y}.png</code>）放入本软件目录的 <code>tiles/</code> 文件夹，即可在「地图切换」选择「本地瓦片目录」加载真实影像。
    </p>
    <label>方式一：直接选择 tiles 文件夹（仅本会话生效）</label>
    <input type="file" id="tdDir" webkitdirectory directory multiple style="width:100%;font-size:12px" />
    <label>方式二：加载当前目录的 tiles/（离线包自带）</label>
    <div class="cmap-tip">已在软件目录放置 tiles/ 后，点下方按钮切换到底图。也可通过「地图切换 → 本地瓦片目录」。</div>
  `, [
    { text:'关闭', onclick:closeModal },
    { text:'加载选中文件夹', primary:true, onclick:()=>{
      const fi=$('tdDir').files; if(!fi||!fi.length){ alert('请先选择一个包含瓦片的文件夹（选目录本身，不是单个文件）。'); return; }
      loadTileFolder(fi); closeModal();
    }},
    { text:'切换到底图', onclick:()=>{ switchMap('local_tiles'); closeModal(); } }
  ]);
}
// 从 FileList 加载本地瓦片（Blob URL）
let blobTileLayer=null;
function loadTileFolder(fileList){
  // 建立 z/x/y -> objectURL 映射
  const map2={}; let cnt=0;
  for(const f of fileList){
    const p=(f.webkitRelativePath||f.name).split('/');
    const m=p[p.length-1].match(/^(\d+)\.png$/i); if(!m) continue;
    const y=m[1];
    const z=p[p.length-3], x=p[p.length-2];
    if(z&&x&&/^\d+$/.test(z)&&/^\d+$/.test(x)){ map2[`${z}/${x}/${y}`]=f; cnt++; }
  }
  if(!cnt){ alert('未在所选文件夹中找到 {z}/{x}/{y}.png 结构的瓦片。'); return; }
  if(blobTileLayer&&map.hasLayer(blobTileLayer)) map.removeLayer(blobTileLayer);
  if(map.hasLayer(offlineLandMain)) map.removeLayer(offlineLandMain);
  if(map.hasLayer(offlineGridMain)) map.removeLayer(offlineGridMain);
  const urlFn=(coords)=>{
    const key=`${coords.z}/${coords.x}/${coords.y}`; const f=map2[key];
    if(!f) return 'data:image/png;base64,iVBORw0KGgo=';
    return URL.createObjectURL(f);
  };
  blobTileLayer=L.tileLayer(urlFn,{maxZoom:18,errorTileUrl:''}).addTo(map);
  currentSourceKey='local_tiles';
  $('tb-mapname').textContent='本地瓦片 ('+cnt+'张)';
  alert('已载入 '+cnt+' 张本地瓦片（仅本会话生效）。');
}

/* 设置对话框 */
function openSettings(){
  openModal('系统设置', `
    <label>默认地图源</label>
    <select id="setMap">${Object.keys(MAP_SOURCES).map(k=>`<option value="${k}" ${k===currentSourceKey?'selected':''}>${MAP_SOURCES[k].name}</option>`).join('')}</select>
    <label>坐标显示格式</label>
    <select id="setCoord"><option>度分秒 (DMS)</option><option selected>十进制 (DD)</option></select>
    <label class=""><input type="checkbox" id="setEagle" checked /> 显示鹰眼窗口</label>
    <label><input type="checkbox" id="setStatus" checked /> 显示状态栏</label>
    <p style="color:#8a96a3;margin-top:8px">网页版复刻，部分设置仅作演示。</p>
  `, [
    { text:'取消', onclick:closeModal },
    { text:'确定', primary:true, onclick:()=>{ const k=$('setMap').value; if(k!==currentSourceKey) switchMap(k);
      $('eagle').style.display=$('setEagle').checked?'block':'none';
      document.getElementById('statusbar').style.display=$('setStatus').checked?'flex':'none';
      closeModal(); } }
  ]);
}
function loginDialog(){
  openModal('登录奥维账户', `
    <label>用户名 / 手机号</label><input type="text" id="lgUser" placeholder="输入账户" />
    <label>密码</label><input type="password" id="lgPwd" placeholder="输入密码" />
    <p style="color:#8a96a3;margin-top:8px">演示版：登录状态仅本地记录，不会上传。</p>
  `,[
    { text:'取消', onclick:closeModal },
    { text:'登录', primary:true, onclick:()=>{ const u=$('lgUser').value||'演示用户'; $('tb-user').textContent='@'+u; closeModal(); } }
  ]);
}
/* 本地昵称 / 账户 / 好友 / 队伍（离线可交互） */
function getNick(){ try{ return localStorage.getItem('ov_nick')||'离线用户'; }catch(_){ return '离线用户'; } }
function aboutDialog(){
  openModal('关于', `
    <div style="text-align:center;padding:10px">
      <div style="font-size:22px;font-weight:bold;color:#1e6fd6;font-style:italic">O 奥维互动地图</div>
      <div style="margin:6px 0;color:#5a6878">离线桌面版 · 对标 PC v10.6.2</div>
      <div style="border-top:1px solid #eee;padding-top:8px;color:#8a96a3;text-align:left;font-size:11px">
        • 地图引擎：Leaflet（本地集成）<br>• 完全离线运行，不依赖任何网络服务<br>• 功能：标签、轨迹、图形、测距、测面积、搜索、收藏夹、鹰眼、数据导入导出<br>
        <span style="color:#c0392b">说明：本软件为界面与交互的离线复刻版，非奥维官方产品。地图默认使用内置矢量底图，可将奥维导出的离线瓦片放入 tiles/ 目录加载真实影像。</span>
      </div>
    </div>
  `, [{ text:'关闭', onclick:closeModal, primary:true }]);
}
const HELP_CONTENT = {
  guide: `<h3 style="margin:4px 0 8px">新手使用指南（离线版）</h3>
    <ol style="padding-left:18px;line-height:1.8">
      <li><b>添加标签</b>：工具栏「标签」→ 地图点击 → 设置名称/经纬度/颜色 → 确定。</li>
      <li><b>画线/轨迹</b>：工具栏「轨迹」→ 连续点击节点 → 双击结束。</li>
      <li><b>画图形</b>：工具栏「图形」→ 点击顶点 → 双击闭合。</li>
      <li><b>测距/测面积</b>：工具栏「测距」「面积」→ 点击绘制 → 双击结束，结果在状态栏。</li>
      <li><b>搜索</b>：顶部输入框输入 <b>经度,纬度</b>（如 116.3976,39.9055）或内置城市名。</li>
      <li><b>导入数据</b>：收藏夹底部「⇩导入」支持 KML/KMZ/OVObj，或粘贴经纬度文本批量建标签。</li>
      <li><b>地图切换</b>：菜单「地图切换」选择离线矢量底图或本地瓦片目录。</li>
    </ol>`,
  shortcut: `<h3 style="margin:4px 0 8px">快捷键</h3>
    <table style="font-size:12px;width:100%">
      <tr><td>+ / -</td><td>放大 / 缩小</td></tr>
      <tr><td>Esc</td><td>取消当前绘制</td></tr>
      <tr><td>Enter（标签模式）</td><td>在中心添加标签</td></tr>
      <tr><td>Ctrl+L</td><td>测量距离</td></tr>
      <tr><td>Ctrl+A</td><td>测量面积</td></tr>
      <tr><td>L</td><td>定位到地图中心</td></tr>
    </table>`,
  import: `<h3 style="margin:4px 0 8px">数据导入说明</h3>
    <p style="line-height:1.8">在收藏夹底部点击「⇩导入」，选择文件：</p>
    <ul style="padding-left:18px;line-height:1.8">
      <li><b>KML / KMZ</b>：Google Earth / 奥维导出的矢量，含标签、轨迹、多边形。KMZ 为压缩包自动解压。</li>
      <li><b>OVObj</b>：奥维原生对象格式（XML）。</li>
      <li><b>经纬度文本</b>：每行一个 <code>名称,经度,纬度</code>（如 点位A,116.4,39.9），可批量生成标签。</li>
    </ul>
    <p style="color:#8a96a3;margin-top:6px">提示：导入后对象自动进入对应收藏夹文件夹，可保存为工程文件随时复用。</p>`
};
function openHelp(key){
  openModal('帮助', HELP_CONTENT[key] || '暂无内容', [{ text:'关闭', onclick:closeModal, primary:true }]);
}

/* ============================================================
 * 坐标转换工具（复刻奥维"工具箱→坐标转换"）
 * 支持：十进制↔度分秒↔度分；WGS84↔GCJ-02↔BD-09；高斯投影平面坐标
 * 纯离线实现，便于在无网环境核对奥维坐标。
 * ============================================================ */
const PI = Math.PI, A = 6378245.0, EE = 0.00669342162296594323;
function outOfChina(lat, lng){ return !(lng>73.66&&lng<135.05&&lat>3.86&&lat<53.55); }
function tLat(lng, lat){ let r=-100+2*lng+3*lat+0.2*lat*lat+0.1*lng*lat+0.2*Math.sqrt(Math.abs(lng));
  r += (20*Math.sin(6*lng*PI)+20*Math.sin(2*lng*PI))*2/3; r += (20*Math.sin(lat*PI)+40*Math.sin(lat/3*PI))*2/3;
  r += (160*Math.sin(lat/12*PI)+320*Math.sin(lat*PI/30))*2/3; return r; }
function tLng(lng, lat){ let r=300+lng+2*lat+0.1*lng*lng+0.1*lng*lat+0.1*Math.sqrt(Math.abs(lng));
  r += (20*Math.sin(6*lng*PI)+20*Math.sin(2*lng*PI))*2/3; r += (20*Math.sin(lng*PI)+40*Math.sin(lng/3*PI))*2/3;
  r += (150*Math.sin(lng/12*PI)+300*Math.sin(lng/30*PI))*2/3; return r; }
function wgs2gcj(lat, lng){ if(outOfChina(lat,lng)) return [lat,lng];
  let dLat=tLat(lng,lat), dLng=tLng(lng,lat); let rad=lat/180*PI;
  let magic=Math.sin(rad); magic=1-EE*magic*magic; const sqrtMagic=Math.sqrt(magic);
  dLat=(dLat*180)/((A*(1-EE))/(magic*sqrtMagic)*PI); dLng=(dLng*180)/(A/sqrtMagic*Math.cos(rad)*PI);
  return [lat+dLat, lng+dLng]; }
function gcj2wgs(lat,lng){ const g=wgs2gcj(lat,lng); return [lat+(lat-g[0]), lng+(lng-g[1])]; }
function gcj2bd(lat,lng){ const x=lng, y=lat; const z=Math.sqrt(x*x+y*y)+0.00002*Math.sin(y*PI);
  const t=Math.atan2(y,x)+0.000003*Math.cos(x*PI); return [z*Math.sin(t)+0.0065, z*Math.cos(t)+0.006]; }
function bd2gcj(lat,lng){ const x=lng-0.0065, y=lat-0.006; const z=Math.sqrt(x*x+y*y)-0.00002*Math.sin(y*PI);
  const t=Math.atan2(y,x)-0.000003*Math.cos(x*PI); return [z*Math.sin(t), z*Math.cos(t)]; }
function wgs2bd(lat,lng){ const g=wgs2gcj(lat,lng); return gcj2bd(g[0],g[1]); }
function bd2wgs(lat,lng){ const g=bd2gcj(lat,lng); return gcj2wgs(g[0],g[1]); }
// 高斯投影（横轴墨卡托，默认中央经线 114°E，即 CGCS2000/西安80 常用）
function ll2utm(lat, lng, L0=114){ const a=6378137, e2=0.00669437999013;
  const rad=d=>d*PI/180; const lo=rad(lng-L0), B=rad(lat);
  const N=a/Math.sqrt(1-e2*Math.sin(B)*Math.sin(B));
  const T=Math.tan(B)*Math.tan(B), C=e2*Math.cos(B)*Math.cos(B), A0=Math.cos(B)*lo;
  const M=a*((1-e2/4-3*e2*e2/64-5*e2*e2*e2/256)*B-(3*e2/8+3*e2*e2/32+45*e2*e2*e2/1024)*Math.sin(2*B)+(15*e2*e2/256+45*e2*e2*e2/1024)*Math.sin(4*B)-35*e2*e2*e2/3072*Math.sin(6*B));
  let x = 0.5*N*Math.sin(2*B)*Math.pow(A0,2) + N*Math.sin(B)*Math.cos(B)*Math.pow(A0,4)/24*(5-T+9*C+4*C*C)+N*Math.sin(B)*Math.pow(Math.cos(B),5)*Math.pow(A0,6)/720*(61-58*T+T*T+270*C-330*T*C);
  x = 6367449.145*(B-Math.sin(2*B)/2+Math.sin(4*B)/16-Math.sin(6*B)/48)+x;
  let y = N*(A0+Math.cos(B)*Math.cos(B)*(1-T+C)*Math.pow(A0,3)/6+N*Math.pow(Math.cos(B),4)*(5-18*T+T*T+14*C-58*T*C)/120*Math.pow(A0,5));
  return [ (Math.abs(lng-L0)<=0? (lng>=L0?500000:500000+Math.pow(10,6)) : 0)+y, x ]; }
function dmsToDeg(d,m,s,p){ return (p==='S'||p==='W'?-1:1)*(d+ m/60 + s/3600); }
function degToDms(v){ const sign=v<0?'-':''; v=Math.abs(v); const d=Math.floor(v), m=Math.floor((v-d)*60), s=((v-d)*60-m)*60; return `${sign}${d}°${m}′${s.toFixed(2)}″`; }

function openCoordConvert(){
  openModal('坐标转换', `
    <div class="cmap-tip" style="margin-top:0">
      <b>源坐标系</b>：常用类型 — WGS84(GPS/奥维默认)、GCJ-02(高德/腾讯)、BD-09(百度)。
    </div>
    <div class="row">
      <div><label>经度</label><input id="ccLng" type="number" step="0.000001" value="116.3975" /></div>
      <div><label>纬度</label><input id="ccLat" type="number" step="0.000001" value="39.9087" /></div>
    </div>
    <div class="row">
      <div><label>源坐标</label><select id="ccFrom">
        <option value="wgs84">WGS84</option><option value="gcj02">GCJ-02</option><option value="bd09">BD-09</option></select></div>
      <div><label>目标坐标</label><select id="ccTo">
        <option value="gcj02">GCJ-02</option><option value="wgs84">WGS84</option><option value="bd09">BD-09</option></select></div>
    </div>
    <div id="ccOut" style="margin-top:10px;font-size:12px;line-height:1.9;background:rgba(10,89,247,.05);padding:10px 12px;border-radius:12px"></div>
    <label>十进制 ↔ 度分秒</label>
    <div class="row">
      <div><input id="ccDmsIn" placeholder="39°54′31.32″" style="margin-bottom:6px"/><button onclick="ccDmsToDeg()">度分秒→十进制</button></div>
      <div><input id="ccDegIn" placeholder="39.9087" style="margin-bottom:6px"/><button onclick="ccDegToDms()">十进制→度分秒</button></div>
    </div>
    <div class="cmap-tip">高斯投影：以中央经线 114°E 计算平面坐标(X北,Y东)，可用于工程放样核对。</div>
    <button onclick="ccUtm()" style="margin-top:4px">计算高斯平面坐标 (114°E)</button>
    <div id="ccUtmOut" style="margin-top:6px;font-size:12px"></div>
  `, [
    { text:'关闭', onclick:closeModal },
    { text:'转到地图', primary:true, onclick:()=>{
        const lat=parseFloat($('ccLat').value), lng=parseFloat($('ccLng').value);
        if(isNaN(lat)||isNaN(lng)){alert('请输入有效经纬度');return;}
        map.setView([lat,lng],14); addToFav({id:favId++,name:`转换点 ${lng.toFixed(4)},${lat.toFixed(4)}`,type:'label',lat,lng,color:'#1e6fd6'}); renderFav(); closeModal();
      }}
  ]);
  ccRefresh();
  $('ccLng').addEventListener('input',ccRefresh); $('ccLat').addEventListener('input',ccRefresh);
  $('ccFrom').addEventListener('change',ccRefresh); $('ccTo').addEventListener('change',ccRefresh);
  function ccRefresh(){
    const lat=parseFloat($('ccLat').value), lng=parseFloat($('ccLng').value);
    if(isNaN(lat)||isNaN(lng)){ $('ccOut').textContent='—'; return; }
    let p=[lat,lng];
    const f=$('ccFrom').value, t=$('ccTo').value;
    const toname={wgs84:'WGS84',gcj02:'GCJ-02',bd09:'BD-09'};
    if(f!==t){ let g=[lat,lng];
      if(f==='wgs84'&&t==='gcj02') g=wgs2gcj(lat,lng);
      else if(f==='gcj02'&&t==='wgs84') g=gcj2wgs(lat,lng);
      else if(f==='wgs84'&&t==='bd09') g=wgs2bd(lat,lng);
      else if(f==='bd09'&&t==='wgs84') g=bd2wgs(lat,lng);
      else if(f==='gcj02'&&t==='bd09') g=gcj2bd(lat,lng);
      else if(f==='bd09'&&t==='gcj02') g=bd2gcj(lat,lng);
      p=g;
    }
    $('ccOut').innerHTML = `转换结果（${toname[f]}→${toname[t]}）：<br>经度 <b>${p[1].toFixed(7)}</b>　纬度 <b>${p[0].toFixed(7)}</b><br>度分秒：<b>${degToDms(p[1])}, ${degToDms(p[0])}</b>`;
  }
  window.ccDmsToDeg=()=>{ try{ const s=$('ccDmsIn').value.trim();
    const m=s.match(/(-?\d+)°\s*(\d+)′\s*([\d.]+)″/);
    if(m){ const deg=dmsToDeg(+m[1],+m[2],+m[3], s.includes('S')||s.includes('W')?'S':'N'); $('ccDegIn').value=deg.toFixed(7);} else alert('格式如 39°54′31.32″'); }catch(e){alert(e.message);} };
  window.ccDegToDms=()=>{ const v=parseFloat($('ccDegIn').value); if(isNaN(v)){alert('请输入十进制');return;} $('ccDmsIn').value=degToDms(v); };
  window.ccUtm=()=>{ const lat=parseFloat($('ccLat').value), lng=parseFloat($('ccLng').value); if(isNaN(lat)||isNaN(lng)){alert('请输入经纬度');return;}
    const [y,x]=ll2utm(lat,lng); $('ccUtmOut').innerHTML=`平面坐标：X(北) <b>${x.toFixed(3)}</b>　Y(东) <b>${y.toFixed(3)}</b> 米（中央经线114°E）`; };
}

/* 记录轨迹（真实GPS + 离线回退 + 计时） */
let recTimer=null, recPts=[], recLine=null, recStart=0, recSeconds=0, recUseGPS=false, recTick=null;
const recLayer = L.layerGroup().addTo(map);
function startRecordTrack(){
  if (recTimer){ stopRecordTrack(true); return; }
  recPts=[]; recStart=Date.now();
  const useGPS = !!navigator.geolocation;
  recUseGPS = useGPS;
  // 先用中心落第一个点
  recPts.push(map.getCenter().clone());
  recLine = L.polyline(recPts,{color:'#9b5de5',weight:4}).addTo(recLayer);
  if (useGPS){
    try {
      window._geoWatch = navigator.geolocation.watchPosition(p=>{
        const ll=L.latLng(p.coords.latitude, p.coords.longitude);
        recPts.push(ll); recLine.addLatLng(ll); map.setView(ll, Math.max(map.getZoom(),14));
      }, ()=>{ /* 失败则回退地图中心 */ }, { enableHighAccuracy:true, maximumAge:1000, timeout:8000 });
    } catch(_){}
  }
  recTimer = setInterval(()=>{ // 若无GPS，以地图中心采样（模拟移动端轨迹记录）
    if (!recUseGPS){ const c=map.getCenter(); recPts.push(c.clone()); recLine.addLatLng(c); }
    recSeconds=Math.floor((Date.now()-recStart)/1000);
    showTip(`● 记录中 ${String(Math.floor(recSeconds/60)).padStart(2,'0')}:${String(recSeconds%60).padStart(2,'0')}　已记录 ${recPts.length} 点　点击「记录轨迹」结束`);
  }, 2000);
  showTip('● 开始记录轨迹（GPS定位中…）。再次点击「记录轨迹」结束并保存。');
}
function stopRecordTrack(notify){
  clearInterval(recTimer); recTimer=null;
  if (window._geoWatch && navigator.geolocation) { try{navigator.geolocation.clearWatch(window._geoWatch);}catch(_){} }
  recLayer.clearLayers();
  if (recPts.length>1){
    const name='轨迹'+new Date().toLocaleString('zh-CN',{hour12:false});
    addToFav({ id: favId++, name, type:'track', latlngs: recPts.slice() });
    renderFav();
    if(notify) alert(`轨迹已保存「${name}」：共 ${recPts.length} 个采样点，时长约 ${recSeconds}s。`);
  } else if(notify){ alert('记录点数不足，未保存。'); }
  recPts=[]; recLine=null; hideTip();
}

/* GPS 定位（真实定位 + 离线回退） */
let myLocMarker=null;
function doLocate(){
  if (!navigator.geolocation){
    alert('当前环境不支持 GPS 定位。已为你定位到当前地图中心（离线模拟位置）。\n在 Windows 桌面版中可接蓝牙/GPS 接收器获取真实坐标。');
    map.setView(map.getCenter(), Math.max(map.getZoom(),12)); return;
  }
  showTip('● 正在获取 GPS 定位…');
  navigator.geolocation.getCurrentPosition(p=>{
    const ll=L.latLng(p.coords.latitude,p.coords.longitude);
    map.setView(ll, Math.max(map.getZoom(),15));
    if(myLocMarker){ map.removeLayer(myLocMarker); }
    myLocMarker=L.marker(ll,{icon:L.divIcon({className:'',iconSize:[24,24],iconAnchor:[12,12],
      html:`<div style="width:18px;height:18px;border-radius:50%;background:#0A59F7;border:3px solid #fff;box-shadow:0 0 0 4px rgba(10,89,247,.3)"></div>`})}).addTo(map);
    myLocMarker.bindPopup(`<div class="ov-popup"><div class="pp-name">我的位置</div><div class="pp-meta">${ll.lat.toFixed(6)}, ${ll.lng.toFixed(6)}</div><div class="pp-meta">精度 ±${p.coords.accuracy?p.coords.accuracy.toFixed(0):'?' } m</div></div>`).openPopup();
    addToFav({ id:favId++, name:'我的位置', type:'label', lat:ll.lat, lng:ll.lng, color:'#0A59F7' });
    renderFav(); hideTip();
  }, err=>{
    alert('GPS 定位失败（'+err.message+'）。\n离线环境可在「系统→坐标转换」手动输入坐标定点。');
    map.setView(map.getCenter(), Math.max(map.getZoom(),12)); hideTip();
  }, { enableHighAccuracy:true, timeout:10000, maximumAge:0 });
}

/* 3D 模式：立体倾斜 + 地形阴影叠加 + 可调角度 + 高程信息 */
let is3D = false;
let terrainOverlayIn3D = false; // 3D模式启动前地形叠加状态
let d3TiltAngle = 45; // 默认倾斜角度
let d3Panel = null;   // 3D控制面板

function enter3DMode(){
  is3D = !is3D;
  if(is3D){
    map.setZoom(Math.max(map.getZoom(), 10));
    // 记录地形叠加状态，3D模式下自动开启地形叠加
    terrainOverlayIn3D = (overlayTerrainLayer && map.hasLayer(overlayTerrainLayer));
    if (!terrainOverlayIn3D) toggleTerrainOverlay(true);
    // 应用CSS 3D变换
    apply3DTransform();
    // 创建3D控制面板
    create3DPanel();
    showTip('已开启 3D 立体视角。可拖动滑块调节倾斜角度，地形阴影已自动叠加。再次点此或菜单「视图→关闭3D」退出。');
    if(currentSourceKey === 'offline' || currentSourceKey === 'local_tiles'){
      // 离线矢量底图3D效果有限，提示用户
      console.log('[3D] 提示：3D视角下建议使用卫星影像底图获得更真实效果');
    }
  } else {
    exit3DMode();
  }
}

function apply3DTransform(){
  // 将3D变换应用于父容器 #mapwrap 而非 #map 本身
  // 这样 Leaflet 的 getBoundingClientRect() 不受变换影响，坐标映射保持精确
  const wrap = $('mapwrap');
  const mapEl = $('map');
  wrap.style.perspective = '1200px';
  wrap.style.transition = 'transform .5s ease';
  wrap.style.transform = `rotateX(${d3TiltAngle}deg) scale(1.04)`;
  wrap.style.transformOrigin = 'center 75%';
  // 确保 #map 本身无变换，保持坐标精确
  mapEl.style.transform = 'none';
  mapEl.style.perspective = '';
}

function exit3DMode(){
  is3D = false;
  const wrap = $('mapwrap');
  const mapEl = $('map');
  wrap.style.transform = '';
  wrap.style.perspective = '';
  wrap.style.transition = '';
  mapEl.style.transform = '';
  // 恢复3D前的地形叠加状态
  if (!terrainOverlayIn3D) toggleTerrainOverlay(false);
  // 移除3D控制面板
  if (d3Panel) { d3Panel.remove(); d3Panel = null; }
  hideTip();
}

/* 3D控制面板：倾斜角度滑块 + 地形叠加开关 + 高程查询 */
function create3DPanel(){
  if (d3Panel) d3Panel.remove();
  d3Panel = document.createElement('div');
  d3Panel.id = 'd3-panel';
  d3Panel.style.cssText = `
    position:fixed; top:70px; right:16px; z-index:1500;
    background:rgba(255,255,255,.82); backdrop-filter:blur(20px); -webkit-backdrop-filter:blur(20px);
    border-radius:16px; padding:16px 18px; box-shadow:0 8px 32px rgba(0,0,0,.12);
    font-size:13px; min-width:240px; border:1px solid rgba(255,255,255,.6);
  `;
  const terrainOn = overlayTerrainLayer && map.hasLayer(overlayTerrainLayer);
  d3Panel.innerHTML = `
    <div style="font-weight:700;color:#1c1c1e;margin-bottom:10px;display:flex;align-items:center;gap:6px">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0A59F7" stroke-width="2"><path d="M3 18 L9 10 L14 15 L21 6"/><path d="M3 22 L21 22" stroke-width="1"/></svg>
      3D 地形视角
    </div>
    <div style="margin-bottom:12px">
      <label style="color:#8a96a3;font-size:11px;display:block;margin-bottom:4px">倾斜角度: <span id="d3-angle-val">${d3TiltAngle}°</span></label>
      <input type="range" id="d3-angle" min="0" max="65" value="${d3TiltAngle}" step="1"
        style="width:100%;height:4px;border-radius:2px;background:#e0e0e0;appearance:none;-webkit-appearance:none;outline:none" />
    </div>
    <div style="margin-bottom:10px">
      <label style="display:flex;align-items:center;gap:8px;cursor:pointer">
        <input type="checkbox" id="d3-terrain" ${terrainOn?'checked':''} style="accent-color:#0A59F7" />
        <span style="color:#1c1c1e">地形阴影叠加</span>
      </label>
    </div>
    <div style="margin-bottom:10px">
      <label style="color:#8a96a3;font-size:11px;display:block;margin-bottom:4px">地形透明度: <span id="d3-opacity-val">45%</span></label>
      <input type="range" id="d3-opacity" min="0" max="80" value="45" step="5"
        style="width:100%;height:4px;border-radius:2px;background:#e0e0e0;appearance:none;-webkit-appearance:none;outline:none" />
    </div>
    <button id="d3-elev" style="width:100%;padding:8px;border-radius:10px;border:none;background:#0A59F7;color:#fff;font-size:12px;cursor:pointer;font-weight:600;margin-bottom:8px">
      查询当前位置高程
    </button>
    <div id="d3-elev-result" style="font-size:11px;color:#8a96a3;text-align:center;min-height:16px"></div>
    <div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(0,0,0,.06);font-size:10px;color:#aeaeb2;line-height:1.5">
      3D模式下所有绘制/测距/光缆操作正常可用。倾斜越大地形立体感越强。
    </div>
  `;
  document.body.appendChild(d3Panel);

  // 倾斜角度滑块
  const angleSlider = document.getElementById('d3-angle');
  angleSlider.oninput = (e) => {
    d3TiltAngle = parseInt(e.target.value);
    document.getElementById('d3-angle-val').textContent = d3TiltAngle + '°';
    apply3DTransform();
  };
  // 自定义滑块样式（thumb）
  const styleId = 'd3-slider-style';
  if (!document.getElementById(styleId)) {
    const st = document.createElement('style');
    st.id = styleId;
    st.textContent = `#d3-panel input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:16px;height:16px;border-radius:50%;background:#0A59F7;cursor:pointer;box-shadow:0 2px 6px rgba(10,89,247,.4)}`;
    document.head.appendChild(st);
  }

  // 地形叠加开关
  document.getElementById('d3-terrain').onchange = (e) => {
    toggleTerrainOverlay(e.target.checked);
  };

  // 地形透明度
  document.getElementById('d3-opacity').oninput = (e) => {
    const v = parseInt(e.target.value);
    document.getElementById('d3-opacity-val').textContent = v + '%';
    if (overlayTerrainLayer) overlayTerrainLayer.setOpacity(v / 100);
  };

  // 高程查询按钮
  document.getElementById('d3-elev').onclick = async () => {
    const c = map.getCenter();
    const resultEl = document.getElementById('d3-elev-result');
    resultEl.textContent = '查询中...';
    const est = elevationEstimate(c.lat, c.lng);
    if (elevationOnline) {
      const h = await queryElevationOnline(c.lat, c.lng);
      if (h !== null) {
        resultEl.innerHTML = `<b style="color:#0A59F7">${h} m</b> (在线数据)<br><span style="color:#aeaeb2">${c.lat.toFixed(4)}, ${c.lng.toFixed(4)}</span>`;
        return;
      }
    }
    resultEl.innerHTML = `<b style="color:#e63946">≈ ${est} m</b> (离线估算)<br><span style="color:#aeaeb2">${c.lat.toFixed(4)}, ${c.lng.toFixed(4)}</span>`;
  };
}

/* 高程查询（从菜单入口）：弹窗显示当前地图中心点的高程 */
async function queryElevationAtCenter(){
  const c = map.getCenter();
  const est = elevationEstimate(c.lat, c.lng);
  let onlineInfo = '';
  if (elevationOnline) {
    onlineInfo = '<div id="qel-online" style="color:#8a96a3;font-size:12px;margin-top:4px">正在查询在线高程数据...</div>';
  }
  openModal('高程查询', `
    <div style="font-size:13px;line-height:1.8">
      <div style="color:#8a96a3;font-size:12px">查询位置（地图中心）</div>
      <div style="font-weight:600;margin:4px 0">${c.lat.toFixed(6)}, ${c.lng.toFixed(6)}</div>
      <div style="background:rgba(10,89,247,.05);padding:12px;border-radius:12px;margin-top:8px">
        <div style="color:#8a96a3;font-size:11px">海拔高程</div>
        <div id="qel-result" style="font-size:22px;font-weight:700;color:#0A59F7;margin-top:4px">≈ ${est} m <span style="font-size:12px;color:#aeaeb2;font-weight:400">(离线估算)</span></div>
        ${onlineInfo}
      </div>
      <div style="color:#8a96a3;font-size:11px;margin-top:10px;line-height:1.6">
        提示：联网时可获取精确高程数据（open-elevation API）；离线时使用地形模型估算，<br>
        青藏高原区域已优化估算基准。在3D模式下可实时查看地形起伏。
      </div>
    </div>
  `, [{text:'关闭', onclick:closeModal, primary:true}]);
  if (elevationOnline) {
    const h = await queryElevationOnline(c.lat, c.lng);
    const el = document.getElementById('qel-online');
    const res = document.getElementById('qel-result');
    if (el) {
      if (h !== null) {
        el.innerHTML = '<span style="color:#34c759">✓ 在线数据已获取</span>';
        if (res) res.innerHTML = `${h} m <span style="font-size:12px;color:#aeaeb2;font-weight:400">(在线数据)</span>`;
      } else {
        el.innerHTML = '<span style="color:#ff9500">在线查询失败，使用离线估算</span>';
      }
    }
  }
}

/* 键盘快捷键 */
document.addEventListener('keydown', e=>{
  if (e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA') return;
  if (e.key==='Escape') { if (tileDlMode) { setTileDlMode(false); return; } cancelDraw(); }
  if (e.key==='Enter' && drawMode==='label') openLabelDialog(map.getCenter());
  if (e.key==='+') map.zoomIn();
  if (e.key==='-') map.zoomOut();
  if (e.ctrlKey && e.key.toLowerCase()==='l'){ e.preventDefault(); setTool('measure-len'); }
  if (e.ctrlKey && e.key.toLowerCase()==='a'){ e.preventDefault(); setTool('measure-area'); }
  if (e.key.toLowerCase()==='l'){ /* 定位中心点 */ map.setView(map.getCenter(), Math.max(map.getZoom(),10)); }
});

/* ============================================================
 * 数据导入 / 导出（纯离线，支持 KML/KMZ/OVObj/经纬度文本）
 * ============================================================ */
function openImportDialog() {
  if (window.electronAPI && window.electronAPI.openFile) {
    window.electronAPI.openFile({
      title:'导入奥维数据',
      filters:[{name:'奥维/谷歌/CAD数据',extensions:['kml','kmz','ovobj','dxf','txt','csv']},{name:'全部',extensions:['*']}]
    }).then(r => { if (r) importFromText(r.content, r.fileName); });
  } else {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.kml,.kmz,.ovobj,.dxf,.txt,.csv';
    input.onchange = e => {
      const f = e.target.files[0]; if (!f) return;
      if (/\.kmz$/i.test(f.name) && typeof JSZip !== 'undefined') {
        // 网页版也支持 KMZ：前端解压取 KML
        const rd = new FileReader();
        rd.onload = async () => {
          try {
            const zip = await JSZip.loadAsync(rd.result);
            let kmlName = Object.keys(zip.files).find(k => /\.kml$/i.test(k)) || Object.keys(zip.files)[0];
            const kml = await zip.files[kmlName].async('string');
            importFromText(kml, f.name.replace(/\.kmz$/i, '.kml'));
          } catch (err) { alert('KMZ 解压失败：' + err.message); }
        };
        rd.readAsArrayBuffer(f);
      } else {
        const rd = new FileReader();
        rd.onload = () => importFromText(rd.result, f.name);
        rd.readAsText(f);
      }
    };
    input.click();
  }
}

function importFromText(text, fileName) {
  if (!text) { alert('文件读取失败或为空。'); return; }
  pendingImport = { points: [], lines: [], polys: [] }; // 重置批次
  const lower = (fileName || '').toLowerCase();
  try {
    let parseCount = 0;
    if (lower.endsWith('.kml') || /<kml|<Placemark/i.test(text)) {
      parseCount = parseKML(text);
    } else if (lower.endsWith('.dxf') || /SECTION\s+2\s+ENTITIES/i.test(text)) {
      parseCount = parseDXF(text);
    } else if (lower.endsWith('.ovobj') || /<omap|<object/i.test(text)) {
      parseCount = parseOVObj(text);
    } else {
      parseCount = parseCoordText(text);
    }
    if (parseCount === 0) { alert('未能从文件中解析出可识别的对象。请确认文件格式（KML/KMZ/OVObj/DXF/经纬度文本）。'); return; }
    const r = flushImport({ name: (fileName || '导入数据').replace(/\.[^.]+$/, '') });
    // flushImport 内部对海量点已弹窗，少量点补提示
    if (!r.bigCreated) alert(`成功导入 ${r.added} 个对象到收藏夹。`);
  } catch (err) {
    alert('解析失败：' + err.message);
  }
}

/* KML 解析 */
function parseKML(text) {
  const xml = new DOMParser().parseFromString(text, 'text/xml');
  if (xml.querySelector('parsererror')) throw new Error('XML 解析错误');
  let n = 0;
  xml.querySelectorAll('Placemark').forEach(pm => {
    const name = (pm.querySelector('name')?.textContent || ('对象'+(++n))).trim();
    const fillEl = pm.querySelector('Style *[fill]');
    const color = (fillEl && fillEl.getAttribute('fill')) || pickColor();
    const pt = pm.querySelector('Point coordinates');
    if (pt) { const [lng,lat] = parseCoords(pt.textContent)[0]; addParsed({type:'label',name,lng,lat,color}); n++; return; }
    const ls = pm.querySelector('LineString coordinates');
    if (ls) { const latlngs = parseCoords(ls.textContent).map(c=>L.latLng(c[1],c[0])); addParsed({type:'track',name,latlngs,color}); n++; return; }
    const pg = pm.querySelector('Polygon') ;
    if (pg) {
      const outer = pg.querySelector('outerBoundaryIs LinearRing coordinates') || pg.querySelector('outerBoundaryIs coordinates');
      if (outer) { const latlngs = parseCoords(outer.textContent).map(c=>L.latLng(c[1],c[0])); addParsed({type:'polygon',name,latlngs,color}); n++; return; }
    }
  });
  return n;
}
function parseCoords(str) {
  return (str||'').trim().split(/\s+/).map(s=>s.split(',')).map(a=>[parseFloat(a[0]),parseFloat(a[1])]).filter(a=>!isNaN(a[0])&&!isNaN(a[1]));
}

/* OVObj 解析（奥维原生 XML，宽松匹配） */
function parseOVObj(text) {
  const xml = new DOMParser().parseFromString(text, 'text/xml');
  if (xml.querySelector('parsererror')) throw new Error('XML 解析错误');
  let n = 0;
  const objs = xml.querySelectorAll('object');
  if (objs.length === 0) {
    // 也可能是直接坐标列表（txt-like 已走文本分支）
    return parseCoordText(text);
  }
  objs.forEach(o => {
    const name = (o.querySelector('name')?.textContent || ('对象'+(++n))).trim();
    const color = o.querySelector('color')?.textContent || pickColor();
    const lon = parseFloat(o.querySelector('lon')?.textContent || o.querySelector('lng')?.textContent || '');
    const lat = parseFloat(o.querySelector('lat')?.textContent || '');
    if (!isNaN(lon) && !isNaN(lat)) { addParsed({type:'label',name,lng:lon,lat,color}); n++; return; }
    const lls = o.querySelector('linestring')?.textContent || o.querySelector('LineString')?.textContent || o.querySelector('polyline')?.textContent;
    if (lls) {
      const pts = parseCoords(lls).map(c=>L.latLng(c[1],c[0]));
      if (pts.length > 2) { addParsed({type:'polygon',name,latlngs:pts,color}); n++; }
      else if (pts.length > 1) { addParsed({type:'track',name,latlngs:pts,color}); n++; }
    }
  });
  return n;
}

/* 经纬度文本：每行 名称,经度,纬度 */
function parseCoordText(text) {
  let n = 0;
  text.split(/\r?\n/).forEach(line => {
    const t = line.trim(); if (!t || t.startsWith('#')) return;
    const parts = t.split(/[,，\t]/).map(s=>s.trim());
    if (parts.length < 3) return;
    const name = parts[0];
    const lng = parseFloat(parts[1]), lat = parseFloat(parts[2]);
    if (isNaN(lng) || isNaN(lat)) return;
    addParsed({type:'label',name,lng,lat,color:pickColor()}); n++;
  });
  return n;
}

/* 导入分流：解析产出的点先攒进 pendingImport，结束后按数量自动路由
 * ——少量走可编辑 marker，海量点（≥BIG_THRESHOLD）走高性能 Canvas 图层 */
let pendingImport = { points: [], lines: [], polys: [] };
function addParsed(obj) {
  if (obj.type === 'label') {
    pendingImport.points.push({ name: obj.name, lng: obj.lng, lat: obj.lat, color: obj.color, extra: obj.note||'' });
  } else if (obj.type === 'track') {
    pendingImport.lines.push({ name: obj.name, latlngs: obj.latlngs, color: obj.color });
  } else if (obj.type === 'polygon') {
    pendingImport.polys.push({ name: obj.name, latlngs: obj.latlngs, color: obj.color });
  }
}
function flushImport(opts) {
  opts = opts || {};
  let added = 0, bigCreated = 0;
  // 线/面：始终走可编辑图层（数量一般不大）
  pendingImport.lines.forEach(l => { addToFav({ id: favId++, name: l.name, type: 'track', latlngs: l.latlngs, color: l.color }); added++; });
  pendingImport.polys.forEach(p => { addToFav({ id: favId++, name: p.name, type: 'polygon', latlngs: p.latlngs, color: p.color }); added++; });
  // 点：分批路由
  const pts = pendingImport.points;
  if (pts.length === 0) { pendingImport = { points: [], lines: [], polys: [] }; renderFav(); return { added, bigCreated }; }
  if (pts.length >= BIG_THRESHOLD) {
    // 创建海量点图层
    const layerName = opts.name || ('点图层 ' + (bigLayers.length + 1) + '（' + pts.length.toLocaleString() + '点）');
    const layer = L.largePointLayer(pts, { name: layerName, color: opts.color || '#e63946', radius: opts.radius || 2.2 });
    layer.addTo(map);
    const folder = { id: favId++, name: layerName, type: 'biglayer', open: false, layer, count: pts.length };
    favStore.push(folder);
    bigLayers.push({ name: layerName, layer, folderNode: folder });
    bigCreated = 1;
    added += pts.length;
    setTimeout(() => alert(`已导入 ${pts.length.toLocaleString()} 个点。\n点数超过 ${BIG_THRESHOLD}，已用「高性能海量点图层」渲染（可流畅浏览 200 万+ 点）。\n点击地图上任意点可查询最近的导入点信息。`), 50);
  } else {
    pts.forEach(p => { addToFav({ id: favId++, name: p.name, type: 'label', lat: p.lat, lng: p.lng, color: p.color, note: p.extra }); added++; });
  }
  pendingImport = { points: [], lines: [], polys: [] };
  renderFav();
  return { added, bigCreated };
}
function clearAllBig(){
  bigLayers.slice().forEach(b=>{ if(map.hasLayer(b.layer)) map.removeLayer(b.layer);
    const i=bigLayers.indexOf(b); if(i>=0) bigLayers.splice(i,1);
    const fi=favStore.indexOf(b.folderNode); if(fi>=0) favStore.splice(fi,1);
  });
}
function deleteBigLayer(node){
  if(node.layer.isOnMap()) node.layer.remove();
  const bi=bigLayers.findIndex(b=>b.folderNode===node); if(bi>=0) bigLayers.splice(bi,1);
  const fi=favStore.indexOf(node); if(fi>=0) favStore.splice(fi,1);
  renderFav();
}

/* DXF 解析（奥维支持导入 CAD 图纸：LINE / LWPOLYLINE / POINT / CIRCLE / ARC / TEXT） */
function parseDXF(text) {
  const lines = text.split(/\r?\n/).map(s=>s.trim());
  // 组码->值 配对
  const pairs = [];
  for (let i=0;i<lines.length-1;i+=2){ pairs.push([lines[i], lines[i+1]]); }
  let n=0, inEntities=false, cur=null, curType=null, pts=[];
  let circleData = null; // {center:[x,y], radius:r}
  let arcData = null;    // {center:[x,y], radius:r, startAngle, endAngle}
  let textData = null;   // {pos:[x,y], text:''}
  const flush=()=>{
    if(!curType) return;
    if(curType==='POINT' && pts.length){ const p=pts[0]; addParsed({type:'label',name:'DXF点'+(++n),lat:p[1],lng:p[0],color:pickColor()}); }
    else if(curType==='LINE' && pts.length>1){ addParsed({type:'track',name:'DXF线'+(++n),latlngs:pts.map(c=>L.latLng(c[1],c[0])),color:pickColor()}); }
    else if(curType==='LWPOLYLINE'){ if(pts.length>2) addParsed({type:'polygon',name:'DXF面'+(++n),latlngs:pts.map(c=>L.latLng(c[1],c[0])),color:pickColor()});
      else if(pts.length>1) addParsed({type:'track',name:'DXF线'+(++n),latlngs:pts.map(c=>L.latLng(c[1],c[0])),color:pickColor()}); }
    else if(curType==='CIRCLE' && circleData){
      // 将圆近似为32边形
      const segs=32, pts2=[]; const [cx,cy]=circleData.center, r=circleData.radius;
      for(let i=0;i<=segs;i++){ const a=2*Math.PI*i/segs; pts2.push(L.latLng(cy+r*Math.sin(a), cx+r*Math.cos(a))); }
      addParsed({type:'polygon',name:'DXF圆'+(++n),latlngs:pts2,color:pickColor()});
    }
    else if(curType==='ARC' && arcData){
      // 将弧近似为16段
      const segs=16, pts2=[]; const [cx,cy]=arcData.center, r=arcData.radius;
      const sa=arcData.startAngle*Math.PI/180, ea=arcData.endAngle*Math.PI/180;
      for(let i=0;i<=segs;i++){ const a=sa+(ea-sa)*i/segs; pts2.push(L.latLng(cy+r*Math.sin(a), cx+r*Math.cos(a))); }
      addParsed({type:'track',name:'DXF弧'+(++n),latlngs:pts2,color:pickColor()});
    }
    else if(curType==='TEXT' && textData){
      addParsed({type:'label',name:textData.text||('DXF文本'+(++n)),lat:textData.pos[1],lng:textData.pos[0],color:pickColor()});
    }
    curType=null; pts=[]; cur=null; circleData=null; arcData=null; textData=null;
  };
  for (let i=0;i<pairs.length;i++){
    const [code, val] = pairs[i];
    if (code==='2' && val.toUpperCase()==='ENTITIES'){ inEntities=true; continue; }
    if (code==='2' && val.toUpperCase()==='OBJECTS'){ inEntities=false; continue; }
    if (!inEntities) continue;
    if (code==='0'){
      flush();
      const t=val.toUpperCase();
      if (t==='LINE'||t==='LWPOLYLINE'||t==='POINT'||t==='CIRCLE'||t==='ARC'||t==='TEXT'){ curType=t; pts=[]; circleData=null; arcData=null; textData=null; }
      else curType=null;
    } else if ((code==='10'||code==='11') && curType==='LINE'){
      const x=parseFloat(val), y=parseFloat(pairs[i+1]?.[1]||'NaN');
      if(!isNaN(x)&&!isNaN(y)) pts.push([x,y]);
    } else if (code==='10' && (curType==='LWPOLYLINE'||curType==='POINT')){
      const x=parseFloat(val), y=parseFloat(pairs[i+1]?.[1]||'NaN');
      if(!isNaN(x)&&!isNaN(y)) pts.push([x,y]);
    } else if (code==='10' && (curType==='CIRCLE'||curType==='ARC')){
      // 圆/弧圆心 X
      const x=parseFloat(val), y=parseFloat(pairs[i+1]?.[1]||'NaN');
      if(!isNaN(x)&&!isNaN(y)){
        if(curType==='CIRCLE') circleData={center:[x,y],radius:0};
        else arcData={center:[x,y],radius:0,startAngle:0,endAngle:0};
      }
    } else if (code==='40' && curType==='CIRCLE' && circleData){
      circleData.radius=parseFloat(val);
    } else if (code==='40' && curType==='ARC' && arcData){
      arcData.radius=parseFloat(val);
    } else if (code==='50' && curType==='ARC' && arcData){
      arcData.startAngle=parseFloat(val);
    } else if (code==='51' && curType==='ARC' && arcData){
      arcData.endAngle=parseFloat(val);
    } else if (code==='10' && curType==='TEXT'){
      const x=parseFloat(val), y=parseFloat(pairs[i+1]?.[1]||'NaN');
      if(!isNaN(x)&&!isNaN(y)) textData={pos:[x,y],text:''};
    } else if (code==='1' && curType==='TEXT' && textData){
      textData.text=val;
    }
  }
  flush();
  return n;
}

/* 导出 KML（纯离线，本地保存） */
function buildKML() {
  const esc = s => (s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  let kml = '<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2">\n<Document>\n';
  function walk(n){
    if (n.type === 'label') {
      kml += `  <Placemark><name>${esc(n.name)}</name><Point><coordinates>${n.lng},${n.lat},0</coordinates></Point></Placemark>\n`;
    } else if (n.type === 'track' || n.type === 'polygon') {
      const tag = n.type === 'track' ? 'LineString' : 'Polygon';
      const coords = (n.latlngs||[]).map(p=>`${p.lng},${p.lat},0`).join(' ');
      kml += `  <Placemark><name>${esc(n.name)}</name>`;
      if (n.type === 'track') kml += `<${tag}><coordinates>${coords}</coordinates></${tag}>`;
      else kml += `<${tag}><outerBoundaryIs><LinearRing><coordinates>${coords}</coordinates></LinearRing></outerBoundaryIs></${tag}>`;
      kml += `</Placemark>\n`;
    }
    if (n.children) n.children.forEach(walk);
  }
  favStore.forEach(walk);
  kml += '</Document>\n</kml>';
  return kml;
}
function exportKML() {
  const kml = buildKML();
  if (window.electronAPI && window.electronAPI.saveFile) {
    window.electronAPI.saveFile('ovital-export.kml', kml);
  } else {
    const a = document.createElement('a');
    a.href = 'data:text/plain;charset=utf-8,' + encodeURIComponent(kml);
    a.download = 'ovital-export.kml'; a.click();
  }
}

/* 工程文件保存/打开（收藏夹 JSON） */
function collectProject() {
  const data = { version:1, savedAt:new Date().toISOString(), fav:favStore };
  return JSON.stringify(data, null, 2);
}
function applyProject(json) {
  try {
    const d = JSON.parse(json);
    if (!d.fav) throw new Error('格式不正确');
    // 清理旧对象图层
    Object.values(favObjs).forEach(o => { if (o && map.hasLayer(o)) map.removeLayer(o); });
    favStore.length = 0;
    d.fav.forEach(n => favStore.push(n));
    // 重新注册
    favStore.forEach(n => { if (n.children) n.children.forEach(registerFavObj); });
    renderFav();
    alert('工程已打开。');
  } catch (e) { alert('打开失败：' + e.message); }
}
function saveProject() {
  const json = collectProject();
  if (window.electronAPI && window.electronAPI.saveFile) window.electronAPI.saveFile('ovital-project.json', json);
  else { const a=document.createElement('a'); a.href='data:text/plain;charset=utf-8,'+encodeURIComponent(json); a.download='ovital-project.json'; a.click(); }
}
function openProject() {
  if (window.electronAPI && window.electronAPI.openFile) {
    window.electronAPI.openFile({title:'打开工程',filters:[{name:'工程',extensions:['json']}]}).then(r=>{ if(r) applyProject(r.content); });
  } else {
    const input=document.createElement('input'); input.type='file'; input.accept='.json';
    input.onchange=e=>{const f=e.target.files[0]; if(!f)return; const rd=new FileReader(); rd.onload=()=>applyProject(rd.result); rd.readAsText(f);};
    input.click();
  }
}


/* ============================================================
 * 自定义地图（奥维共享二维码 / 链接 / XYZ / WMTS / TMS）
 * ============================================================ */
// 注：customMaps / customLayer 已在文件顶部用 var 声明，避免菜单构建时 TDZ

function customMapMenuItems() {
  if (!customMaps.length) return [{ label:'(暂无，请先添加共享地图)' }];
  return customMaps.map(m => ({ label: m.name, act: () => switchCustomMap(m.id) }));
}
// 解析奥维共享/通用瓦片链接，返回 leaflet 图层
function parseTileUrl(url) {
  const u = url.trim();
  if (!u) throw new Error('链接为空');
  // 识别变量
  const hasZ = /\{z\}/i.test(u), hasX = /\{x\}/i.test(u), hasY = /\{y\}/i.test(u);
  if (hasZ && hasX && hasY) return { url: u, sub: '1234', tms: false, maxZoom: 19 };
  // 奥维/QuadKey 形式（{q}）
  if (/\{q\}/i.test(u)) {
    // 转成 XYZ：leaflet 不支持 {q}，需自定义函数
    return { url: u, quad: true, maxZoom: 19 };
  }
  // 天地图 WMTS（含 {TileMatrix}/{TileRow}/{TileCol}）
  if (/wmts|TileMatrix/i.test(u)) {
    const fixed = u.replace(/\{TileMatrix\}/g,'{z}').replace(/\{TileRow\}/g,'{y}').replace(/\{TileCol\}/g,'{x}');
    if (/\{z\}/.test(fixed) && /\{x\}/.test(fixed) && /\{y\}/.test(fixed)) return { url: fixed, sub:'1234', tms:false, maxZoom:18 };
  }
  // 兜底：当作 XYZ（多数服务兼容）
  return { url: u, sub: '1234', tms: false, maxZoom: 18 };
}
function buildCustomLayer(cfg) {
  if (cfg.quad) {
    // QuadKey：用正确的 tileXYToQuadKey 算法生成 URL
    return L.tileLayer(cfg.url, {
      maxZoom: cfg.maxZoom,
      tms: false,
      getTileUrl: (coords) => {
        const qk = tileXYToQuadKey(coords.x, coords.y, coords.z);
        return cfg.url.replace(/\{q\}/gi, qk).replace(/\{z\}/gi, coords.z).replace(/\{x\}/gi, coords.x).replace(/\{y\}/gi, coords.y);
      }
    });
  }
  return L.tileLayer(cfg.url, { maxZoom: cfg.maxZoom, subdomains: cfg.sub || '1234', tms: cfg.tms || false });
}
/* Bing/奥维 QuadKey 编码：将 (x, y, z) 按 bit 交错编码为四进制字符串 */
function tileXYToQuadKey(x, y, z) {
  let quadKey = '';
  for (let i = z; i > 0; i--) {
    let digit = 0;
    const mask = 1 << (i - 1);
    if ((x & mask) !== 0) digit += 1;
    if ((y & mask) !== 0) digit += 2;
    quadKey += digit;
  }
  return quadKey;
}
function switchCustomMap(id) {
  const m = customMaps.find(x => x.id === id); if (!m) return;
  if (customLayer && map.hasLayer(customLayer)) map.removeLayer(customLayer);
  if (map.hasLayer(offlineLandMain)) map.removeLayer(offlineLandMain);
  if (map.hasLayer(offlineGridMain)) map.removeLayer(offlineGridMain);
  const cfg = parseTileUrl(m.url);
  m._cfg = cfg;
  customLayer = buildCustomLayer(cfg).addTo(map);
  currentSourceKey = '__custom__';
  $('tb-mapname').textContent = m.name + ' (需联网)';
  closeAllMenus();
}
function openCustomMapDialog() {
  openModal('添加共享地图', `
    <p style="color:var(--hw-sub);font-size:12px;line-height:1.6">
      支持奥维「HTTP 模型共享 / 自定义地图」二维码内容、XYZ、WMTS、TMS、QuadKey 链接。<br>
      在<b>有网环境</b>粘贴可加载历史影像；在<b>离线电脑</b>请将同区域瓦片按
      <code>tiles/{z}/{x}/{y}.png</code> 放入软件目录后改用「地图切换 → 本地瓦片目录」。
    </p>
    <label>名称</label>
    <input id="cmName" placeholder="例如：朝阳区历史影像" />
    <label>链接 / 二维码内容</label>
    <textarea id="cmUrl" rows="3" placeholder="https://.../{z}/{x}/{y}.png 或 ovital 共享地址"></textarea>
    <div class="cmap-tip">
      常见格式：<br>
      • XYZ：<code>https://域名/{z}/{x}/{y}.png</code><br>
      • 奥维四叉树：<code>https://域名/{q}</code><br>
      • 天地图：<code>...wmts?...&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}...&tk=密钥</code>
    </div>
    <div class="cmap-preset">
      <div class="p" onclick="document.getElementById('cmUrl').value='https://t0.tianditu.gov.cn/img_w/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=img&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk=';document.getElementById('cmName').value='天地图卫星(需key)';">天地图</div>
      <div class="p" onclick="document.getElementById('cmUrl').value='https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';document.getElementById('cmName').value='Esri 卫星';">Esri 卫星</div>
    </div>
  `, [
    { text:'取消', onclick: closeModal },
    { text:'添加并加载', primary: true, onclick: () => {
      const name = $('cmName').value || ('自定义地图' + (customMaps.length+1));
      const url = $('cmUrl').value.trim();
      if (!url) { alert('请输入链接'); return; }
      let cfg; try { cfg = parseTileUrl(url); } catch(e){ alert('解析失败：'+e.message); return; }
      const id = 'cm' + Date.now();
      customMaps.push({ id, name, url });
      const m = customMaps[customMaps.length-1];
      closeModal();
      switchCustomMap(id);
    }}
  ]);
}

/* ============================================================
 * 瓦片批量下载器（框选区域 → 下载 XYZ/TMS 瓦片 → JSZip 打包）
 * ============================================================ */
let tileDlMode = false;
let tileDlStart = null;
let tileDlRect = null;

function setTileDlMode(on) {
  tileDlMode = on;
  document.querySelectorAll('.tbtn').forEach(b => b.classList.remove('active'));
  if (on) {
    document.querySelector('.tbtn[data-tool="tile-dl"]')?.classList.add('active');
    map.dragging.disable();
    document.getElementById('map').style.cursor = 'crosshair';
    showHint('tile-dl');
  } else {
    map.dragging.enable();
    document.getElementById('map').style.cursor = '';
    hideHint();
    if (tileDlRect) { map.removeLayer(tileDlRect); tileDlRect = null; }
  }
}
// hintText 增加 tile-dl
const _origHint = hintText; // 保留原对象引用
hintText['tile-dl'] = '在地图上<b>按住拖拽</b>框选要下载的区域，松开后设置参数 · <b>Esc</b>取消';

function onTileDlMouseDown(e) {
  if (!tileDlMode) return;
  tileDlStart = e.latlng;
  tileDlRect = L.rectangle([e.latlng, e.latlng], { color: '#0A59F7', weight: 2, dashArray: '5,4', fillOpacity: 0.1 }).addTo(map);
  map.on('mousemove', onTileDlMouseMove);
  map.on('mouseup', onTileDlMouseUp);
}
function onTileDlMouseMove(e) {
  if (!tileDlRect || !tileDlStart) return;
  tileDlRect.setBounds(L.latLngBounds(tileDlStart, e.latlng));
}
function onTileDlMouseUp(e) {
  map.off('mousemove', onTileDlMouseMove);
  map.off('mouseup', onTileDlMouseUp);
  if (!tileDlRect) return;
  const b = tileDlRect.getBounds();
  if (b.getWest() === b.getEast() || b.getSouth() === b.getNorth()) { setTileDlMode(false); return; }
  openTileDlDialog(b);
}
map.on('mousedown', onTileDlMouseDown);

function openTileDlDialog(bounds) {
  // 预估瓦片数
  function lon2tile(lon, z) { return Math.floor((lon + 180) / 360 * Math.pow(2, z)); }
  function lat2tile(lat, z) { const r = lat * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * Math.pow(2, z)); }
  function estimate(zmin, zmax){
    let total=0;
    for(let z=zmin;z<=zmax;z++){
      const xs=[lon2tile(bounds.getWest(),z),lon2tile(bounds.getEast(),z)].sort((a,b)=>a-b);
      const ys=[lat2tile(bounds.getNorth(),z),lat2tile(bounds.getSouth(),z)].sort((a,b)=>a-b);
      total += (xs[1]-xs[0]+1)*(ys[1]-ys[0]+1);
    }
    return total;
  }
  openModal('下载区域瓦片', `
    <p style="color:var(--hw-sub);font-size:12px;line-height:1.6">
      已框选区域：${bounds.getSouth().toFixed(3)}~${bounds.getNorth().toFixed(3)} (纬度)，
      ${bounds.getWest().toFixed(3)}~${bounds.getEast().toFixed(3)} (经度)。
    </p>
    <label>预设区域（自动调整框选范围）</label>
    <div class="cmap-preset">
      <div class="p" onclick="dlPreset('qinghai')">青海省</div>
      <div class="p" onclick="dlPreset('xining')">西宁市区</div>
      <div class="p" onclick="dlPreset('haixi')">海西州</div>
      <div class="p" onclick="dlPreset('yushu')">玉树州</div>
    </div>
    <label>瓦片类型 / URL 模板</label>
    <input id="tdUrl" placeholder="https://域名/{z}/{x}/{y}.png" />
    <div class="cmap-preset">
      <div class="p" onclick="dlSetUrl('sat')">卫星(Esri 19级)</div>
      <div class="p" onclick="dlSetUrl('gaode')">路网(高德 19级)</div>
      <div class="p" onclick="dlSetUrl('tianditu')">卫星(天地图)</div>
      <div class="p" onclick="dlSetUrl('osm')">路网(OSM)</div>
    </div>
    <div class="row">
      <div><label>最小级别</label><input id="tdZmin" type="number" value="5" min="1" max="22" /></div>
      <div><label>最大级别</label><input id="tdZmax" type="number" value="19" min="1" max="22" /></div>
    </div>
    <label>下载到目录名（zip 内文件夹，如 tiles_sat / tiles_road）</label>
    <input id="tdDir" value="tiles_sat" placeholder="tiles_sat" />
    <label>并发数（越大越快，过大会被封）</label>
    <input id="tdConc" type="number" value="8" min="1" max="32" />
    <div id="tdEst" class="cmap-tip">点「预估」计算瓦片数量与占用空间。</div>
  `, [
    { text:'预估', onclick:()=>{
      const zmin=Math.max(1,parseInt($('tdZmin').value)||5), zmax=Math.min(22,parseInt($('tdZmax').value)||19);
      const n=estimate(zmin,zmax);
      const mb=(n*20/1024).toFixed(1);
      $('tdEst').innerHTML = `级别 ${zmin}~${zmax}：共 <b style="color:${n>50000?'#c0392b':'#0A59F7'}">${n.toLocaleString()}</b> 张瓦片，估算 <b>~${mb} MB</b>${n>50000?'<br><span style="color:#c0392b">⚠ 数量过大，建议缩小范围或降低级别！</span>':''}`;
    }},
    { text:'取消', onclick: () => { closeModal(); setTileDlMode(false); } },
    { text:'开始下载', primary: true, onclick: () => {
      const url = $('tdUrl').value.trim();
      const zmin = Math.max(1, parseInt($('tdZmin').value) || 5);
      const zmax = Math.min(22, parseInt($('tdZmax').value) || 19);
      const conc = Math.max(1, Math.min(32, parseInt($('tdConc').value) || 8));
      const dir  = $('tdDir').value.trim() || 'tiles';
      if (!url) { alert('请输入瓦片 URL 模板'); return; }
      const n = estimate(zmin, zmax);
      if (n > 100000 && !confirm(`即将下载 ${n.toLocaleString()} 张瓦片（约 ${(n*20/1024).toFixed(0)} MB），可能耗时很长且占用大量空间。\n\n确认继续？`)) return;
      closeModal();
      runTileDownload(bounds, url, zmin, zmax, conc, dir);
    }}
  ]);
  window.dlSetUrl=type=>{
    const urls={
      sat:'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      gaode:'https://webrd0{sub}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}',
      tianditu:'https://t0.tianditu.gov.cn/img_w/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=img&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk=',
      osm:'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
    };
    $('tdUrl').value = urls[type]||'';
    $('tdDir').value = (type==='sat'||type==='tianditu')?'tiles_sat':(type==='gaode'||type==='osm')?'tiles_road':'tiles';
  };
  window.dlPreset=key=>{
    const r=PRESET_REGIONS[key]; if(!r) return;
    bounds = L.latLngBounds(r.bounds[0], r.bounds[1]);
    if(tileDlRect){ map.removeLayer(tileDlRect); }
    tileDlRect = L.rectangle(bounds, { color:'#0A59F7', weight:2, dashArray:'5,4', fillOpacity:0.1 }).addTo(map);
    closeModal(); openTileDlDialog(bounds);
  };
}

async function runTileDownload(bounds, urlTpl, zmin, zmax, conc, dir) {
  if (typeof JSZip === 'undefined') { alert('JSZip 未加载，无法打包。请使用单文件版或联网加载 JSZip。'); setTileDlMode(false); return; }
  setTileDlMode(false);
  dir = dir || 'tiles';
  // 进度弹窗
  openModal('正在下载瓦片', `
    <div style="font-size:13px;color:var(--hw-sub)">准备中…</div>
    <div style="height:10px;background:rgba(0,0,0,.06);border-radius:6px;margin-top:10px;overflow:hidden">
      <div id="tdBar" style="height:100%;width:0;background:var(--hw-blue);transition:width .2s"></div>
    </div>
    <div id="tdStat" style="margin-top:8px;font-size:12px;font-family:monospace">0 / 0</div>
  `, [
    { text:'关闭', onclick: () => { /* 允许后台继续 */ } }
  ]);

  const zip = new JSZip();
  const root = zip.folder(dir);
  const quad = /\{q\}/i.test(urlTpl);
  let done = 0, fail = 0, total = 0;

  // 预计算瓦片坐标
  const tasks = [];
  const n = Math.pow(2, 1); // placeholder
  function lon2tile(lon, z) { return Math.floor((lon + 180) / 360 * Math.pow(2, z)); }
  function lat2tile(lat, z) {
    const r = lat * Math.PI / 180;
    return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * Math.pow(2, z));
  }
  for (let z = zmin; z <= zmax; z++) {
    const xMin = lon2tile(bounds.getWest(), z);
    const xMax = lon2tile(bounds.getEast(), z);
    const yMin = lat2tile(bounds.getNorth(), z);
    const yMax = lat2tile(bounds.getSouth(), z);
    for (let x = Math.min(xMin,xMax); x <= Math.max(xMin,xMax); x++) {
      for (let y = Math.min(yMin,yMax); y <= Math.max(yMin,yMax); y++) {
        tasks.push({ z, x, y });
      }
    }
  }
  total = tasks.length;
  $('tdStat').textContent = `0 / ${total}`;

  const bar = $('tdBar');
  let idx = 0;
  async function worker() {
    while (idx < tasks.length) {
      const t = tasks[idx++];
      let u;
      if (quad) {
        const s = t.z + '' + t.x + '' + t.y;
        u = urlTpl.replace(/\{q\}/gi, s).replace(/\{z\}/gi, t.z).replace(/\{x\}/gi, t.x).replace(/\{y\}/gi, t.y);
      } else {
        u = urlTpl.replace(/\{z\}/gi, t.z).replace(/\{x\}/gi, t.x).replace(/\{y\}/gi, t.y);
        if (/{s}/i.test(u)) u = u.replace(/\{s\}/gi, ['a','b','c','d'][(t.x+t.y)%4]);
      }
      try {
        const resp = await fetch(u, { mode: 'cors' });
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        const buf = await resp.arrayBuffer();
        root.file(`${t.z}/${t.x}/${t.y}.png`, buf);
        done++;
      } catch (e) { fail++; }
      const prog = done + fail;
      if (bar) bar.style.width = (prog / total * 100) + '%';
      if ($('tdStat')) $('tdStat').textContent = `已下载 ${done} / ${total}　失败 ${fail}`;
    }
  }
  const workers = [];
  for (let i = 0; i < conc; i++) workers.push(worker());
  await Promise.all(workers);

  if (done === 0) {
    alert('未能下载任何瓦片。请检查：\n1) URL 模板是否正确\n2) 该瓦片服务是否允许跨域(CORS)访问\n3) 当前是否有网络连接');
    closeModal();
    return;
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${dir}-z${zmin}-${zmax}.zip`;
  a.click();
  setTimeout(() => {
    alert(`下载完成：成功 ${done} 张，失败 ${fail} 张。\n\n已生成 ${dir}-z${zmin}-${zmax}.zip。\n解压后把里面的 ${dir}/ 目录放到软件旁边。\n- 卫星瓦片放 tiles_sat/，路网瓦片放 tiles_road/\n- 在「地图切换」选择对应本地瓦片层即可离线查看\n- 菜单「系统→叠加路网」可在卫星图上叠加路网`);
    closeModal();
  }, 500);
}

// Esc 取消下载模式
const _origKeyHandler = null;

renderFav();

// 首次启动引导（仅提示一次，不写入任何示例数据）
if (!localStorage.getItem('ov_visited')) {
  setTimeout(()=>showTip('欢迎使用奥维离线地图。点击左下「⇩导入」载入你导出的 KML/KMZ/OVObj 数据；菜单「自定义地图」可在有网时加载历史影像链接。'), 900);
  setTimeout(hideTip, 7000);
  try { localStorage.setItem('ov_visited','1'); } catch(_){}
}

eagleMap.setView(map.getCenter(), 1);
updateAltitude(39.9087, 116.3975);
const initZoom = map.getZoom();
$('st-zoom').textContent = initZoom;
$('tb-zoom').textContent = initZoom;
$('zLvl').textContent = initZoom;
$('tb-mapname').textContent = MAP_SOURCES[currentSourceKey].name;
