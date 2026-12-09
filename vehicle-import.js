'use strict';

window.VehicleImport = (() => {
  const headers = ['STT', 'Phiên bản', 'Số Khung', 'Tên nơi tồn', 'SR/ĐL', 'CTTT/ĐL PHÍA', 'Ngày PDI', 'Lỗi PDI', 'Ngày PDS', 'Ngày giao xe', 'Ngày ĐKBH', 'Note', 'Đính kèm'];
  const clean = value => String(value ?? '').replace(/[\u200b-\u200d\ufeff]/g, '').trim();
  const key = value => clean(value).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/[^a-z0-9]/g, '');
  const fields = {
    sequence:['STT'], vin:['Số Khung','VIN'], version:['Phiên bản'], model:['Model','Dòng xe'],
    dealer:['Tên nơi tồn','DaiLy'], channel:['SR/ĐL'], region:['CTTT/ĐL PHÍA','KhuVuc'],
    pdi:['Ngày PDI'], pds:['Ngày PDS'], delivery:['Ngày giao xe'], warranty:['Ngày ĐKBH'],
    issue:['Lỗi PDI','GhiChu'], note:['Note'], attachment:['Đính kèm'],
  };
  const aliases = Object.entries(fields).map(([name,labels]) => [name,new Set(labels.flatMap(label => [
    key(label), key(MazdaLanguage.translate('en',label)),
  ]))]);

  function readCSV(text, separator){
    const lines = [];
    let row = [], value = '', quoted = false;
    for (let index = 0; index < text.length; index++){
      const char = text[index];
      if (char === '"'){
        if (quoted && text[index + 1] === '"'){value += '"';index++;continue;}
        if (!quoted && value) throw Error(t('Dấu ngoặc kép trong CSV không hợp lệ.'));
        quoted = !quoted;
      } else if (!quoted && char === separator){
        row.push(value);
        value = '';
      } else if (!quoted && (char === '\r' || char === '\n')){
        if (char === '\r' && text[index + 1] === '\n') index++;
        lines.push([...row, value]);
        row = [];
        value = '';
      } else value += char;
    }
    if (quoted) throw Error(t('CSV thiếu dấu ngoặc kép đóng.'));
    if (row.length || value) lines.push([...row,value]);
    return lines;
  }

  function findHeader(lines){
    for (const [row, line] of lines.slice(0, 20).entries()){
      const keys = line.map(key);
      const indexes = Object.fromEntries(aliases.map(([name,labels]) => [name,keys.findIndex(value => labels.has(value))]));
      if (indexes.vin >= 0 && indexes.dealer >= 0 && (indexes.version >= 0 || indexes.model >= 0)) return {row,indexes};
    }
    return null;
  }

  function readDate(value, date1904){
    if (!clean(value)) return '';
    let day, month, year;
    if (typeof value === 'number'){
      const parsed = window.XLSX.SSF.parse_date_code(value, {date1904});
      if (!parsed) return null;
      ({d:day,m:month,y:year} = parsed);
    } else {
      const text = clean(value);
      const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
      const local = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2}|\d{4})$/.exec(text);
      if (iso) [,year,month,day] = iso.map(Number);
      else if (local){
        [,day,month,year] = local.map(Number);
        if (local[3].length === 2) year += 2000;
      } else return null;
    }
    if (year < 1900 || year > 9999) return null;
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
    return date.toISOString().slice(0,10);
  }

  function vehicleModel(version){
    const match = /^(?:Mazda\s*)?((?:CX|MX|BT)[\s-]?\d{1,2}|[236])\b\s*(.*)$/i.exec(version);
    if (!match) return {model:version,version:''};
    const model = match[1].toUpperCase().replace(/^([A-Z]{2})[\s-]?(\d+)$/, '$1-$2');
    return {model,version:match[2]};
  }

  function prepare(lines, header, date1904 = false){
    const {row:headerRow,indexes} = header;
    const records = [], errors = [], seen = new Set();
    const body = lines.slice(headerRow + 1);
    const count = body.filter(line => line.some(value => clean(value))).length;
    if (!count) throw Error(t('Biểu mẫu chưa có dòng xe nào.'));
    if (count > 500) throw Error(t('Mỗi lần nhập tối đa 500 xe.'));
    for (const [offset, line] of body.entries()){
      if (!line.some(value => clean(value))) continue;
      const rowLabel = t('Dòng {count}',{count:headerRow+offset+2});
      const values = Object.fromEntries(Object.entries(indexes).map(([name,i]) => [name,line[i] ?? '']));
      const vin = clean(values.vin).replace(/\s/g,'').toUpperCase();
      if (typeof values.vin !== 'string' || !/^[A-Z0-9]{17}$/.test(vin)) errors.push(t('{row} – Số Khung cần đủ 17 ký tự.',{row:rowLabel}));
      else if (seen.has(vin)) errors.push(t('{row} – Số Khung bị trùng trong file.',{row:rowLabel}));
      seen.add(vin);
      const variant = clean(values.version);
      const modelInfo = vehicleModel(variant || clean(values.model));
      const model = clean(values.model) || modelInfo.model;
      const dealer = clean(values.dealer);
      if (!model || !dealer) errors.push(t('{row} – Thiếu Phiên bản hoặc Tên nơi tồn.',{row:rowLabel}));
      const dates = {};
      for (const name of ['pdi','pds','delivery','warranty']){
        dates[name] = readDate(values[name], date1904);
        if (dates[name] === null) errors.push(t('{row} – {field} chưa hợp lệ.',{row:rowLabel,field:t(fields[name][0])}));
      }
      const issue = clean(values.issue);
      records.push({vin,model,version:variant ? modelInfo.version : '',dealer,region:clean(values.region),
        channel:clean(values.channel),sequence:clean(values.sequence),issue:issue === '0' ? '' : issue,
        note:clean(values.note),attachment:clean(values.attachment),...dates});
    }
    if (errors.length) throw Error(errors.slice(0,8).join('\n')+(errors.length > 8 ? '\n'+t('Còn {count} lỗi khác.',{count:errors.length-8}) : ''));
    return records;
  }

  async function read(file){
    if (file.size > 5_000_000) throw Error(t('File vượt giới hạn 5 MB.'));
    const name = file.name.toLowerCase();
    if (name.endsWith('.csv')){
      const text = (await file.text()).replace(/^\ufeff/, '');
      const firstLine = text.split(/\r?\n/, 1)[0];
      const separator = firstLine.includes(';') && !firstLine.includes(',') ? ';' : ',';
      const lines = readCSV(text,separator);
      const header = findHeader(lines);
      if (header) return prepare(lines,header);
    } else if (name.endsWith('.xlsx')){
      let workbook;
      try {workbook = window.XLSX.read(await file.arrayBuffer(), {type:'array',sheetRows:522});}
      catch {throw Error(t('Không đọc được file Excel. Hãy kiểm tra file .xlsx đã lưu.'));}
      for (const sheetName of workbook.SheetNames){
        const sheet = workbook.Sheets[sheetName];
        const lines = window.XLSX.utils.sheet_to_json(sheet,{header:1,raw:true,defval:'',blankrows:true});
        const header = findHeader(lines);
        if (!header) continue;
        if (lines.length >= 522 && sheet['!fullref']) throw Error(t('Trang tính vượt quá vùng nhập. Hãy chia file thành các bảng tối đa 500 xe.'));
        return prepare(lines,header,Boolean(workbook.Workbook?.WBProps?.date1904));
      }
    } else throw Error(t('Hãy chọn file .xlsx hoặc .csv.'));
    throw Error(t('Không thấy các cột Phiên bản, Số Khung và Tên nơi tồn. Hãy dùng biểu mẫu Mazda.'));
  }

  return {headers,read};
})();
