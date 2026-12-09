import './vendor/pdf-lib.min.js';
import './vendor/fontkit.umd.min.js';
import './site-language.js';
import {reportPalette} from './report-palette.mjs';

const vietnamTime = {timeZone:'Asia/Ho_Chi_Minh'};

export async function buildOverviewPDF(report, {regularBytes, boldBytes, logoData, date = new Date()}){
  const locale = MazdaLanguage.locale(report.language);
  const t = (text,values) => MazdaLanguage.translate(report.language,text,values);
  const number = new Intl.NumberFormat(locale);
  const percent = new Intl.NumberFormat(locale,{style:'percent',maximumFractionDigits:1});
  const dateFormat = new Intl.DateTimeFormat(locale,{
    ...vietnamTime,year:'numeric',month:'2-digit',day:'2-digit',
  });
  const {PDFDocument, PageSizes, rgb} = globalThis.PDFLib;
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(globalThis.fontkit);
  const regular = await pdf.embedFont(regularBytes, {subset:true});
  const bold = await pdf.embedFont(boldBytes, {subset:true});
  const logo = await pdf.embedPng(logoData);
  const characters = new Set(regular.getCharacterSet());
  const clean = value => Array.from(String(value ?? '').normalize('NFC').replace(/\s+/gu,' ').trim(),
    char => characters.has(char.codePointAt(0)) ? char : '?').join('');
  const [width,height] = PageSizes.A4;
  const margin = 38;
  const inner = width - 2 * margin;
  const bottom = height - 47;
  const contentTop = 72;
  const headingHeight = 21;
  const chartRowHeight = 29;
  const color = hex => rgb(...hex.match(/../g).map(part => parseInt(part,16) / 255));
  const ink = color(reportPalette.ink), muted = color(reportPalette.muted), brand = color(reportPalette.accent);
  const line = color(reportPalette.line), light = color(reportPalette.surface), white = color(reportPalette.white);
  const fills = reportPalette.stages.map(color);
  const reportDate = dateFormat.format(date);
  const reportTime = date.toLocaleTimeString(locale, {
    ...vietnamTime, hour:'2-digit', minute:'2-digit', hour12:false,
  });
  const reportTitle = t('Báo cáo tổng quan vận hành');
  const exportDate = t('Ngày xuất {date} · {time}',{date:reportDate,time:reportTime});
  pdf.setTitle(`Mazda PDI/PDS Tracker - ${reportTitle}`);
  pdf.setCreationDate(date);

  let pageNumber = 0;
  let page;
  let y;
  const rect = (x,top,w,h,fill) => page.drawRectangle({x,y:height-top-h,width:w,height:h,color:fill});
  function roundedRect(x,top,w,h,r,fill){
    rect(x+r,top,w-2*r,h,fill);
    rect(x,top+r,w,h-2*r,fill);
    for (const cx of [x+r,x+w-r]){
      for (const cy of [top+r,top+h-r]){
        page.drawCircle({x:cx,y:height-cy,size:r,color:fill});
      }
    }
  }
  const widthOf = (value,size,font = regular) => font.widthOfTextAtSize(value,size);
  function text(value,x,top,{size=9,font=regular,fill=ink} = {}){
    const content = clean(value);
    if (content) page.drawText(content,{x,y:height-top-size,size,font,color:fill});
  }
  function fit(value,maxWidth,size,font){
    let content = clean(value);
    if (widthOf(content,size,font) <= maxWidth) return content;
    while (content && widthOf(content+'…',size,font) > maxWidth) content = content.slice(0,-1);
    return content+'…';
  }
  function wrap(value,maxWidth,size,font){
    const lines = [];
    let current = '';
    for (const word of clean(value).split(' ')){
      const joined = current ? `${current} ${word}` : word;
      if (widthOf(joined,size,font) <= maxWidth){
        current = joined;
        continue;
      }
      if (current) lines.push(current);
      current = '';
      for (const character of word){
        if (widthOf(current+character,size,font) > maxWidth){
          lines.push(current);
          current = '';
        }
        current += character;
      }
    }
    if (current) lines.push(current);
    return lines;
  }
  function newPage(){
    page = pdf.addPage(PageSizes.A4);
    pageNumber++;
    rect(0,0,width,6,brand);
    const logoSize = logo.scaleToFit(45,38);
    const titleLeft = margin+53;
    page.drawImage(logo,{x:margin+(45-logoSize.width)/2,y:height-20-(38+logoSize.height)/2,...logoSize});
    text('Mazda PDI/PDS Tracker',titleLeft,24,{size:9,font:bold,fill:brand});
    text(exportDate,width-margin-widthOf(exportDate,9),25,{size:9,fill:muted});
    text(reportTitle,titleLeft,35,{size:18,font:bold});
    y = contentTop;
    rect(margin,height-39,inner,0.6,line);
    const footer = t('Trang {count}',{count:pageNumber});
    text(footer,width-margin-widthOf(footer,8),height-34,{size:8,fill:muted});
  }
  function reserve(space){
    if (y + space > bottom) newPage();
  }
  function heading(title,font = bold){
    text(title,margin,y,{size:14,font});
    y += headingHeight;
  }
  function bar(row,x,top,w){
    const count = row.counts.reduce((sum,part) => sum+part,0);
    const font = row.total ? bold : regular;
    if (row.total) roundedRect(x,top,w,26,5,light);
    const inset = row.total ? 4 : 0;
    x += inset;
    w -= 2 * inset;
    const label = MazdaLanguage.vehicles(report.language,count);
    const labelWidth = widthOf(label,8,bold);
    text(fit(row.label,w-labelWidth-8,8.5,font),x,top+2,{size:8.5,font});
    text(label,x+w-labelWidth,top+2,{size:8,font:bold,fill:muted});
    rect(x,top+14,w,10,fills[3]);
    let offset = 0;
    for (const [index,part] of row.counts.entries()){
      if (!part) continue;
      const share = part/count;
      const segment = w*share;
      rect(x+offset,top+14,segment,10,fills[index]);
      if (offset) rect(x+offset,top+14,Math.min(0.4,segment),10,white);
      const value = percent.format(share);
      const valueWidth = widthOf(value,7,bold);
      if (share >= .17 && valueWidth+4 < segment){
        text(value,x+offset+(segment-valueWidth)/2,top+15,{size:7,font:bold,fill:index<2 ? white : ink});
      }
      offset += segment;
    }
  }

  newPage();
  const stats = [
    ['Tổng số xe',report.stats.all,ink], ['Chưa ghi nhận PDI',report.stats.pdi,color('89600e')],
    ['Đã giao · thiếu ngày ĐKBH',report.stats.warranty,color('89600e')], ['Vấn đề đang mở',report.stats.issues,color('982e3e')],
  ];
  const tileGap = 8;
  const tileWidth = (inner-3*tileGap)/4;
  stats.forEach(([label,count,fill],index) => {
    const x = margin+index*(tileWidth+tileGap);
    roundedRect(x,y,tileWidth,53,8,light);
    text(count,x+10,y+6,{size:23,font:bold,fill});
    wrap(t(label),tileWidth-20,8,regular).forEach((labelLine,i) => text(labelLine,x+10,y+32+i*10,{size:8,fill:muted}));
  });
  y += 65;

  heading(report.model.title);
  if (!report.model.bars.length){
    text(t('Chưa có xe trong danh sách theo dõi.'),margin,y,{size:9,fill:muted});
    y += 23;
  }
  report.model.bars.forEach(row => {
    if (y+chartRowHeight > bottom){
      newPage();
      heading(t('{title} (tiếp)',{title:report.model.title}));
    }
    bar(row,margin,y,inner);
    y += chartRowHeight;
  });
  y += 5;

  const regionRows = Math.max(...report.regions.map(chart => chart.bars.length));
  const regionGap = 18;
  const regionWidth = (inner-regionGap)/2;
  const regionBarsHeight = headingHeight+regionRows*chartRowHeight;
  const legendHeight = 15;
  reserve(regionBarsHeight+15+legendHeight+(report.unassigned ? 15 : 0));
  report.regions.forEach((chart,index) => {
    const x = margin+index*(regionWidth+regionGap);
    text(chart.title,x,y,{size:14,font:bold});
    chart.bars.forEach((row,i) => bar(row,x,y+headingHeight+i*chartRowHeight,regionWidth));
    const displayed = chart.bars.filter(row => !row.total).length;
    if (displayed < chart.dealerCount){
      text(t('Hiển thị {shown}/{total} đại lý',{shown:displayed,total:number.format(chart.dealerCount)}),x,y+headingHeight+chart.bars.length*chartRowHeight,{size:8,fill:muted});
    }
  });
  y += regionBarsHeight+15;
  if (report.unassigned){
    text(t('{count} xe chưa xác định CTTT Phía Bắc hoặc Phía Nam.',{count:number.format(report.unassigned)}),margin,y,{size:8,fill:muted});
    y += 15;
  }
  report.stages.forEach((stage,index) => {
    const x = margin+index*(inner/4);
    rect(x,y+1,8,8,fills[index]);
    text(stage,x+13,y,{size:8,fill:muted});
  });
  y += legendHeight;

  const issueTitle = t('Vấn đề cần lưu ý');
  if (!report.issues.length){
    reserve(headingHeight+12);
    heading(issueTitle,regular);
    text(t('Chưa có vấn đề cần lưu ý.'),margin,y,{size:9,fill:muted});
    return pdf.save();
  }

  const columns = [
    {label:'VIN', x:margin, width:118},
    {label:t('Nội dung'), x:margin+118, width:inner-234},
    {label:t('Đại lý'), x:margin+inner-116, width:116},
  ];
  const headerHeight = 17;
  const lineHeight = 10;
  const rowPadding = 3;
  const cellPadding = 6;
  const availableLines = top => Math.floor((bottom-top-2*rowPadding)/lineHeight);
  const pageLines = availableLines(contentTop+headingHeight+headerHeight);
  const bodyText = {size:8.5,font:regular,fill:ink};
  const detail = {size:8,font:regular,fill:muted};
  function issueHeader(title){
    heading(title,regular);
    rect(margin,y,inner,headerHeight,light);
    for (const column of columns){
      text(column.label,column.x+cellPadding,y+4,{size:8,fill:brand});
    }
    y += headerHeight;
  }
  for (const [index,issue] of report.issues.entries()){
    const fields = [[issue.vin,bodyText],[issue.text,bodyText],[issue.dealer,detail]];
    const cells = fields.map(([value,style],columnIndex) =>
      wrap(value,columns[columnIndex].width-2*cellPadding,style.size,style.font).map(content => ({content,style})));
    const lineCount = Math.max(...cells.map(cell => cell.length));
    const minLines = lineCount > pageLines ? 3 : lineCount;
    if (index === 0){
      reserve(headingHeight+headerHeight+minLines*lineHeight+2*rowPadding);
      issueHeader(`${issueTitle} · ${number.format(report.issues.length)}`);
    }
    for (let offset=0; offset<lineCount;){
      if (availableLines(y) < Math.min(lineCount-offset,minLines)){
        newPage();
        issueHeader(t('{title} (tiếp)',{title:issueTitle}));
      }
      const count = Math.min(lineCount-offset,availableLines(y));
      cells.forEach((cell,index) => {
        const x = columns[index].x+cellPadding;
        const chunk = cell.slice(offset,offset+count);
        if (!index && !chunk.length && offset) text(issue.vin,x,y+rowPadding,detail);
        chunk.forEach(({content,style},i) => text(content,x,y+rowPadding+i*lineHeight,style));
      });
      y += count*lineHeight+2*rowPadding;
      rect(margin,y,inner,.4,line);
      offset += count;
    }
  }
  return pdf.save();
}

async function renderBlackLogo(bytes){
  const logo = await createImageBitmap(new Blob([bytes],{type:'image/png'}));
  const canvas = document.createElement('canvas');
  canvas.width = logo.width;
  canvas.height = logo.height;
  try {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not render PDF logo');
    context.drawImage(logo,0,0);
    context.globalCompositeOperation = 'source-in';
    context.fillStyle = '#000';
    context.fillRect(0,0,canvas.width,canvas.height);
    return canvas.toDataURL('image/png');
  } finally {
    logo.close();
  }
}

export async function saveOverviewPDF(report){
  const date = new Date();
  const assets = ['BeVietnamPro-Regular.ttf','BeVietnamPro-SemiBold.ttf','mazda-logo.png'];
  const [regularBytes,boldBytes,logoBytes] = await Promise.all(assets.map(async file => {
    const response = await fetch(new URL(`./assets/${file}`,import.meta.url));
    if (!response.ok) throw new Error(`Could not load PDF asset ${file}`);
    return response.arrayBuffer();
  }));
  const logoData = await renderBlackLogo(logoBytes);
  const bytes = await buildOverviewPDF(report,{regularBytes,boldBytes,logoData,date});
  const url = URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
  const anchor = document.createElement('a');
  anchor.href = url;
  const name = MazdaLanguage.translate(report.language,'Bao-cao-tong-quan-Mazda');
  anchor.download = `${name}-${date.toLocaleDateString('sv-SE',vietnamTime)}.pdf`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url),5000);
}
