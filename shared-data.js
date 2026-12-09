'use strict';

const accessMode = document.documentElement.dataset.mazdaAccess || 'local';
const usesSharedData = accessMode !== 'local';
const canEditVehicles = accessMode !== 'view';
const sharedVehiclePath = `/api/${accessMode}/vehicles`;
let sharedRevision = 0;
let sharedWritePending = false;
let sessionToken = '';

const configuredEndpoint = globalThis.MazdaPagesConfig?.apiOrigin || '';
const apiURL = path => new URL(path, configuredEndpoint).href;
const toURLSafeBase64 = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const browserVerifier = 'mazda-github-auth-verifier';

async function startGitHubLogin(){
  const verifier = toURLSafeBase64(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = toURLSafeBase64(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
  sessionStorage.setItem(browserVerifier,verifier);
  location.assign(apiURL('/auth/start?challenge='+challenge));
}

function showGitHubLogin(failed = false){
  const content = document.querySelector('#content');
  document.querySelector('#export').hidden = true;
  document.querySelector('nav').hidden = true;
  content.innerHTML = `<section class="panel"><div class="import-body"><h2>${t('Đăng nhập GitHub')}</h2>
    <p class="help">${t(failed ? 'Đăng nhập chưa hoàn tất. Hãy thử lại.' : 'Đăng nhập bằng tài khoản GitHub quản trị để nhập và cập nhật dữ liệu.')}</p>
    <button type="button" class="primary" id="githubLogin">${t('Đăng nhập GitHub')}</button></div></section>`;
  content.querySelector('button').onclick = async () => {
    try { await startGitHubLogin(); }
    catch { showGitHubLogin(true); }
  };
}

async function initializeSharedSession(){
  if (!configuredEndpoint) {
    document.querySelector('#export').hidden = true;
    document.querySelector('nav').hidden = true;
    document.querySelector('#content').innerHTML = `<p class="notice" role="status">${t('Trang đang chờ kết nối kho dữ liệu.')}</p>`;
    return false;
  }
  if (accessMode === 'view') return true;
  const code = new URLSearchParams(location.hash.slice(1)).get('access');
  if (!code) {
    showGitHubLogin(location.hash === '#login-error');
    return false;
  }
  history.replaceState(null,'','#import');
  try {
    const verifier = sessionStorage.getItem(browserVerifier);
    sessionStorage.removeItem(browserVerifier);
    const result = await trackerRequest('/auth/redeem',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code,verifier}),
    });
    sessionToken = result.token;
    return true;
  } catch {
    showGitHubLogin(true);
    return false;
  }
}

async function trackerFetch(path, options = {}){
  const headers = new Headers(options.headers);
  if (sessionToken) headers.set('Authorization','Bearer '+sessionToken);
  const response = await fetch(apiURL(path),{...options,headers,cache:'no-store'});
  if (response.status === 401 && accessMode === 'admin' && sessionToken) {
    sessionToken = '';
    trackerReady = false;
    if (selectedVIN) closeDrawer();
    showGitHubLogin(true);
  }
  return response;
}

async function trackerRequest(path, options) {
  const response = await trackerFetch(path,options);
  if (!response.ok) {
    const error = new Error('Tracker request failed');
    error.status = response.status;
    throw error;
  }
  return response.json();
}

async function readSharedVehicles() {
  const snapshot = await trackerRequest(sharedVehiclePath);
  sharedRevision = snapshot.revision;
  return snapshot.rows;
}

async function saveSharedVehicles(vehicles) {
  if (!canEditVehicles || sharedWritePending) throw new Error('Tracker write unavailable');
  sharedWritePending = true;
  try {
    const saved = await trackerRequest(sharedVehiclePath, {
      method:'PUT',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({revision:sharedRevision,rows:vehicles}),
    });
    sharedRevision = saved.revision;
  } catch (error) {
    if (error.status === 409) {
      setVehicleRows(await readSharedVehicles());
      render();
      if (selectedVIN) openDrawer(selectedVIN);
    }
    throw error;
  } finally {
    sharedWritePending = false;
  }
}

const attachmentPath = vin => `/api/admin/files/${encodeURIComponent(vin)}`;
async function saveSharedAttachment(vin, record) {
  return trackerRequest(`${attachmentPath(vin)}/${record.id}`, {
    method:'PUT',
    headers:{'Content-Type':'application/octet-stream','X-Mazda-File-Name':encodeURIComponent(record.name),'X-Mazda-File-Date':String(record.addedAt)},
    body:record.file,
  });
}

function setSharedModeLabels() {
  if (!usesSharedData) return;
  const status = document.querySelector('.local-status');
  const label = canEditVehicles ? 'Dữ liệu dùng chung' : 'Chỉ xem';
  status.dataset.i18n = label;
  status.textContent = t(label);
  if (!canEditVehicles) {
    document.querySelector('nav a[data-page="import"]')?.remove();
    document.querySelector('.profile')?.remove();
  }
}

function showLocalMigration(){
  if (accessMode !== 'admin') return;
  let localRows;
  try { localRows = JSON.parse(localStorage.getItem(STORE)); }
  catch { return; }
  if (!Array.isArray(localRows) || !localRows.length) return;

  const panel = document.createElement('section');
  panel.className = 'panel';
  panel.innerHTML = `<div class="panel-title"><h2>${t('Chuyển dữ liệu từ trình duyệt')}</h2></div>
    <form class="import-body"><p class="help">${t('Thêm các xe chưa có trong kho dùng chung.')}</p>
    <label><input type="checkbox" name="attachments"> ${t('Kèm tệp đính kèm')}</label>
    <div class="actions"><button class="secondary" type="submit">${t('Chuyển vào kho dùng chung')}</button></div>
    <p class="help" role="status"></p></form>`;
  $('#content').append(panel);
  panel.querySelector('form').onsubmit = async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button');
    const status = form.querySelector('[role="status"]');
    const includeAttachments = new FormData(form).has('attachments');
    button.disabled = true;
    status.textContent = t('Đang chuyển dữ liệu…');
    try {
      const known = new Set([...rows,...removedRows].map(row => row.vin));
      const additions = localRows.filter(row => !known.has(row.vin));
      if (additions.length) {
        await writeVehicles([...rows,...additions.filter(row => !row.removedAt)],
          [...removedRows,...additions.filter(row => row.removedAt)]);
        stats();
      }
      let count = 0;
      if (includeAttachments) {
        const vins = new Set(localRows.map(row => row.vin));
        const attachments = (await useVehicleAttachments('readonly',store => store.getAll())).filter(file => vins.has(file.vin));
        for (const record of attachments) {
          await saveSharedAttachment(record.vin,record);
          count++;
        }
      }
      status.textContent = t('Đã thêm {vehicles} xe và xử lý {files} tệp.',{vehicles:additions.length,files:count});
    } catch (error) {
      status.textContent = vehicleWriteError(error);
      toast(status.textContent);
    } finally {
      button.disabled = false;
    }
  };
}
