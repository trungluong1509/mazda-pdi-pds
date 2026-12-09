'use strict';

const preferencesKey = 'mazda-tracker-preferences-v1';
let uiLanguage = 'vi';
let uiTheme = 'light';
try {
  const settings = JSON.parse(localStorage.getItem(preferencesKey));
  if (settings?.language === 'en') uiLanguage = 'en';
  if (settings?.theme === 'dark') uiTheme = 'dark';
} catch {
  // The default settings still work when browser storage is unavailable.
}
const t = (text,values) => MazdaLanguage.translate(uiLanguage,text,values);
const appLocale = () => MazdaLanguage.locale(uiLanguage);
const vehicleCount = count => MazdaLanguage.vehicles(uiLanguage,count);
document.documentElement.dataset.theme = uiTheme;
document.documentElement.lang = uiLanguage;

function updatePreferenceControls(){
  document.documentElement.dataset.theme = uiTheme;
  document.documentElement.lang = uiLanguage;
  for (const item of document.querySelectorAll('[data-i18n]')) item.textContent = t(item.dataset.i18n);
  for (const item of document.querySelectorAll('[data-i18n-aria]')) item.setAttribute('aria-label',t(item.dataset.i18nAria));
  const theme = document.getElementById('themeToggle');
  const dark = uiTheme === 'dark';
  theme.querySelector('[aria-hidden]').textContent = dark ? '☀' : '☾';
  theme.querySelector('.preference-label').textContent = t(dark ? 'Nền sáng' : 'Nền tối');
  theme.setAttribute('aria-label',t(dark ? 'Chuyển sang nền sáng' : 'Chuyển sang nền tối'));
  theme.setAttribute('aria-pressed',String(dark));
  const language = document.getElementById('languageToggle');
  language.textContent = uiLanguage === 'vi' ? 'English' : 'Tiếng Việt';
  language.setAttribute('aria-label',uiLanguage === 'vi' ? 'Chuyển sang English' : 'Switch to Vietnamese');
  language.setAttribute('lang',uiLanguage === 'vi' ? 'en' : 'vi');
}

function bindPreferences(onLanguageChange){
  function persist(){
    try {localStorage.setItem(preferencesKey,JSON.stringify({language:uiLanguage,theme:uiTheme}));}
    catch { /* Keep the change for the current tab. */ }
  }
  document.getElementById('themeToggle').onclick = () => {
    uiTheme = uiTheme === 'dark' ? 'light' : 'dark';
    updatePreferenceControls();
    persist();
  };
  document.getElementById('languageToggle').onclick = () => {
    uiLanguage = uiLanguage === 'vi' ? 'en' : 'vi';
    updatePreferenceControls();
    persist();
    onLanguageChange();
  };
  updatePreferenceControls();
}
