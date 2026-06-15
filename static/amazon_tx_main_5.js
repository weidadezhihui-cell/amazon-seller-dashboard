// ── GEOGRAPHY (Leaflet Choropleth) ───────────────────────────────────────────

// Full state-name → 2-letter abbreviation lookup (matches PublicaMundi GeoJSON names)
const STATE_NAME_TO_ABBR={
  'Alabama':'AL','Alaska':'AK','Arizona':'AZ','Arkansas':'AR','California':'CA',
  'Colorado':'CO','Connecticut':'CT','Delaware':'DE','Florida':'FL','Georgia':'GA',
  'Hawaii':'HI','Idaho':'ID','Illinois':'IL','Indiana':'IN','Iowa':'IA',
  'Kansas':'KS','Kentucky':'KY','Louisiana':'LA','Maine':'ME','Maryland':'MD',
  'Massachusetts':'MA','Michigan':'MI','Minnesota':'MN','Mississippi':'MS',
  'Missouri':'MO','Montana':'MT','Nebraska':'NE','Nevada':'NV','New Hampshire':'NH',
  'New Jersey':'NJ','New Mexico':'NM','New York':'NY','North Carolina':'NC',
  'North Dakota':'ND','Ohio':'OH','Oklahoma':'OK','Oregon':'OR','Pennsylvania':'PA',
  'Rhode Island':'RI','South Carolina':'SC','South Dakota':'SD','Tennessee':'TN',
  'Texas':'TX','Utah':'UT','Vermont':'VT','Virginia':'VA','Washington':'WA',
  'West Virginia':'WV','Wisconsin':'WI','Wyoming':'WY','District of Columbia':'DC'
};

let _geoMap=null;  // store active Leaflet instance so we can destroy it on re-render
let _geoLayer=null;
const _geoStateLayers={};
let _geoHighlightedAbbr=null;

// Gross sales color scale: light green (#D9F0EC) → dark green (#0A5C4A)
const GEO_GRADIENT_CSS='linear-gradient(to right,#D9F0EC,#0A5C4A)';

function geoChoroplethColor(sales,maxSales){
  if(sales<=0) return '#dff0ed';
  const t=Math.sqrt(sales/maxSales);
  const r=Math.round(217*(1-t)+10*t);
  const g=Math.round(240*(1-t)+92*t);
  const b=Math.round(236*(1-t)+74*t);
  return `rgb(${r},${g},${b})`;
}

function clearGeoStateHighlight(){
  if(!_geoHighlightedAbbr||!_geoLayer) return;
  const layer=_geoStateLayers[_geoHighlightedAbbr];
  if(layer){
    _geoLayer.resetStyle(layer);
    try{layer.closeTooltip();}catch(e){}
  }
  _geoHighlightedAbbr=null;
}

function highlightGeoState(abbr){
  if(!abbr||!_geoLayer) return;
  if(_geoHighlightedAbbr===abbr) return;
  clearGeoStateHighlight();
  const layer=_geoStateLayers[abbr];
  if(!layer) return;
  _geoHighlightedAbbr=abbr;
  layer.setStyle({weight:3,color:'#0A5C4A',fillOpacity:0.96});
  layer.bringToFront();
  try{layer.openTooltip();}catch(e){}
}

function renderGeo(data){
  const bySt={};
  data.filter(r=>(r.sku||'').trim()&&r.state&&/^[A-Z]{2}$/.test(r.state)).forEach(r=>{
    const st=r.state;
    if(!bySt[st]) bySt[st]={state:st,grossSales:0,refunds:0,net:0,grossUnits:0,refundQty:0};
    bySt[st].net+=Number(r.total)||0;
    if(r.type==='Order'){
      bySt[st].grossSales+=Number(r.productSales)||0;
      bySt[st].grossUnits+=Number(r.qty)||0;
    }
    if(r.type==='Refund'){
      bySt[st].refundQty+=Number(r.qty)||0;
      bySt[st].refunds+=Number(r.productSales)||0;
    }
  });
  const sorted=Object.values(bySt).map(s=>{
    s.unitsReturned=-Math.abs(s.refundQty);
    s.netUnits=s.grossUnits+s.unitsReturned;
    s.netSales=s.grossSales+s.refunds;
    s.sales=s.grossSales;
    return s;
  }).sort((a,b)=>b.grossSales-a.grossSales).slice(0,25);
  const totStates=Object.keys(bySt).length,topSt=sorted[0]||{state:'—',grossSales:0};

  // Color scale shared by map and bar chart
  const salesVals=Object.values(bySt).map(s=>Math.max(0,s.sales));
  const maxSales=Math.max(...salesVals,1);
  const barColors=sorted.map(s=>geoChoroplethColor(Math.max(0,s.sales),maxSales));

  const p=document.getElementById('p3');
  p.innerHTML=`
    <div class="kpi-grid" id="geoKPI"></div>
    <div class="sec">Product sales by state — hover for details</div>
    <div id="usaMap"></div>
    <div class="sec" style="margin-top:18px">Top states by gross sales</div>
    <div class="leg" id="geoLeg"></div>
    <div class="chart-wrap" style="height:${Math.max(560,sorted.length*52+180)}px"><canvas id="geoC"></canvas></div>
    <div class="sec" style="margin-top:14px">State detail</div>
    <div class="tbl-wrap"><table id="geoT"><thead><tr><th>State</th><th>Gross units sold</th><th>Units returned</th><th style="font-weight:600">Net units sold</th><th>Gross sales</th><th>Refunds</th><th style="font-weight:600">Net sales</th><th style="font-weight:600">Net payout</th><th style="font-weight:600">Net margin (%)</th></tr></thead><tbody></tbody></table></div>`;

  document.getElementById('geoKPI').innerHTML=`
    <div class="kpi"><div class="label">States reached</div><div class="value">${totStates}</div></div>
    <div class="kpi"><div class="label">Top state</div><div class="value">${topSt.state}</div><div class="sub">${fmt(topSt.grossSales)} in gross sales</div></div>`;

  // ── Leaflet choropleth ──────────────────────────────────────────────────
  setTimeout(()=>{
    if(typeof L==='undefined'){
      const m=document.getElementById('usaMap');
      if(m) m.innerHTML='<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#888;font-size:13px">Leaflet not loaded</div>';
      return;
    }

    // Destroy any previous map instance (prevents "already initialised" error)
    if(_geoMap){try{_geoMap.remove();}catch(e){} _geoMap=null;}
    _geoLayer=null;
    _geoHighlightedAbbr=null;
    Object.keys(_geoStateLayers).forEach(k=>delete _geoStateLayers[k]);

    const map=L.map('usaMap',{
      zoomControl:true,
      scrollWheelZoom:true,
      attributionControl:true
    }).fitBounds([[24,-125],[50,-66]]);
    _geoMap=map;

    // CartoDB Positron — clean light tile, no visual noise
    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',{
      attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> © <a href="https://carto.com">CARTO</a>',
      subdomains:'abcd',maxZoom:12
    }).addTo(map);

    // Color scale based on gross sales
    function choroplethColor(net){return geoChoroplethColor(net,maxSales);}

    // Fetch US states GeoJSON (PublicaMundi — well-maintained, no auth needed)
    fetch('https://raw.githubusercontent.com/PublicaMundi/MappingAPI/master/data/geojson/us-states.json')
      .then(r=>{if(!r.ok) throw new Error('fetch failed');return r.json();})
      .then(geojson=>{
        let geoLayer;
        geoLayer=L.geoJson(geojson,{
          style(feature){
            const abbr=STATE_NAME_TO_ABBR[feature.properties.name]||'';
            const st=bySt[abbr];
            return{
              fillColor: st?choroplethColor(Math.max(0,st.sales)):'#f0f0ee',
              weight:0.8, opacity:1, color:'#fff',
              fillOpacity: st?0.85:0.25
            };
          },
          onEachFeature(feature,layer){
            const abbr=STATE_NAME_TO_ABBR[feature.properties.name]||'';
            if(abbr) _geoStateLayers[abbr]=layer;
            const st=bySt[abbr];
            const tip=st
              ?`<b>${feature.properties.name} (${abbr})</b><br>`+
                `Gross sales: <b style="color:#0A5C4A">${fmt(st.grossSales)}</b><br>`+
                `Net sales: ${fmt(st.netSales)}<br>`+
                `Net payout: ${fmt(st.net)}<br>`+
                `Net margin: ${st.netSales>0?fmtp(st.net/st.netSales*100):'—'}`
              :`<b>${feature.properties.name}</b><br><span style="color:#999">No orders in selected period</span>`;
            layer.bindTooltip(tip,{sticky:true,opacity:0.97,className:'geo-tip'});
            layer.on({
              mouseover(e){
                clearGeoStateHighlight();
                e.target.setStyle({weight:3,color:'#0A5C4A',fillOpacity:0.96});
                e.target.bringToFront();
              },
              mouseout(e){geoLayer.resetStyle(e.target);}
            });
          }
        }).addTo(map);
        _geoLayer=geoLayer;
      })
      .catch(()=>{
        const m=document.getElementById('usaMap');
        if(m) m.innerHTML='<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#999;font-size:13px">Map tiles unavailable — check internet connection</div>';
      });

    // Colour-scale legend (bottom-right)
    const legend=L.control({position:'bottomright'});
    legend.onAdd=()=>{
      const d=L.DomUtil.create('div','geo-legend');
      d.innerHTML=
        `<div style="font-size:12px;font-weight:600;margin-bottom:5px;color:#333">Product Sales</div>`+
        `<div style="width:120px;height:10px;border-radius:3px;background:${GEO_GRADIENT_CSS}"></div>`+
        `<div style="display:flex;justify-content:space-between;font-size:10px;color:#666;margin-top:2px"><span>Low</span><span>High</span></div>`;
      return d;
    };
    legend.addTo(map);

    // Force tile re-render after DOM paint
    setTimeout(()=>map.invalidateSize(),120);
  },80);

  document.getElementById('geoLeg').innerHTML=`<span style="display:flex;align-items:center;gap:6px"><span style="display:inline-block;width:80px;height:10px;border-radius:3px;background:${GEO_GRADIENT_CSS}"></span>Gross sales</span>`;
  destroyChart('geo');
  setTimeout(()=>{
    const geoEl=document.getElementById('geoC');
    if(!geoEl) return;
    geoEl.onmouseleave=()=>clearGeoStateHighlight();
    charts.geo=new Chart(geoEl,{type:'bar',data:{labels:sorted.map(s=>s.state),datasets:[
      {label:'Gross sales',data:sorted.map(s=>Math.round(s.grossSales)),backgroundColor:barColors,borderRadius:2}
    ]},options:{responsive:true,maintainAspectRatio:false,indexAxis:'y',onHover(ev,els){
      if(els.length>0) highlightGeoState(sorted[els[0].index].state);
      else clearGeoStateHighlight();
    },plugins:{legend:{display:false},tooltip:{bodyFont:{size:DS.fsTooltip},titleFont:{size:DS.fsTooltip,weight:'600'},callbacks:{label:c=>' '+fmt(c.raw)}}},scales:{x:{ticks:{callback:v=>'$'+v.toLocaleString(),font:{size:DS.fsAxis}}},y:{ticks:{font:{size:DS.fsAxis},autoSkip:false}}}}});
  },80);
  document.querySelector('#geoT tbody').innerHTML=sorted.map(s=>`<tr><td style="font-weight:500">${s.state}</td><td>${fmtu(s.grossUnits)}</td><td style="color:${s.unitsReturned<0?'#993C1D':'#0F6E56'}">${s.unitsReturned<0?'-'+fmtu(Math.abs(s.unitsReturned)):fmtu(s.unitsReturned)}</td><td style="font-weight:600">${fmtu(s.netUnits)}</td><td>${fmt(s.grossSales)}</td><td style="color:${s.refunds<0?'#993C1D':'#0F6E56'}">${fmtd(s.refunds)}</td><td style="font-weight:600">${fmt(s.netSales)}</td><td style="font-weight:600;color:${s.net>=0?'#0F6E56':'#993C1D'}">${fmt(s.net)}</td><td style="font-weight:600">${s.netSales>0?fmtp(s.net/s.netSales*100):'—'}</td></tr>`).join('');
}

// ── RAW DATA ─────────────────────────────────────────────────────────────────
function renderRaw(data){
  const tagClass=t=>t==='Order'?'t-order':t==='Refund'?'t-refund':t==='Service Fee'?'t-fee':t==='FBA Inventory Fee'?'t-fba':t==='Adjustment'?'t-adj':'t-other';
  const show=data.slice(0,500);
  document.getElementById('p4').innerHTML=`
    <div style="font-size:11px;color:var(--color-text-secondary);margin-bottom:6px">Showing ${show.length} of ${data.length} rows</div>
    <div class="tbl-wrap"><table id="rawT"><thead><tr><th>Date</th><th>Type</th><th>Order ID</th><th>SKU</th><th>Description</th><th>Qty</th><th>State</th><th>City</th><th>Product sales</th><th>Sales tax</th><th>Ship credits</th><th>Promo rebates</th><th>Mkt withheld tax</th><th>Selling fees</th><th>FBA fees</th><th>Other txn fees</th><th>Other</th><th style="font-weight:600">Total</th></tr></thead>
    <tbody>${show.map(r=>`<tr>
      <td>${r.dt.toISOString().slice(0,10)}</td>
      <td><span class="tag ${tagClass(r.type)}">${r.type}</span></td>
      <td style="font-size:10px">${(r.orderId||'').slice(0,18)}</td>
      <td>${r.sku||'—'}</td>
      <td style="max-width:160px;overflow:hidden;text-overflow:ellipsis">${(r.description||'').slice(0,40)}</td>
      <td>${r.qty||''}</td><td>${r.state||''}</td><td>${r.city||''}</td>
      <td>${r.productSales?fmtd(r.productSales):''}</td>
      <td>${r.productSalesTax?fmtd(r.productSalesTax):''}</td>
      <td>${r.shippingCredits?fmtd(r.shippingCredits):''}</td>
      <td>${r.promotionalRebates?fmtd(r.promotionalRebates):''}</td>
      <td>${r.marketplaceWithheldTax?fmtd(r.marketplaceWithheldTax):''}</td>
      <td style="color:#993C1D">${r.sellingFees?fmtd(r.sellingFees):''}</td>
      <td style="color:#993C1D">${r.fbaFees?fmtd(r.fbaFees):''}</td>
      <td style="color:#993C1D">${r.otherTransactionFees?fmtd(r.otherTransactionFees):''}</td>
      <td>${r.other?fmtd(r.other):''}</td>
      <td style="font-weight:500;color:${r.total>=0?'#0F6E56':'#993C1D'}">${fmtd(r.total)}</td>
    </tr>`).join('')}</tbody></table></div>`;
}

function switchTab(i){
  document.querySelectorAll('.tab').forEach((t,j)=>t.classList.toggle('active',j===i));
  document.querySelectorAll('.panel').forEach((p,j)=>p.classList.toggle('active',j===i));
  if(i===3){const d=filtered();renderGeo(d);}
  if(typeof syncFrameHeight==='function'){
    syncFrameHeight();
    setTimeout(syncFrameHeight,120);
    setTimeout(syncFrameHeight,450);
  }
}

document.getElementById('fYear').addEventListener('change',e=>{selYear=e.target.value;updateAll();});
document.getElementById('fMonth').addEventListener('change',e=>{selMonth=e.target.value;updateAll();});
document.getElementById('fType').addEventListener('change',e=>{selType=e.target.value;updateAll();});
document.getElementById('fState').addEventListener('change',e=>{selState=e.target.value;updateAll();});
document.getElementById('fSku').addEventListener('change',e=>{selSku=e.target.value;updateAll();});

// ── Multi-tier sticky: measure brand header and write offset CSS variable ──
(function(){
  const bh=document.querySelector('.brand-header');
  if(bh){
    const setH=()=>document.documentElement.style.setProperty('--brand-h',bh.offsetHeight+'px');
    setH();
    window.addEventListener('resize',setH);
  }
})();

// ── Smart Sticky: shadow appears once the sentinel scrolls above the viewport ──
(function(){
  const nav=document.getElementById('stickyNav');
  const sentinel=document.getElementById('stickyNavSentinel');
  if(!nav||!sentinel||typeof IntersectionObserver==='undefined') return;
  new IntersectionObserver(
    ([entry])=>{ nav.classList.toggle('is-stuck',!entry.isIntersecting); },
    {threshold:0,rootMargin:'0px'}
  ).observe(sentinel);
})();

const SAMPLE = document.getElementById('amazon-sample-tsv').textContent.trim();
