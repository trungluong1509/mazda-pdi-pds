'use strict';
const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const STORE = 'mazda-tracker-v1';
const PREVIOUS_STORE = 'mazda-desk-demo-v1';
const fmt = date => date ? new Date(date+'T12:00:00').toLocaleDateString(appLocale()) : '';
let rows = [], removedRows = [];
try {
  const current = usesSharedData ? null : localStorage.getItem(STORE);
  const saved = usesSharedData ? null : JSON.parse(current ?? localStorage.getItem(PREVIOUS_STORE));
  if (Array.isArray(saved)){
    // Keep the previous browser data available while excluding the 24 generated VINs.
    const vehicles = current === null ? saved.filter(row => !/^DEMO0{11}(?:0[1-9]|1[0-9]|2[0-4])$/i.test(row.vin)) : saved;
    rows = vehicles.filter(row => !row.removedAt);
    removedRows = vehicles.filter(row => row.removedAt);
  }
} catch {
  // Start with an empty list if the browser has no readable vehicle data.
}
let page='vehicles',query='',model='',dealer='',filter='all',pageNo=1,issueFilter='open',selectedVIN=null;
const perPage=8;
async function writeVehicles(active,removed = removedRows){
  if (usesSharedData) await saveSharedVehicles([...active,...removed]);
  else localStorage.setItem(STORE,JSON.stringify([...active,...removed]));
  rows = active;
  removedRows = removed;
}
function setVehicleRows(vehicles){
  rows = vehicles.filter(row => !row.removedAt);
  removedRows = vehicles.filter(row => row.removedAt);
}
function vehicleWriteError(error) {
  return t(error.status === 409 ? 'Dữ liệu vừa được cập nhật. Vui lòng thử lại.' : 'Không lưu được thay đổi. Vui lòng thử lại.');
}
function toast(message){$('#toast').textContent=t(message);$('#toast').classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').classList.remove('show'),3300);}
const openIssues = row => row.issues.filter(issue=>issue.status!=='Đã xử lý');
function countAll(){return {all:rows.length,pdi:rows.filter(x=>!x.pdi).length,warranty:rows.filter(x=>x.delivery&&!x.warranty).length,issues:rows.reduce((n,x)=>n+openIssues(x).length,0)};}
function stats(){const c=countAll();$('#navCount').textContent=c.all;$('#issueCount').textContent=c.issues;$('#stats').innerHTML=[['Tổng số xe',c.all,'Xe trong danh sách theo dõi','all','▤',''],['Chưa ghi nhận PDI',c.pdi,'Bấm để xem công việc cần xử lý','pdi','◷','warning'],['Đã giao · thiếu ngày ĐKBH',c.warranty,'Cần kiểm tra đăng ký bảo hành','warranty','▣','warning'],['Vấn đề đang mở',c.issues,'Bấm để xem công việc cần xử lý','issues','⚑','danger']].map(([title,num,detail,key,icon,tone])=>`<button class="stat ${tone}" data-stat="${key}"><span class="stat-label">${t(title)}</span><span aria-hidden="true" class="stat-icon">${icon}</span><div class="stat-value">${num.toString().padStart(2,'0')}</div><small>${t(detail)}</small></button>`).join('');}
function filtered(){return rows.filter(row=>(!query||[row.vin,row.model,row.dealer].join(' ').toLowerCase().includes(query.toLowerCase()))&&(!model||row.model===model)&&(!dealer||row.dealer===dealer)&&(filter==='all'||filter==='pdi'&&!row.pdi||filter==='warranty'&&row.delivery&&!row.warranty||filter==='issue'&&openIssues(row).length));}
const dateCell = value => value?`<span class="check">✓</span>${fmt(value)}`:`<span class="missing">${t('Chưa có dữ liệu')}</span>`;
function rowBadge(row){const n=openIssues(row).length;return n?`<span class="badge red">${n === 1 ? t('1 vấn đề') : t('{count} vấn đề',{count:n})}</span>`:`<span class="badge green">${t('Đã rà soát')}</span>`;}
function filtersHTML(){return `<div class="filters"><div class="search"><span>⌕</span><input id="search" aria-label="${t('Tìm VIN hoặc đại lý')}" placeholder="${t('Tìm VIN, dòng xe, đại lý…')}" value="${esc(query)}"></div><select id="model" aria-label="${t('Lọc dòng xe')}"><option value="">${t('Tất cả dòng xe')}</option>${[...new Set(rows.map(r=>r.model))].sort().map(v=>`<option ${model===v?'selected':''}>${esc(v)}</option>`).join('')}</select><select id="dealer" aria-label="${t('Lọc đại lý')}"><option value="">${t('Tất cả đại lý')}</option>${[...new Set(rows.map(r=>r.dealer))].sort().map(v=>`<option ${dealer===v?'selected':''}>${esc(v)}</option>`).join('')}</select><button class="clear" id="clear">${t('Xóa lọc')}</button></div>`;}
function renderTable(){const list=filtered(),max=Math.max(1,Math.ceil(list.length/perPage));pageNo=Math.min(pageNo,max);const slice=list.slice((pageNo-1)*perPage,pageNo*perPage);$('#tableArea').innerHTML=`<div class="table-scroll"><table><thead><tr><th>${t('VIN / DÒNG XE')}</th><th>${t('ĐẠI LÝ')}</th><th>${t('NGÀY PDI')}</th><th>${t('NGÀY PDS')}</th><th>${t('NGÀY GIAO XE')}</th><th>${t('NGÀY ĐKBH')}</th><th>${t('VẤN ĐỀ')}</th><th></th></tr></thead><tbody>${slice.map(row=>`<tr tabindex="0" data-vin="${esc(row.vin)}" aria-label="${t('Xem xe {vin}',{vin:esc(row.vin)})}"><td class="vin">${esc(row.vin)}<span class="model">Mazda ${esc(row.model)} · ${esc(row.version)}</span></td><td class="dealer">${esc(row.dealer)}<span class="model">${esc(row.region)}</span></td><td>${dateCell(row.pdi)}</td><td>${dateCell(row.pds)}</td><td>${dateCell(row.delivery)}</td><td>${dateCell(row.warranty)}</td><td>${rowBadge(row)}</td><td>⋯</td></tr>`).join('')}</tbody></table>${!slice.length?(rows.length?`<div class="empty">${t('Không có xe khớp bộ lọc hiện tại.')}</div>`:`<div class="empty">${t('Chưa có xe trong danh sách theo dõi.')}${canEditVehicles ? ` <a class="clear" href="#import">${t('Nhập dữ liệu')}</a>` : ''}</div>`):''}</div><div class="table-foot"><span>${t('{current} trên {total} xe',{current:list.length?`${(pageNo-1)*perPage+1}–${Math.min(pageNo*perPage,list.length)}`:'0',total:list.length})}</span><div class="pages"><button data-paging="${pageNo-1}" ${pageNo===1?'disabled':''} aria-label="${t('Trang trước')}">‹</button>${Array.from({length:max},(_,i)=>`<button data-paging="${i+1}" class="${pageNo===i+1?'current':''}" aria-label="${t('Trang {count}',{count:i+1})}">${i+1}</button>`).join('')}<button data-paging="${pageNo+1}" ${pageNo===max?'disabled':''} aria-label="${t('Trang tiếp')}">›</button></div></div>`;}
function vehicles(){const c=countAll();$('#content').innerHTML=`<section class="panel"><div class="panel-title"><div><h2>${t('Danh sách theo dõi')}</h2><p>${t(canEditVehicles ? 'Chọn một xe để xem lịch sử và cập nhật thông tin.' : 'Chọn một xe để xem thông tin.')}</p></div>${canEditVehicles ? `<button type="button" class="secondary" id="openVehicleTrash" aria-haspopup="dialog">${t('Xe đã xóa')}${removedRows.length ? ' ('+removedRows.length+')' : ''}</button>` : ''}</div><div class="tabs">${[['all','Tất cả',c.all],['pdi','Thiếu PDI',c.pdi],['warranty','Thiếu ĐKBH',c.warranty],['issue','Có vấn đề',rows.filter(x=>openIssues(x).length).length]].map(([key,label,n])=>`<button class="tab ${filter===key?'on':''}" data-filter="${key}">${t(label)}<span>${n}</span></button>`).join('')}</div>${filtersHTML()}<div id="tableArea"></div></section>`;renderTable();if(canEditVehicles) $('#openVehicleTrash').onclick=showVehicleTrash;$('#search').oninput=e=>{query=e.target.value;pageNo=1;renderTable();};$('#model').onchange=e=>{model=e.target.value;pageNo=1;renderTable();};$('#dealer').onchange=e=>{dealer=e.target.value;pageNo=1;renderTable();};}
const distributionStages = [
  {key:'warranty', label:'Đã ĐKBH', matches:row => Boolean(row.warranty)},
  {key:'delivery', label:'Có ngày giao xe', matches:row => Boolean(row.delivery)},
  {key:'inspection', label:'Đã PDI/PDS', matches:row => Boolean(row.pdi || row.pds)},
  {key:'pending', label:'Chưa ghi nhận mốc', matches:() => true},
];
const overviewDealerLimit = 5;

function distributionData({labelFor, sourceRows = rows, totalLabel, limit = Infinity}){
  const entries = new Map();
  const totalGroups = totalLabel ? distributionStages.map(() => []) : null;
  for (const row of sourceRows){
    const label = labelFor(row).trim().replace(/\s+/g, ' ');
    const groupKey = label.normalize('NFC').toLocaleLowerCase('vi-VN');
    if (!entries.has(groupKey)) entries.set(groupKey, {label, groups:distributionStages.map(() => [])});
    const index = distributionStages.findIndex(stage => stage.matches(row));
    entries.get(groupKey).groups[index].push(row);
    if (totalGroups) totalGroups[index].push(row);
  }
  const distributionRows = [...entries.values()].slice(0, limit);
  if (totalGroups) distributionRows.unshift({label:totalLabel, groups:totalGroups, isTotal:true});
  return {distributionRows, dealerCount:entries.size};
}

function distributionHTML(options){
  const {id, title, totalLabel, limit = Infinity, inDialog = false} = options;
  const {distributionRows, dealerCount} = distributionData(options);
  const distributionPercent = new Intl.NumberFormat(appLocale(), {style:'percent', maximumFractionDigits:1});
  const bars = distributionRows.map(({label:rowLabel, groups, isTotal}, rowIndex) => {
    const name = esc(rowLabel);
    const total = groups.reduce((sum, group) => sum + group.length, 0);
    const segments = groups.map((group, index) => {
      if (!group.length) return '';
      const {key, label} = distributionStages[index];
      const share = group.length / total;
      const pct = distributionPercent.format(share);
      const tooltipId = `${id}-stage-${rowIndex}-${key}`;
      const notes = group.flatMap(row => row.issues.map(issue => ({vin:row.vin, issue})));
      notes.sort((a, b) => Number(a.issue.status === 'Đã xử lý') - Number(b.issue.status === 'Đã xử lý'));
      return `<div class="distribution-part" style="flex:${group.length} 1 0">
        <button type="button" class="distribution-segment ${key}" aria-expanded="false" aria-controls="${tooltipId}" aria-label="${name}, ${t(label)}, ${t('{current} trên {total} xe',{current:group.length,total})}, ${pct}">${share >= .17 ? pct : ''}</button>
        <div class="distribution-tooltip" id="${tooltipId}" hidden>
          <div class="distribution-tooltip-title"><strong>${t(label)}</strong><span>${group.length}/${vehicleCount(total)} · ${pct}</span></div>
          ${notes.length ? `<ul aria-label="${t('Ghi chú đáng chú ý')}" tabindex="0">${notes.map(({vin, issue}) => `<li><span>${esc(issue.text)}</span><small>${esc(vin)} · ${esc(t(issue.status))}${issue.result ? ` · ${esc(issue.result)}` : ''}</small></li>`).join('')}</ul>` : `<p>${t('Chưa có ghi chú cho nhóm này.')}</p>`}
        </div>
      </div>`;
    }).join('');
    return `<div class="distribution-row${isTotal ? ' distribution-total' : ''}"><div class="distribution-row-label"><span>${name}</span><strong>${vehicleCount(total)}</strong></div><div class="distribution-track" role="group" aria-label="${t('Tiến độ {name}',{name})}">${segments || `<span class="distribution-empty">${t('Chưa có xe')}</span>`}</div></div>`;
  }).join('');
  const showAll = dealerCount > limit ? `<button class="secondary cttt-show-all" id="${id}-open" type="button" aria-haspopup="dialog" aria-label="${t('Xem tất cả {count} đại lý {title}',{count:dealerCount,title})}">${t('Xem tất cả')}</button>` : '';
  const action = inDialog ? `<form method="dialog"><button type="submit" class="secondary cttt-show-all" autofocus>${t('Đóng')}</button></form>` : showAll;
  return `<section class="panel distribution${totalLabel ? ' cttt-distribution' : ''}" id="${id}" aria-labelledby="${id}-title"><div class="panel-title"><h2 id="${id}-title">${title}</h2>${action}</div><div class="distribution-body">${bars || `<p class="empty">${t('Chưa có xe trong danh sách theo dõi.')}</p>`}<div class="distribution-legend">${distributionStages.map(({key,label}) => `<span><i class="${key}" aria-hidden="true"></i>${t(label)}</span>`).join('')}</div></div></section>`;
}

function bindDistribution(chart){
  let activeButton;
  let pinned = false;

  function show(button, pin = false){
    if (activeButton){
      activeButton.setAttribute('aria-expanded','false');
      document.getElementById(activeButton.getAttribute('aria-controls')).hidden = true;
      activeButton.closest('.distribution-row').classList.remove('is-open');
    }
    activeButton = button;
    pinned = pin;
    if (button){
      button.setAttribute('aria-expanded','true');
      document.getElementById(button.getAttribute('aria-controls')).hidden = false;
      button.closest('.distribution-row').classList.add('is-open');
    }
  }

  for (const button of chart.querySelectorAll('.distribution-segment')){
    button.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'touch' && button !== activeButton) show(button);
    });
    button.addEventListener('focus', () => {
      if (button.matches(':focus-visible')) show(button);
    });
    button.addEventListener('click', () => show(button === activeButton && pinned ? null : button, true));
  }
  for (const row of chart.querySelectorAll('.distribution-row')){
    row.addEventListener('pointerleave', () => {
      if (row.contains(activeButton) && !pinned && !row.contains(document.activeElement)) show(null);
    });
    row.addEventListener('focusout', event => {
      if (row.contains(activeButton) && !row.contains(event.relatedTarget)) show(null);
    });
  }
  chart.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !activeButton) return;
    event.preventDefault();
    activeButton.focus();
    show(null);
  });
}

function ctttSide(region){
  const name = (region || '').normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();
  const side = name.match(/\b(?:phia|mien)\s+(bac|nam)\b/)?.[1];
  const englishSide = name.match(/\b(north|south)(?:ern)?\b/)?.[1];
  return side || ({north:'bac',south:'nam'})[englishSide] || '';
}

function overviewData(){
  const modelChart = {id:'model-distribution',title:t('Phân bổ dòng xe'),labelFor:row => `Mazda ${row.model}`};
  const regions = {bac:[],nam:[]};
  let unassigned = 0;
  for (const row of rows){
    const side = ctttSide(row.region);
    if (side) regions[side].push(row);
    else unassigned++;
  }
  const dealerCharts = [['bac','CTTT Phía Bắc','Tổng Phía Bắc'],['nam','CTTT Phía Nam','Tổng Phía Nam']].map(([key,title,totalLabel]) => ({
    id:`cttt-${key}`,title:t(title),totalLabel:t(totalLabel),
    sourceRows:regions[key],labelFor:row => row.dealer?.trim() || t('Chưa có đại lý'),
  }));
  return {modelChart, dealerCharts, unassigned};
}

function overview(){
  const {modelChart, dealerCharts, unassigned} = overviewData();
  const attention = allIssues(openIssues).slice(0,3);
  $('#content').innerHTML = `<div class="overview-grid">
    ${distributionHTML(modelChart)}
    ${dealerCharts.map(chart => distributionHTML({...chart,limit:overviewDealerLimit})).join('')}
    ${unassigned ? `<p class="cttt-unassigned">${t('{count} xe chưa xác định CTTT Phía Bắc hoặc Phía Nam.',{count:unassigned.toLocaleString(appLocale())})}</p>` : ''}
  </div><section class="panel" style="margin-top:20px"><div class="panel-title"><h2>${t('Vấn đề cần lưu ý')}</h2><a href="#issues" class="clear">${t('Xem tất cả')}</a></div><div class="issue-list">${attention.map(issueCard).join('') || `<div class="empty">${t('Chưa có vấn đề cần lưu ý.')}</div>`}</div></section>
  <dialog class="cttt-dialog" id="cttt-dialog"></dialog>`;
  bindDistribution($('.overview-grid'));
  for (const chart of dealerCharts){
    document.getElementById(`${chart.id}-open`)?.addEventListener('click', () => {
      const dialog = $('#cttt-dialog');
      const id = `${chart.id}-all`;
      dialog.innerHTML = distributionHTML({...chart,id,inDialog:true});
      dialog.setAttribute('aria-labelledby',`${id}-title`);
      bindDistribution(dialog.querySelector('.distribution'));
      dialog.showModal();
    });
  }
}

async function downloadOverviewReport(){
  const button = $('#export');
  button.disabled = true;
  button.textContent = t('Đang tạo PDF…');
  try {
    const {modelChart, dealerCharts, unassigned} = overviewData();
    const toChart = options => {
      const {distributionRows, dealerCount} = distributionData(options);
      return {title:options.title, dealerCount, bars:distributionRows.map(row => ({
        label:row.label, counts:row.groups.map(group => group.length), total:row.isTotal,
      }))};
    };
    const report = {language:uiLanguage, stats:countAll(), stages:distributionStages.map(stage => t(stage.label)), model:toChart(modelChart),
      regions:dealerCharts.map(chart => toChart({...chart,limit:overviewDealerLimit})), unassigned,
      issues:allIssues(openIssues).map(({row,issue}) => ({
        vin:row.vin, dealer:row.dealer, text:issue.text,
      }))};
    const {saveOverviewPDF} = await import('./overview-pdf.mjs');
    await saveOverviewPDF(report);
    toast('Đã tạo báo cáo PDF');
  } catch(error){
    console.error('Overview PDF export:', error);
    toast('Không tạo được báo cáo PDF. Vui lòng thử lại.');
  } finally {
    button.disabled = false;
    if (page === 'overview') button.textContent = t('Tải báo cáo PDF');
  }
}
function allIssues(issuesFor = row => row.issues){return rows.flatMap(row => issuesFor(row).map(issue => ({row,issue})));}
function issueCard({row,issue}){
  const tone = issue.status === 'Đã xử lý' ? 'green' : issue.status === 'Mới' ? 'red' : 'amber';
  const source = canEditVehicles ? ` · ${esc(t(issue.ro||'Ghi nhận thủ công'))}` : '';
  const assignment = canEditVehicles ? `<p>${t('Phụ trách {owner}',{owner:esc(issue.owner||t('Chưa giao'))})} <span style="float:right">${t('Hạn {date}',{date:issue.due?fmt(issue.due):t('Chưa đặt')})}</span></p>` : '';
  return `<article class="issue-card" data-vin="${esc(row.vin)}" tabindex="0"><div class="issue-head"><span class="vin">${esc(row.vin)}</span><span class="badge ${tone}">${esc(t(issue.status))}</span></div><h3>${esc(issue.text)}</h3><p>${esc(row.dealer)}${source}</p>${assignment}</article>`;
}
function issues(){const list=allIssues().filter(x=>issueFilter==='all'||issueFilter==='open'&&x.issue.status!=='Đã xử lý'||issueFilter==='done'&&x.issue.status==='Đã xử lý');$('#content').innerHTML=`<section class="panel"><div class="panel-title"><div><h2>${t('Theo dõi công việc')}</h2>${canEditVehicles ? `<p>${t('Giao người phụ trách và ghi nhận kết quả trong hồ sơ từng xe.')}</p>` : ''}</div></div><div class="tabs">${[['open','Đang mở'],['done','Đã xử lý'],['all','Tất cả']].map(([key,label])=>`<button data-issue-filter="${key}" class="tab ${issueFilter===key?'on':''}">${t(label)}</button>`).join('')}</div><div class="issue-list">${list.map(issueCard).join('')||`<div class="empty">${t('Không có công việc trong nhóm này.')}</div>`}</div></section>`;}
function render(){stats();$('#export').hidden=!canEditVehicles&&page!=='overview';document.getElementById('export').textContent=t(page==='import'?'Tải biểu mẫu':page==='overview'?'Tải báo cáo PDF':'Xuất danh sách');document.querySelectorAll('nav a').forEach(a=>{const active=a.dataset.page===page;a.classList.toggle('active',active);if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});const names={vehicles:['Danh sách xe','Theo dõi PDI, PDS và đăng ký bảo hành theo từng số khung.'],overview:['Tổng quan vận hành','Nắm tiến độ kiểm tra, giao xe và những việc cần xử lý.'],issues:['Vấn đề cần lưu ý','Theo dõi bất thường từ lúc nhận xe đến sau khi giao khách.'],import:['Nhập dữ liệu','Xem trước và cập nhật danh sách xe theo VIN.']};$('#pageTitle').textContent=t(names[page][0]);$('#pageDescription').textContent=t(names[page][1]);({vehicles,overview,issues,import:importPage}[page])();}
function navigate(){
  if (!trackerReady) return;
  const target = location.hash.slice(1);
  const pages = canEditVehicles ? ['vehicles','overview','issues','import'] : ['vehicles','overview','issues'];
  page = pages.includes(target) ? target : usesSharedData ? 'overview' : 'vehicles';
  render();
}
window.addEventListener('hashchange',navigate);
function openDrawer(vin){selectedVIN=vin;const row=rows.find(x=>x.vin===vin);if(!row)return;
  if (!canEditVehicles) {
    $('#drawerRoot').innerHTML = `<div class="drawer-overlay" data-close="1"></div><aside class="drawer" role="dialog" aria-modal="true" aria-label="${t('Hồ sơ xe')}"><div class="drawer-header"><div><div class="eyebrow">${t('HỒ SƠ XE')}</div><h2>Mazda ${esc(row.model)}</h2><span class="vin">${esc(vin)}</span></div><button class="close" data-close="1" aria-label="${t('Đóng hồ sơ')}">×</button></div><div class="drawer-body">${importedVehicleDetails(row)}<section class="drawer-section"><h3>${t('Vấn đề cần lưu ý')}</h3>${row.issues.map(issue=>`<div class="ro"><strong>${esc(issue.text)}</strong><p>${esc(t(issue.status))}${issue.result ? ' · '+esc(issue.result) : ''}</p></div>`).join('') || `<p class="help">${t('Chưa ghi nhận vấn đề cho xe này.')}</p>`}</section></div></aside>`;
    document.body.style.overflow='hidden';
    $('.drawer .close').focus();
    return;
  }
  $('#drawerRoot').innerHTML=`<div class="drawer-overlay" data-close="1"></div><aside class="drawer" role="dialog" aria-modal="true" aria-label="${t('Hồ sơ xe')}" tabindex="-1"><div class="drawer-header"><div><div class="eyebrow">${t('HỒ SƠ XE')}</div><h2>Mazda ${esc(row.model)}</h2><span class="vin">${esc(vin)}</span></div><button class="close" data-close="1" aria-label="${t('Đóng hồ sơ')}">×</button></div><div class="drawer-body">${importedVehicleDetails(row)}${vehicleAttachmentsHTML(row)}<section class="drawer-section"><h3>${t('Cập nhật các mốc')}</h3><form id="milestones"><div class="form-grid">${[['pdi','Ngày PDI'],['pds','Ngày PDS'],['delivery','Ngày giao xe'],['warranty','Ngày ĐKBH']].map(([key,label])=>`<label class="field">${t(label)}<input type="date" name="${key}" value="${esc(row[key])}"></label>`).join('')}</div><div class="actions"><button class="primary" type="submit">${t('Lưu các mốc')}</button></div></form></section><section class="drawer-section"><h3>${t('Vấn đề & xử lý')} <span class="badge">${row.issues.length}</span></h3>${row.issues.map(issue=>`<form class="issue-edit issue-card" data-id="${esc(issue.id)}"><span class="badge">${esc(t(issue.ro||'Ghi nhận thủ công'))}</span><h3>${esc(issue.text)}</h3><div class="issue-controls"><label class="field">${t('Trạng thái')}<select name="status">${['Mới','Đang xử lý','Đã xử lý'].map(s=>`<option value="${esc(s)}" ${s===issue.status?'selected':''}>${t(s)}</option>`).join('')}</select></label><label class="field">${t('Người phụ trách')}<input name="owner" value="${esc(issue.owner)}" placeholder="${t('Họ và tên')}"></label><label class="field">${t('Hạn xử lý')}<input type="date" name="due" value="${esc(issue.due)}"></label><label class="field">${t('Kết quả xử lý')}<input name="result" value="${esc(issue.result||'')}" placeholder="${t('Ghi nhận kết quả')}"></label></div><div class="actions"><button class="secondary">${t('Lưu xử lý')}</button></div></form>`).join('')||`<p class="help">${t('Chưa ghi nhận vấn đề cho xe này.')}</p>`}<details><summary class="clear" style="cursor:pointer;padding:10px 0">${t('+ Thêm vấn đề')}</summary><form id="newIssue"><div class="form-grid"><label class="field full">${t('Nội dung')}<textarea name="text" required maxlength="600" placeholder="${t('Mô tả vấn đề cần kiểm tra')}"></textarea></label><label class="field">${t('Người phụ trách')}<input name="owner" maxlength="100"></label><label class="field">${t('Hạn xử lý')}<input name="due" type="date"></label></div><div class="actions"><button class="primary">${t('Thêm vấn đề')}</button></div></form></details></section><section class="drawer-section"><h3>${t('Lịch sử RO')}</h3>${row.ro.map(ro=>`<div class="ro"><strong>${esc(ro.id)}</strong> <span class="badge green">${esc(ro.kind)}</span><p>${fmt(ro.date)} · ${esc(row.dealer)}<br>${esc(ro.note)}</p></div>`).join('')||`<p class="help">${t('Chưa ghi nhận RO cho xe này.')}</p>`}</section><section class="drawer-section"><h3>${t('Lịch sử cập nhật')}</h3>${row.history.slice(-6).reverse().map(h=>`<div class="ro">${esc(historyLabel(h.text))}<p>${new Date(h.at).toLocaleString(appLocale())}</p></div>`).join('')||`<p class="help">${t('Chưa có thay đổi trên trình duyệt này.')}</p>`}</section><div class="drawer-footer">${t('Các ngày còn trống cần được đối chiếu với DDMS.')}</div><div class="vehicle-remove-actions"><button type="button" class="secondary" id="removeVehicle">${t('Xóa xe')}</button></div></div></aside>`;document.body.style.overflow='hidden';$('.drawer .close').focus();bindVehicleAttachments($('.vehicle-attachments'),vin);$('#removeVehicle').onclick=()=>removeVehicle(vin);$('#milestones').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);const updated=structuredClone(row);['pdi','pds','delivery','warranty'].forEach(key=>updated[key]=f.get(key));log(updated,'Cập nhật các mốc của xe');commit(updated,'Đã lưu các mốc của xe');};document.querySelectorAll('.issue-edit').forEach(form=>form.onsubmit=e=>{e.preventDefault();const updated=structuredClone(row);const issue=updated.issues.find(x=>x.id===form.dataset.id);const f=new FormData(form);['status','owner','due','result'].forEach(key=>issue[key]=f.get(key));log(updated,'Cập nhật xử lý — '+issue.text);commit(updated,'Đã lưu công việc');});$('#newIssue').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target),text=String(f.get('text')).trim();if(!text){toast('Hãy nhập nội dung vấn đề.');return;}const updated=structuredClone(row);updated.issues.push({id:crypto.randomUUID(),text,owner:String(f.get('owner')).trim(),due:f.get('due'),status:'Mới',ro:''});log(updated,'Thêm vấn đề — '+text);commit(updated,'Đã thêm vấn đề mới');};}
function historyLabel(message){
  const split = message.indexOf(' — ');
  return split < 0 ? t(message) : t(message.slice(0,split)+' — {detail}',{detail:message.slice(split+3)});
}
function log(row,text){row.history.push({at:new Date().toISOString(),text});}
async function commit(updated,message){
  try {
    await writeVehicles(rows.map(row => row.vin === updated.vin ? updated : row));
    render();
    openDrawer(updated.vin);
    toast(message);
  } catch (error) {
    toast(vehicleWriteError(error));
  }
}
function closeDrawer(){selectedVIN=null;$('#drawerRoot').innerHTML='';document.body.style.overflow='';document.querySelector('nav .active')?.focus();}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&selectedVIN)closeDrawer();if(e.key==='Tab'&&selectedVIN){const nodes=[...$('.drawer').querySelectorAll('button,input,textarea,select,summary')].filter(n=>n.offsetParent!==null);if(e.shiftKey&&document.activeElement===nodes[0]){e.preventDefault();nodes.at(-1).focus();}else if(!e.shiftKey&&document.activeElement===nodes.at(-1)){e.preventDefault();nodes[0].focus();}}if(e.key==='Enter'&&e.target.dataset.vin)openDrawer(e.target.dataset.vin);});
document.addEventListener('click',e=>{const close=e.target.closest('[data-close]');if(close){closeDrawer();return;}const vin=e.target.closest('[data-vin]');if(vin){openDrawer(vin.dataset.vin);return;}const stat=e.target.closest('[data-stat]');if(stat){if(stat.dataset.stat==='issues'){location.hash='issues';return;}query='';model='';dealer='';filter=stat.dataset.stat;pageNo=1;location.hash='vehicles';if(page==='vehicles')render();return;}const tab=e.target.closest('[data-filter]');if(tab){filter=tab.dataset.filter;pageNo=1;vehicles();}const issueTab=e.target.closest('[data-issue-filter]');if(issueTab){issueFilter=issueTab.dataset.issueFilter;issues();}const pg=e.target.closest('[data-paging]');if(pg&&!pg.disabled){pageNo=Number(pg.dataset.paging);renderTable();}if(e.target.id==='clear'){query=model=dealer='';filter='all';pageNo=1;vehicles();}});
$('#export').onclick=async event => {
  if (page==='overview'){downloadOverviewReport();return;}
  if (!canEditVehicles) return;
  const template = page==='import';
  const language = uiLanguage;
  const list = template ? [] : page==='vehicles' ? filtered() : rows;
  const button = event.currentTarget;
  button.disabled = true;
  button.textContent = t('Đang tạo Excel…');
  try {
    const {downloadVehicleWorkbook} = await import('./vehicle-workbook.mjs');
    await downloadVehicleWorkbook(list,window.VehicleImport.headers,{language,template});
    if (!template) toast(t('Đã xuất {count} xe',{count:list.length}));
  } catch (error){
    console.error('Vehicle workbook export:',error);
    toast('Không tạo được danh sách Excel. Vui lòng thử lại.');
  } finally {
    button.disabled = false;
    if (page!=='overview') button.textContent = t(page==='import'?'Tải biểu mẫu':'Xuất danh sách');
  }
};
bindPreferences(() => {
  if (!trackerReady) return;
  render();
  if (selectedVIN) openDrawer(selectedVIN);
});
let trackerReady = false;
async function startTracker(){
  setSharedModeLabels();
  if (usesSharedData) {
    $('#export').hidden = true;
    if (!await initializeSharedSession()) return;
    $('#content').innerHTML = `<p class="notice">${t('Đang tải dữ liệu dùng chung…')}</p>`;
    try { setVehicleRows(await readSharedVehicles()); }
    catch {
      $('#content').innerHTML = `<p class="error" role="alert">${t('Không tải được dữ liệu dùng chung. Vui lòng tải lại trang.')}</p>`;
      return;
    }
  }
  trackerReady = true;
  navigate();
}
startTracker();
