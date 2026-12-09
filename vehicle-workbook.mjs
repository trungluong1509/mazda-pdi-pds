import './vendor/exceljs.min.js';
import './site-language.js';
import {reportPalette,vehicleColumnWidths} from './report-palette.mjs';

const excelDateFormat = 'dd/mm/yyyy';
const argb = hex => ({argb:`FF${hex}`});
const font = (color,bold = false) => ({name:'Arial',size:10,color:argb(color),bold});
const fill = color => ({type:'pattern',pattern:'solid',fgColor:argb(color)});

function toExcelDate(value){
  if (!value) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? value : date;
}

function writeRow(sheet,index,values,vinColumn){
  const row = sheet.getRow(index);
  let lines = 1;
  values.forEach((value,i) => {
    const cell = row.getCell(i+1);
    cell.value = value === '' || value === undefined ? null : value;
    cell.font = font(reportPalette.ink,i+1 === vinColumn);
    cell.fill = fill(index%2 ? reportPalette.white : reportPalette.surface);
    cell.border = {bottom:{style:'hair',color:argb(reportPalette.line)}};
    const isDate = value instanceof Date;
    const horizontal = isDate ? 'center' : typeof value === 'number' ? 'right' : 'left';
    cell.alignment = {horizontal,vertical:'middle',wrapText:true,indent:isDate ? 0 : 1};
    if (isDate) cell.numFmt = excelDateFormat;
    if (i+1 === vinColumn) cell.numFmt = '@';
    if (typeof value === 'string'){
      const width = Math.max(8,(sheet.getColumn(i+1).width || 16)-2);
      const count = value.split('\n').reduce((total,part) => total+Math.max(1,Math.ceil(part.length/width)),0);
      lines = Math.max(lines,count);
    }
  });
  row.height = Math.min(409,Math.max(20,8+13*lines));
}

function styleWorksheet(sheet,filterLastRow,lastColumn){
  sheet.views = [{state:'frozen',ySplit:1,showGridLines:false}];
  sheet.properties.tabColor = argb(reportPalette.accent);
  if (filterLastRow > 1) sheet.autoFilter = {from:{row:1,column:1},to:{row:filterLastRow,column:lastColumn}};
}

function createSheet(book,name,headings,widths){
  const sheet = book.addWorksheet(name);
  sheet.columns = widths.map(width => ({width}));
  const header = sheet.addRow(headings);
  header.height = 31;
  header.eachCell(cell => {
    cell.font = font(reportPalette.white,true);
    cell.fill = fill(reportPalette.accent);
    cell.border = {right:{style:'thin',color:argb(reportPalette.white)}};
    cell.alignment = {horizontal:'center',vertical:'middle',wrapText:true};
  });
  return sheet;
}

function addIssues(workbook,vehicles,t){
  const issues = vehicles.flatMap(vehicle => vehicle.issues.map(issue => [
    vehicle.vin,vehicle.dealer,issue.text,t(issue.status),t(issue.ro),issue.owner,toExcelDate(issue.due),issue.result,
  ]));
  if (!issues.length) return;
  const headings = ['Số Khung','Tên nơi tồn','Nội dung','Trạng thái','Số RO','Người phụ trách','Hạn xử lý','Kết quả'].map(t);
  const sheet = createSheet(workbook,t('Vấn đề'),headings,[23,29,55,17,18,24,14,46]);
  issues.forEach((values,index) => writeRow(sheet,index+2,values,1));
  styleWorksheet(sheet,issues.length+1,headings.length);
}

export async function vehicleWorkbookBytes(vehicles,headings,{language='vi',template=false} = {}){
  const t = text => MazdaLanguage.translate(language,text);
  const book = new globalThis.ExcelJS.Workbook();
  book.title = t('Danh sách xe Mazda');
  const sheet = createSheet(book,t('Danh sách xe'),headings.map(t),vehicleColumnWidths);
  if (template){
    for (let row=2;row<=15;row++){
      writeRow(sheet,row,headings.map(() => null),3);
      for (const column of ['G','I','J','K']) sheet.getCell(`${column}${row}`).numFmt = excelDateFormat;
    }
  }
  vehicles.forEach((row,index) => {
    const legacyIssue = row.issues.findLast(issue => issue.ro === 'Nhập biểu mẫu' || issue.ro === 'Nhập CSV');
    writeRow(sheet,index+2,[
      row.sequence || index+1,[row.model,row.version].filter(Boolean).join(' '),row.vin,row.dealer,row.channel,
      row.region,toExcelDate(row.pdi),row.issue ?? legacyIssue?.text,toExcelDate(row.pds),toExcelDate(row.delivery),
      toExcelDate(row.warranty),row.note,row.attachment,
    ],3);
  });
  styleWorksheet(sheet,vehicles.length+1,headings.length);
  addIssues(book,vehicles,t);
  return book.xlsx.writeBuffer();
}

export async function downloadVehicleWorkbook(vehicles,headings,options){
  const bytes = await vehicleWorkbookBytes(vehicles,headings,options);
  const url = URL.createObjectURL(new Blob([bytes],{
    type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  }));
  const link = document.createElement('a');
  link.href = url;
  link.download = MazdaLanguage.translate(options.language,options.template ? 'Bieu mau nhap xe Mazda.xlsx' : 'Danh sach xe Mazda.xlsx');
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url),5000);
}
