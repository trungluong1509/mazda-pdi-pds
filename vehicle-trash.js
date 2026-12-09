'use strict';

function renderVehicleTrash(dialog){
  const items = [...removedRows].sort((a,b) => b.removedAt-a.removedAt);
  const list = items.map(row => `<li class="removed-vehicle">
    <div><strong class="vin">${esc(row.vin)}</strong><span>${esc([row.model,row.dealer].filter(Boolean).join(' · '))}</span>
      <small>${t('Đã xóa ngày {date}',{date:new Date(row.removedAt).toLocaleDateString(appLocale())})}</small></div>
    <button type="button" class="secondary" data-restore-vehicle="${esc(row.vin)}" aria-label="${t('Khôi phục {vin}',{vin:esc(row.vin)})}">${t('Khôi phục')}</button></li>`).join('');
  dialog.innerHTML = `<div class="panel-title"><h2 id="vehicle-trash-title">${t('Xe đã xóa')}</h2>
    <form method="dialog"><button class="secondary" autofocus>${t('Đóng')}</button></form></div>
    ${list ? `<ul class="removed-vehicle-list">${list}</ul>` : `<p class="empty">${t('Chưa có xe đã xóa.')}</p>`}`;
}

function showVehicleTrash(){
  const dialog = $('#vehicleTrash');
  renderVehicleTrash(dialog);
  dialog.onclick = event => {
    const restore = event.target.closest('[data-restore-vehicle]');
    if (restore) restoreVehicle(restore.dataset.restoreVehicle,dialog);
  };
  dialog.showModal();
}

async function removeVehicle(vin){
  const row = rows.find(item => item.vin === vin);
  if (!row || !confirm(t('Xóa xe {vin} khỏi danh sách theo dõi? Bạn có thể khôi phục xe và các tệp đính kèm.',{vin}))) return;
  try {
    await writeVehicles(rows.filter(item => item.vin !== vin),[...removedRows,{...row,removedAt:Date.now()}]);
  } catch (error) {
    toast(vehicleWriteError(error));
    return;
  }
  closeDrawer();
  render();
  toast('Đã chuyển xe vào mục Xe đã xóa.');
}

async function restoreVehicle(vin,dialog){
  const row = removedRows.find(item => item.vin === vin);
  if (!row) return;
  const restored = {...row};
  delete restored.removedAt;
  try {
    await writeVehicles([...rows,restored],removedRows.filter(item => item.vin !== vin));
  } catch (error) {
    toast(vehicleWriteError(error));
    return;
  }
  render();
  renderVehicleTrash(dialog);
  dialog.querySelector('button')?.focus();
  toast('Đã khôi phục xe vào danh sách theo dõi.');
}
