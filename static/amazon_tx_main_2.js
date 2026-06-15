function filtered(){
  return ALL.filter(r=>{
    if(selYear!=='all'&&r.year!=selYear) return false;
    if(selMonth!=='all'&&r.month!=selMonth) return false;
    if(selType!=='all'&&r.type!==selType) return false;
    if(selState!=='all'&&r.state!==selState) return false;
    if(selSku!=='all'&&r.sku!==selSku) return false;
    return true;
  });
}

// Net payout: sum of Total column (AD) for rows with a SKU in the filtered set.
function sumNetPayout(rows){
  return rows.filter(r=>(r.sku||'').trim()).reduce((s,r)=>s+(Number(r.total)||0),0);
}
function addSkuNet(acc,r){
  return (r.sku||'').trim()?acc+(Number(r.total)||0):acc;
}

function fmt(n){return'$'+Math.round(n).toLocaleString();}
function fmtd(n){return(n<0?'-$':'$')+Math.abs(Math.round(n)).toLocaleString();}
function fmtp(n){return n.toFixed(1)+'%';}
function destroyChart(k){if(charts[k]){charts[k].destroy();delete charts[k];}}
function updateAll(){const d=filtered();renderOverview(d);renderProducts(d);renderFinancials(d);renderGeo(d);renderRaw(d);}

// ── OVERVIEW ─────────────────────────────────────────────────────────────────
function renderOverview(data){
  const orders=data.filter(r=>r.type==='Order'),refunds=data.filter(r=>r.type==='Refund');
  const grossSales=orders.reduce((s,r)=>s+r.productSales,0);
  const netPayout=sumNetPayout(data);
  const totalUnits=orders.reduce((s,r)=>s+r.qty,0);
  const refundAmt=refunds.reduce((s,r)=>s+Math.abs(r.productSales),0);
  const netProductSales=grossSales-refundAmt;
  const refundRate=grossSales>0?(refundAmt/grossSales)*100:0;
  const avgOrder=orders.length>0?grossSales/orders.length:0;
  const advSpend=data.filter(r=>r.type==='Service Fee'&&(r.description||'').toLowerCase().includes('advertis')).reduce((s,r)=>s+Math.abs(r.total),0);
  const byMonth={};
  data.forEach(r=>{
    if(!byMonth[r.monthKey]) byMonth[r.monthKey]={sales:0,net:0};
    if(r.type==='Order') byMonth[r.monthKey].sales+=r.productSales;
    if(r.type==='Refund') byMonth[r.monthKey].refunds=(byMonth[r.monthKey].refunds||0)+Math.abs(r.productSales);
    byMonth[r.monthKey].net=addSkuNet(byMonth[r.monthKey].net,r);
  });
  const mLabels=Object.keys(byMonth).sort();
  const mDisplay=mLabels.map(m=>{const[y,mo]=m.split('-');return MONTH_NAMES[+mo-1]+(mLabels.filter(x=>x.split('-')[1]===mo).length>1?` '${y.slice(2)}`:'');});
  // Net sales by SKU for distribution doughnut
  const skuNetSales={};
  data.filter(r=>(r.sku||'').trim()).forEach(r=>{
    const k=r.sku;
    if(!skuNetSales[k]) skuNetSales[k]=0;
    if(r.type==='Order') skuNetSales[k]+=Number(r.productSales)||0;
    if(r.type==='Refund') skuNetSales[k]+=Number(r.productSales)||0;
  });
  const skuSorted=Object.entries(skuNetSales).sort((a,b)=>b[1]-a[1]);
  const top5sku=skuSorted.slice(0,5);
  const othersNetSales=skuSorted.slice(5).reduce((s,[,v])=>s+v,0);
  const totalSkuNetSales=skuSorted.reduce((s,[,v])=>s+v,0);
  const velLabels=[...top5sku.map(([k])=>k),...(othersNetSales>0?['All others']:[])];
  const velData=[...top5sku.map(([,v])=>v),...(othersNetSales>0?[othersNetSales]:[])];
  const velCols=['#378ADD','#1D9E75','#EF9F27','#7F77DD','#E24B4A','#94a3b8'];
  // Top-5 by net payout for table
  const prod={};
  data.filter(r=>(r.sku||'').trim()).forEach(r=>{
    const k=r.sku;
    if(!prod[k])prod[k]={sku:k,desc:r.description,net:0,grossSales:0,refunds:0,grossUnits:0,refundQty:0};
    prod[k].net+=Number(r.total)||0;
    if(r.type==='Order'){prod[k].grossUnits+=Number(r.qty)||0;prod[k].grossSales+=Number(r.productSales)||0;}
    if(r.type==='Refund'){prod[k].refundQty+=Number(r.qty)||0;prod[k].refunds+=Number(r.productSales)||0;}
  });
  const top5=Object.values(prod).map(p=>{
    p.netUnits=p.grossUnits+(-Math.abs(p.refundQty));
    p.netSales=p.grossSales+p.refunds;
    return p;
  }).sort((a,b)=>b.net-a.net).slice(0,5);
  const p=document.getElementById('p0');
  p.innerHTML=`<div class="kpi-grid" id="kpiGrid0"></div>
    <div class="sec">Monthly gross sales & net payout</div>
    <div class="leg" id="trendLeg"></div>
    <div class="chart-wrap" style="height:440px"><canvas id="trendC"></canvas></div>
    <div class="two-col" style="margin-top:16px">
      <div><div class="sec">Net sales distribution</div><div class="leg" id="typeLeg"></div><div class="chart-wrap" style="height:400px"><canvas id="typeC"></canvas></div></div>
      <div><div class="sec">Top 5 products by net payout</div><div class="tbl-wrap"><table id="top5T"><thead><tr><th>SKU</th><th>Description</th><th>Net units sold</th><th>Net sales</th><th>Net payout</th></tr></thead><tbody></tbody></table></div></div>
    </div>`;
  document.getElementById('kpiGrid0').innerHTML=`
    <div class="kpi"><div class="label">Gross sales</div><div class="value" style="color:${grossSales>=0?'#0F6E56':'#993C1D'}">${fmt(grossSales)}</div><div class="sub">${orders.length} orders · ${totalUnits} units</div></div>
    <div class="kpi neg"><div class="label">Refunds</div><div class="value">${fmtd(-refundAmt)}</div><div class="sub">${grossSales>0?fmtp(refundAmt/grossSales*100)+' of gross sales':'—'}</div></div>
    <div class="kpi"><div class="label">Net sales</div><div class="value" style="color:${netProductSales>=0?'#0F6E56':'#993C1D'}">${fmt(netProductSales)}</div><div class="sub">${grossSales>0?fmtp(netProductSales/grossSales*100)+' of gross sales':'—'}</div></div>
    <div class="kpi"><div class="label">Net payout</div><div class="value" style="color:${netPayout>=0?'#0F6E56':'#993C1D'}">${fmt(netPayout)}</div><div class="sub">${grossSales>0?fmtp(netPayout/grossSales*100)+' of gross sales':'—'}</div></div>
    <div class="kpi"><div class="label">Net margin</div><div class="value" style="color:${netPayout>=0?'#0F6E56':'#993C1D'}">${netProductSales>0?fmtp(netPayout/netProductSales*100):'—'}</div><div class="sub">Net payout / net sales</div></div>
    <div class="kpi"><div class="label">Avg order value</div><div class="value" style="color:${avgOrder>=0?'#0F6E56':'#993C1D'}">${fmt(avgOrder)}</div></div>`;
  document.getElementById('trendLeg').innerHTML=`<span style="display:flex;align-items:center;gap:3px"><span class="ld" style="background:#B5D4F4"></span>Gross sales</span><span style="display:flex;align-items:center;gap:3px"><span class="ld" style="background:#1D9E75"></span>Net payout</span>`;
  destroyChart('trend');
  charts.trend=new Chart(document.getElementById('trendC'),{type:'bar',data:{labels:mDisplay,datasets:[
    {label:'Gross sales',data:mLabels.map(m=>Math.round(byMonth[m].sales)),backgroundColor:'#B5D4F4',borderRadius:3,barPercentage:0.6,categoryPercentage:0.8},
    {label:'Net payout',data:mLabels.map(m=>Math.round(byMonth[m].net)),backgroundColor:'#1D9E75',borderRadius:3,barPercentage:0.6,categoryPercentage:0.8}
  ]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{bodyFont:{size:DS.fsTooltip},titleFont:{size:DS.fsTooltip,weight:'600'}}},scales:{x:{stacked:false,ticks:{autoSkip:true,maxRotation:45,minRotation:45,maxTicksLimit:24,font:{size:DS.fsAxis}}},y:{stacked:false,ticks:{callback:v=>'$'+v.toLocaleString(),font:{size:DS.fsAxis}}}}}});
  document.getElementById('typeLeg').innerHTML=velLabels.map((l,i)=>`<span style="display:flex;align-items:center;gap:3px"><span class="ld" style="background:${velCols[i]}"></span>${l} (${totalSkuNetSales>0?fmtp(velData[i]/totalSkuNetSales*100):'—'})</span>`).join('');
  destroyChart('type');
  charts.type=new Chart(document.getElementById('typeC'),{type:'doughnut',data:{labels:velLabels,datasets:[{data:velData.map(v=>Math.round(v)),backgroundColor:velCols.slice(0,velLabels.length),borderWidth:2,borderColor:'var(--color-background-primary,#fff)'}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>` ${c.label}: ${fmt(c.raw)} (${totalSkuNetSales>0?fmtp(c.raw/totalSkuNetSales*100):'—'})`},bodyFont:{size:DS.fsTooltip},titleFont:{size:DS.fsTooltip,weight:'600'}}},cutout:'48%'}});
  document.querySelector('#top5T tbody').innerHTML=top5.map(p=>`<tr><td>${p.sku}</td><td style="max-width:150px;overflow:hidden;text-overflow:ellipsis">${(p.desc||'').slice(0,40)}</td><td>${Math.round(p.netUnits).toLocaleString()}</td><td>${fmt(p.netSales)}</td><td style="font-weight:500">${fmt(p.net)}</td></tr>`).join('');
}
