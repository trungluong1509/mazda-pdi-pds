'use strict';

function openVehicleAttachmentDB(){
  return new Promise((resolve,reject) => {
    const request = indexedDB.open('mazda-vehicle-files',1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore('attachments',{keyPath:'id'});
      store.createIndex('vin','vin');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function useVehicleAttachments(mode, action){
  const db = await openVehicleAttachmentDB();
  try {
    return await new Promise((resolve,reject) => {
      const transaction = db.transaction('attachments',mode);
      transaction.onabort = () => reject(transaction.error ?? new Error('Giao dịch đã bị gián đoạn.'));
      try {
        const request = action(transaction.objectStore('attachments'));
        transaction.oncomplete = () => resolve(request?.result);
      } catch (error){
        transaction.abort();
        reject(error);
      }
    });
  } finally {
    db.close();
  }
}

function vehicleAttachmentsHTML(row){
  return `<section class="drawer-section vehicle-attachments" aria-labelledby="attachment-heading">
    <div class="attachment-heading">
      <h3 id="attachment-heading">${t('Đính kèm')}</h3>
      <button type="button" class="secondary attachment-choose">${t('Chọn tệp')}</button>
      <input type="file" multiple hidden>
    </div>
    <p class="help">${t(usesSharedData ? 'Tệp dùng chung được lưu theo số VIN.' : 'Tệp được lưu trên trình duyệt này và gắn với số VIN của xe.')}</p>
    ${row.attachment ? `<dl class="imported-fields attachment-reference"><div><dt>${t('Đính kèm trong biểu mẫu')}</dt><dd>${esc(row.attachment)}</dd></div></dl>` : ''}
    <div class="attachment-content"><p class="help">${t('Đang tải danh sách tệp…')}</p></div>
    <p class="attachment-status" role="status"></p>
  </section>`;
}

function bindVehicleAttachments(section,vin){
  const input = section.querySelector('input');
  const choose = section.querySelector('.attachment-choose');
  const content = section.querySelector('.attachment-content');
  const status = section.querySelector('.attachment-status');
  const sizeFormat = new Intl.NumberFormat(appLocale(),{maximumFractionDigits:1});
  let files = [];

  async function refresh(){
    try {
      const records = usesSharedData ? (await trackerRequest(attachmentPath(vin))).files
        : await useVehicleAttachments('readonly',store => store.index('vin').getAll(vin));
      if (!section.isConnected) return;
      files = records.sort((a,b) => b.addedAt-a.addedAt);
      content.innerHTML = files.length ? `<ul class="attachment-list">${files.map(({name,file,size:sharedSize,addedAt},index) => {
        const bytes = file?.size ?? sharedSize;
        const size = bytes >= 1_000_000 ? `${sizeFormat.format(bytes/1_000_000)} MB`
          : bytes >= 1_000 ? `${sizeFormat.format(bytes/1_000)} KB` : `${bytes} B`;
        const date = new Date(addedAt).toLocaleDateString(appLocale());
        return `<li><div class="attachment-file"><strong>${esc(name)}</strong><small>${size} · ${date}</small></div>
          <button type="button" class="secondary" data-attachment-index="${index}" aria-label="${t('Tải xuống {name}',{name:esc(name)})}">${t('Tải xuống')}</button></li>`;
      }).join('')}</ul>` : `<p class="help">${t('Chưa có tệp đính kèm.')}</p>`;
    } catch (error){
      if (section.isConnected) content.textContent = t('Không đọc được danh sách tệp trên trình duyệt này.');
    }
  }

  choose.onclick = () => input.click();
  input.onchange = async () => {
    const selection = Array.from(input.files);
    input.value = '';
    if (!selection.length) return;
    choose.disabled = true;
    status.textContent = t('Đang lưu tệp…');
    try {
      const addedAt = Date.now();
      const records = selection.map(file => ({id:crypto.randomUUID(),vin,name:file.name,file,addedAt}));
      if (usesSharedData) {
        for (const record of records) await saveSharedAttachment(vin,record);
      } else {
        await useVehicleAttachments('readwrite',store => {
          for (const record of records) store.add(record);
        });
      }
      await refresh();
      if (section.isConnected) status.textContent = t('Đã đính kèm {count} tệp.',{count:selection.length});
    } catch (error){
      await refresh();
      if (section.isConnected) status.textContent = t(error?.name === 'QuotaExceededError'
        ? 'Trình duyệt đã hết dung lượng lưu tệp. Hãy thử tệp nhỏ hơn.' : 'Không lưu được tệp. Vui lòng thử lại.');
    } finally {
      choose.disabled = false;
    }
  };

  content.onclick = async event => {
    const button = event.target.closest('[data-attachment-index]');
    if (!button) return;
    const {file,name,id} = files[Number(button.dataset.attachmentIndex)];
    try {
      let blob = file;
      if (usesSharedData) {
        const response = await trackerFetch(`${attachmentPath(vin)}/${id}`);
        if (!response.ok) throw new Error('Download unavailable');
        blob = await response.blob();
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url),5000);
    } catch {
      status.textContent = t('Không tải được tệp. Vui lòng thử lại.');
    }
  };

  refresh();
}
