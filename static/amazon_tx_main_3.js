// ── PRODUCTS ─────────────────────────────────────────────────────────────────
function fmtu(n){return Math.round(n).toLocaleString();}
function renderProducts(data){
  const prod={};
  data.filter(r=>(r.sku||'').trim()).forEach(r=>{
    const k=r.sku;
    if(!prod[k])prod[k]={sku:k,desc:r.description,grossSales:0,refunds:0,net:0,grossUnits:0,refundQty:0};
    prod[k].net+=Number(r.total)||0;
    if(r.type==='Order'){
      prod[k].grossSales+=Number(r.productSales)||0;prod[k].grossUnits+=Number(r.qty)||0;
    }
    if(r.type==='Refund'){
      prod[k].refundQty+=Number(r.qty)||0;
      prod[k].refunds+=Number(r.productSales)||0;
    }
  });
  const sorted=Object.values(prod).map(p=>{
    p.unitsReturned=-Math.abs(p.refundQty);
    p.netUnits=p.grossUnits+p.unitsReturned;
    p.netSales=p.grossSales+p.refunds;
    return p;
  }).sort((a,b)=>b.grossSales-a.grossSales).slice(0,12);
  const p=document.getElementById('p1');
  p.innerHTML=`<div class="sec">Top products — product sales vs net payout</div>
    <div class="leg" id="prodLeg"></div>
    <div class="chart-wrap" style="height:${Math.max(560,sorted.length*52+180)}px"><canvas id="prodC"></canvas></div>
    <div class="sec" style="margin-top:14px">Product detail table</div>
    <div class="tbl-wrap"><table id="prodT"><thead><tr><th>SKU</th><th>Description</th><th>Gross units sold</th><th>Units returned</th><th style="font-weight:600">Net units sold</th><th>Gross sales</th><th>Refunds</th><th style="font-weight:600">Net sales</th><th style="font-weight:600">Net payout</th><th style="font-weight:600">Net margin (%)</th></tr></thead><tbody></tbody></table></div>`;
  document.getElementById('prodLeg').innerHTML=`<span style="display:flex;align-items:center;gap:3px"><span class="ld" style="background:#B5D4F4"></span>Gross sales</span><span style="display:flex;align-items:center;gap:3px"><span class="ld" style="background:#1D9E75"></span>Net payout</span>`;
  destroyChart('prod');
  charts.prod=new Chart(document.getElementById('prodC'),{type:'bar',data:{labels:sorted.map(p=>p.sku),datasets:[
    {label:'Gross sales',data:sorted.map(p=>Math.round(p.grossSales)),backgroundColor:'#B5D4F4',borderRadius:2},
    {label:'Net',data:sorted.map(p=>Math.round(p.net)),backgroundColor:'#1D9E75',borderRadius:2}
  ]},options:{responsive:true,maintainAspectRatio:false,indexAxis:'y',plugins:{legend:{display:false},tooltip:{bodyFont:{size:DS.fsTooltip},titleFont:{size:DS.fsTooltip,weight:'600'}}},layout:{padding:{right:12}},scales:{x:{ticks:{callback:v=>'$'+v.toLocaleString(),font:{size:DS.fsAxis}}},y:{ticks:{font:{size:DS.fsAxis},autoSkip:false}}}}});
  document.querySelector('#prodT tbody').innerHTML=sorted.map(p=>`<tr><td>${p.sku}</td><td style="max-width:180px;overflow:hidden;text-overflow:ellipsis">${(p.desc||'').slice(0,45)}</td><td>${fmtu(p.grossUnits)}</td><td style="color:${p.unitsReturned<0?'#993C1D':'#0F6E56'}">${p.unitsReturned<0?'-'+fmtu(Math.abs(p.unitsReturned)):fmtu(p.unitsReturned)}</td><td style="font-weight:600">${fmtu(p.netUnits)}</td><td>${fmt(p.grossSales)}</td><td style="color:${p.refunds<0?'#993C1D':'#0F6E56'}">${fmtd(p.refunds)}</td><td style="font-weight:600">${fmt(p.netSales)}</td><td style="font-weight:600;color:${p.net>=0?'#0F6E56':'#993C1D'}">${fmt(p.net)}</td><td style="font-weight:600">${p.netSales>0?fmtp(p.net/p.netSales*100):'—'}</td></tr>`).join('');
}
