'use strict';

let selectedImportFile = null;

function importPreviewHTML(records){
  const known = new Set(rows.map(row => row.vin));
  const removed = new Set(removedRows.map(row => row.vin));
  const existing = records.filter(row => known.has(row.vin)).length;
  const inTrash = records.filter(row => removed.has(row.vin)).length;
  const summary = [t('{count} xe hợp lệ',{count:records.length.toLocaleString(appLocale())}),
    t('{count} xe mới',{count:records.length-existing-inTrash}),t('{count} xe đang theo dõi được cập nhật',{count:existing})];
  if (inTrash) summary.push(t('{count} xe được cập nhật trong mục Xe đã xóa',{count:inTrash}));
  const action = vin => t(removed.has(vin) ? 'Cập nhật trong Xe đã xóa' : known.has(vin) ? 'Cập nhật' : 'Thêm mới');
  const headers = ['Số Khung','Phiên bản','Tên nơi tồn','Ngày PDI','Ngày PDS','Ngày ĐKBH','Thao tác'];
  return `<div class="notice">${summary.join(' · ')}.<br>${t('Ô trống trong file giữ dữ liệu hiện có của xe.')}</div>
    <div class="table-scroll import-preview"><table><thead><tr>${headers.map(label => `<th>${t(label)}</th>`).join('')}</tr></thead><tbody>${records.slice(0,10).map(row => `<tr><td class="vin">${esc(row.vin)}</td><td>${esc([row.model,row.version].filter(Boolean).join(' '))}</td><td>${esc(row.dealer)}</td><td>${fmt(row.pdi)||'—'}</td><td>${fmt(row.pds)||'—'}</td><td>${fmt(row.warranty)||'—'}</td><td>${action(row.vin)}</td></tr>`).join('')}</tbody></table></div>
    ${records.length>10?`<p class="help">${t('Hiển thị 10 dòng đầu để xem trước.')}</p>`:''}<div class="actions"><button class="primary" id="confirmImport">${t('Xác nhận nhập {count} xe',{count:records.length})}</button></div>`;
}

async function applyVehicleImport(records){
  const updated = structuredClone([...rows,...removedRows]);
  const byVIN = new Map(updated.map(row => [row.vin,row]));
  for (const record of records){
    let row = byVIN.get(record.vin);
    if (!row){
      row = {vin:record.vin,model:'',version:'',dealer:'',region:'',pdi:'',pds:'',delivery:'',warranty:'',issues:[],ro:[],history:[]};
      updated.push(row);
      byVIN.set(row.vin,row);
    }
    for (const field of ['model','version','dealer','region','channel','sequence','pdi','pds','delivery','warranty','issue','note','attachment']){
      if (record[field]) row[field] = record[field];
    }
    if (record.issue && !row.issues.some(issue => issue.text === record.issue)){
      row.issues.push({id:crypto.randomUUID(),text:record.issue,status:'Mới',owner:'',due:'',ro:'Nhập biểu mẫu'});
    }
    log(row,'Nhập dữ liệu từ biểu mẫu Mazda');
  }
  await writeVehicles(updated.filter(row => !row.removedAt),updated.filter(row => row.removedAt));
  query = model = dealer = '';
  filter = 'all';
  pageNo = 1;
  selectedImportFile = null;
  location.hash = 'vehicles';
  toast(t('Đã nhập {count} xe',{count:records.length}));
}

function importPage(){
  $('#content').innerHTML = `<div class="notice">${t(usesSharedData ? 'Nhập Excel (.xlsx) hoặc CSV theo biểu mẫu Mazda. Dữ liệu dùng chung được cập nhật theo số khung.' : 'Nhập Excel (.xlsx) hoặc CSV theo biểu mẫu Mazda. Dữ liệu được ghép theo Số Khung và lưu trên trình duyệt này.')}</div>
    <section class="panel"><div class="panel-title"><h2>${t('Nhập danh sách xe')}</h2></div><div class="import-body">
      <p class="help">${t('Điền ít nhất')} <strong>${t('Phiên bản, Số Khung và Tên nơi tồn')}</strong>. ${t('Ngày có thể nhập theo dạng ngày/tháng/năm hoặc dùng ô ngày trong Excel.')}</p>
      <div class="dropzone"><div aria-hidden="true" class="import-arrow">⇧</div><h3>${t('Chọn file để xem trước')}</h3><p>${t('Excel (.xlsx) hoặc CSV UTF-8 · Tối đa 500 xe / 5 MB')}</p>
        <input class="upload-input" id="vehicleFile" type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"><label class="file-label" for="vehicleFile">${t('Chọn file')}</label>
    </div><div id="importPreview"></div></div></section>`;
  let selection = 0;
  async function showPreview(file){
    const version = ++selection;
    const preview = $('#importPreview');
    selectedImportFile = file ?? null;
    preview.innerHTML = file ? `<p class="help" role="status">${t('Đang đọc biểu mẫu…')}</p>` : '';
    if (!file) return;
    try {
      const records = await window.VehicleImport.read(file);
      if (version !== selection || !preview.isConnected) return;
      preview.innerHTML = importPreviewHTML(records);
      const confirm = preview.querySelector('#confirmImport');
      confirm.onclick = async () => {
        confirm.disabled = true;
        try {await applyVehicleImport(records);}
        catch (error) {toast(vehicleWriteError(error));}
        finally {confirm.disabled = false;}
      };
    } catch (error){
      if (version === selection && preview.isConnected) preview.innerHTML = `<div class="error" role="alert">${esc(error.message)}</div>`;
    }
  }
  $('#vehicleFile').onchange = event => showPreview(event.target.files[0]);
  if (selectedImportFile) showPreview(selectedImportFile);
  showLocalMigration();
}

function importedVehicleDetails(row){
  const importedIssues = row.issue ?? [...new Set(row.issues.filter(issue =>
    issue.ro === 'Nhập biểu mẫu' || issue.ro === 'Nhập CSV').map(issue => issue.text))].join('\n');
  const fields = [
    ['Tên nơi tồn',row.dealer], ['Phiên bản',[row.model,row.version].filter(Boolean).join(' ')],
    ['SR/ĐL',row.channel], ['CTTT/ĐL PHÍA',row.region], ['STT',row.sequence],
  ];
  const notes = [['Lỗi PDI',importedIssues], ['Note',row.note]];
  const writeFields = entries => entries.filter(([,value]) => value).map(([label,value]) =>
    `<div><dt>${t(label)}</dt><dd>${esc(value)}</dd></div>`).join('');
  const dates = [['pdi','PDI'],['pds','PDS'],['delivery','Giao xe'],['warranty','ĐKBH']];
  const dateItems = dates.map(([key,label]) => `<div class="${row[key]?'done':''}">${t(label)}<strong>${fmt(row[key])||t('Chưa có dữ liệu')}</strong></div>`).join('');
  const noteItems = writeFields(notes);
  return `<section class="drawer-section"><h3>${t('Thông tin từ biểu mẫu')}</h3>
    <dl class="imported-fields vehicle-imported-info">${writeFields(fields)}</dl>
    <div class="timeline">${dateItems}</div>
    ${noteItems ? `<dl class="imported-fields">${noteItems}</dl>` : ''}</section>`;
}
