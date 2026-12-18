/* filters.js — chỉnh màu & hiệu ứng (xem trước mượt bằng ctx.filter, áp dụng theo vùng chọn) */
E.filterStr=v=>`brightness(${v.b}%) contrast(${v.c}%) saturate(${v.s}%) hue-rotate(${v.h}deg) grayscale(${v.g}%) invert(${v.i?100:0}%) blur(${v.bl}px)`;
E.applyFilter=f=>E.edit((x,c)=>{const t=E.clone(c);x.clearRect(0,0,c.width,c.height);x.filter=f;x.drawImage(t,0,0);x.filter='none'},'Bộ lọc');
E.filterDlg=()=>{if(!E.hasFilter)return E.toast('Trình duyệt chưa hỗ trợ bộ lọc canvas (hãy dùng Chrome/Edge/Firefox)');
 const l=E.act();
 E.dialog('Chỉnh màu & hiệu ứng',[{k:'b',l:'Độ sáng',t:'range',min:0,max:200,v:100},{k:'c',l:'Tương phản',t:'range',min:0,max:200,v:100},{k:'s',l:'Bão hòa',t:'range',min:0,max:300,v:100},{k:'h',l:'Màu sắc (Hue)',t:'range',min:-180,max:180,v:0},{k:'g',l:'Đen trắng',t:'range',min:0,max:100,v:0},{k:'i',l:'Đảo màu',t:'chk',v:false},{k:'bl',l:'Làm mờ (Blur)',t:'range',min:0,max:30,v:0}],
  v=>{E.pv=null;E.applyFilter(E.filterStr(v))},
  v=>{v._note(E.sel?'Áp dụng chỉ trong vùng chọn.':'Không có vùng chọn: áp dụng cho cả layer.');E.pv={l,f:E.filterStr(v)};E.render()},
  ()=>{E.pv=null;E.render()})};
