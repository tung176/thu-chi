/**
 * THU CHI - HỘP THƯ SAO LƯU
 *
 * Đoạn mã này chạy trong Google Sheets của bạn. App Thu Chi trên iPhone gửi các khoản thu chi
 * tới đây, và mã này ghi chúng thành từng dòng trong Sheet.
 *
 * VIỆC DUY NHẤT BẠN PHẢI SỬA: đặt mã bí mật ở dòng SECRET bên dưới (một câu dài ít nhất 20 ký tự,
 * ví dụ gồm chữ, số và dấu gạch). Cùng mã này sẽ được nhập vào màn Cài đặt của app.
 * Không dùng lại mật khẩu của chỗ khác và không gửi mã này cho ai.
 *
 * @OnlyCurrentDoc
 * (Dòng trên giới hạn quyền: đoạn mã này chỉ được đụng vào đúng Google Sheets chứa nó,
 * không đọc được các file khác trong Drive của bạn.)
 */
var SECRET = 'DOI-CHUOI-NAY-THANH-MA-BI-MAT-CUA-BAN';

var TX_SHEET = 'GiaoDich';
var CAT_SHEET = 'DanhMuc'; // kỹ thuật: danh mục tự tạo và kế hoạch trả góp (được ẩn đi)
var CAT_VIEW_SHEET = 'DanhMucDayDu'; // bảng danh mục để đọc: Loại, Nhóm lớn, Mục
var MONTH_SHEET = 'BangThang'; // bảng cộng theo tháng, tự tính từ GiaoDich bằng công thức

// Bố cục trang GiaoDich (cột A đến M). Khoản mới được sắp theo ngày rồi giờ, cũ ở trên, mới ở dưới.
var TX_HEADERS = [
  'Ngày', 'Giờ', 'Loại', 'Nhóm lớn', 'Mục', 'Nội dung', 'Số tiền', 'Số tiền (+/−)',
  'Mã khoản', 'Mã danh mục', 'Cập nhật lúc', 'Đã xóa', 'Tổng hợp tháng'
];
var TX_N = TX_HEADERS.length;
var ID_COL = 9; // cột I: Mã khoản
var IN_LEN = 14; // dòng app gửi lên có 14 phần (thứ tự cũ, không đổi để app và mã này khớp với mọi phiên bản)
var DEL_PREFIX = '[Đã xóa] ';
var CAT_HEADERS = ['Mã danh mục', 'Tên', 'Loại', 'Nhóm cha'];
var METER_SHEET = 'SoDien'; // số điện chốt hằng tháng; mỗi dòng là một tầng của một tháng dùng điện
var METER_HEADERS = [
  'Tháng dùng điện', 'Tầng', 'Số cũ', 'Số mới', 'Số dùng', 'Giá điện', 'Tiền điện', 'Số người', 'Giá nước/người',
  'Tiền nước', 'Tổng', 'Ngày chốt', 'Cập nhật lúc'
];
var LAUNDRY_FLOOR = 1; // tầng dùng điện cho giặt là
var PLACEHOLDER = 'DOI-CHUOI-NAY-THANH-MA-BI-MAT-CUA-BAN';

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// Mở địa chỉ này bằng trình duyệt chỉ để kiểm tra hộp thư đang chạy. Dữ liệu chỉ đi qua doPost kèm mã bí mật.
function doGet() {
  return out_({ ok: true, message: 'Hộp thư Thu Chi đang chạy. App sẽ gửi dữ liệu bằng POST kèm mã bí mật.' });
}

function doPost(e) {
  try {
    if (SECRET === PLACEHOLDER) {
      return out_({ ok: false, error: 'Bạn chưa đặt mã bí mật trong mã Apps Script (dòng SECRET).' });
    }
    var req = JSON.parse(e.postData.contents);
    if (req.secret !== SECRET) {
      return out_({ ok: false, error: 'Sai mã bí mật.' });
    }
    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      var ss = SpreadsheetApp.getActiveSpreadsheet();
      migrate_(ss);
      if (req.action === 'ping') return out_(ping_(ss));
      if (req.action === 'upsert') return out_(upsert_(ss, req.rows || [], req.categories || [], req.catalog || null, req.meter || null));
      if (req.action === 'pull') return out_(pull_(ss));
      return out_({ ok: false, error: 'Yêu cầu không hợp lệ.' });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  }
}

function text_(v) {
  return v === null || v === undefined ? '' : String(v);
}

function dateText_(ss, v) {
  if (Object.prototype.toString.call(v) === '[object Date]') {
    return Utilities.formatDate(v, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  }
  return text_(v);
}

function timeText_(ss, v) {
  if (Object.prototype.toString.call(v) === '[object Date]') {
    return Utilities.formatDate(v, ss.getSpreadsheetTimeZone(), 'HH:mm');
  }
  return text_(v) || '00:00';
}

function isTrue_(v) {
  return v === true || text_(v).toUpperCase() === 'TRUE';
}

// Dòng app gửi (thứ tự: ngày, giờ, nội dung gộp, số tiền, +/−, loại, nhóm, mục, ghi chú, mã khoản, mã danh mục, cập nhật, xóa, tổng hợp)
// thành dòng của trang GiaoDich. Cột Nội dung chỉ giữ ghi chú bạn đã gõ.
function toSheetRow_(r) {
  var del = isTrue_(r[12]);
  return [r[0], r[1], r[5], r[6], r[7], (del ? DEL_PREFIX : '') + text_(r[8]), r[3], r[4], r[9], r[10], r[11], r[12], r[13]];
}

function noteOf_(v) {
  var s = text_(v);
  return s.indexOf(DEL_PREFIX) === 0 ? s.slice(DEL_PREFIX.length) : s;
}

function formatTx_(sh) {
  sh.getRange(1, 1, 1, TX_N).setValues([TX_HEADERS]).setFontWeight('bold');
  sh.setFrozenRows(1);
  // Giữ nguyên chữ, không để Sheets tự đổi ngày giờ hay mã thành kiểu khác.
  sh.getRange('A:B').setNumberFormat('@');
  sh.getRange('I:J').setNumberFormat('@');
  sh.getRange('K:K').setNumberFormat('0');
  sh.getRange('G:H').setNumberFormat('#,##0');
  sh.setColumnWidth(6, 300);
  // Các cột mã kỹ thuật nằm bên phải và được ẩn đi; app vẫn dùng để khôi phục.
  sh.hideColumns(9, 5);
}

function txSheet_(ss) {
  var sh = ss.getSheetByName(TX_SHEET);
  if (!sh) {
    sh = ss.insertSheet(TX_SHEET);
    formatTx_(sh);
  }
  return sh;
}

function sortTx_(sh) {
  var last = sh.getLastRow();
  if (last < 3) return;
  sh.getRange(2, 1, last - 1, TX_N).sort([{ column: 1, ascending: false }, { column: 2, ascending: false }]);
}

// Bản cũ của trang GiaoDich có cột C là "Nội dung" gộp. Đổi sang bố cục mới một lần, có giữ bản sao lưu trước khi đổi.
function migrate_(ss) {
  var sh = ss.getSheetByName(TX_SHEET);
  if (!sh || sh.getLastRow() < 1) return;
  if (text_(sh.getRange(1, 3, 1, 1).getValues()[0][0]) !== 'Nội dung') return;
  var last = sh.getLastRow();
  var old = last >= 2 ? sh.getRange(2, 1, last - 1, IN_LEN).getValues() : [];
  var rows = [];
  for (var i = 0; i < old.length; i++) {
    var r = old[i];
    if (!text_(r[9])) continue;
    r[0] = dateText_(ss, r[0]);
    r[1] = timeText_(ss, r[1]);
    rows.push(toSheetRow_(r));
  }
  if (!ss.getSheetByName('GiaoDich_saoluu_cu')) {
    var bak = sh.copyTo(ss);
    bak.setName('GiaoDich_saoluu_cu');
    bak.hideSheet();
  }
  sh.clear();
  formatTx_(sh);
  if (rows.length) sh.getRange(2, 1, rows.length, TX_N).setValues(rows);
  sortTx_(sh);
}

function catSheet_(ss) {
  var sh = ss.getSheetByName(CAT_SHEET);
  if (!sh) {
    sh = ss.insertSheet(CAT_SHEET);
    sh.getRange(1, 1, 1, CAT_HEADERS.length).setValues([CAT_HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange('A:D').setNumberFormat('@');
    sh.hideSheet();
  }
  return sh;
}

function ping_(ss) {
  var sh = ss.getSheetByName(TX_SHEET);
  var rows = sh && sh.getLastRow() >= 2 ? sh.getLastRow() - 1 : 0;
  return { ok: true, rows: rows };
}

// Ghi các dòng: có mã khoản rồi thì cập nhật dòng đó, chưa có thì thêm vào cuối. Gửi lại nhiều lần không bị trùng.
// Sau khi ghi, sắp lại theo ngày rồi giờ và dựng lại Bảng tháng.
function upsert_(ss, rows, cats, catalog, meter) {
  var sh = txSheet_(ss);
  var last = sh.getLastRow();

  var index = {};
  if (last >= 2) {
    var ids = sh.getRange(2, ID_COL, last - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) index[String(ids[i][0])] = i + 2;
  }

  // Trong cùng một lần gửi, mã nào lặp lại thì lấy dòng cuối.
  var batch = {};
  var order = [];
  for (var k = 0; k < rows.length; k++) {
    var r = rows[k];
    if (!r || r.length !== IN_LEN) continue;
    var id = String(r[9]);
    if (!id) continue;
    if (!(id in batch)) order.push(id);
    batch[id] = r;
  }

  var appendRows = [];
  var updated = 0;
  for (var j = 0; j < order.length; j++) {
    var key = order[j];
    if (index[key]) {
      sh.getRange(index[key], 1, 1, TX_N).setValues([toSheetRow_(batch[key])]);
      updated++;
    } else {
      appendRows.push(toSheetRow_(batch[key]));
    }
  }
  if (appendRows.length) {
    sh.getRange(last + 1, 1, appendRows.length, TX_N).setValues(appendRows);
  }
  sortTx_(sh);

  upsertCats_(ss, cats);
  if (catalog) writeCatalog_(ss, catalog);
  var reply = { ok: true, added: appendRows.length, updated: updated };
  if (meter) reply.meter = upsertMeter_(ss, meter);
  buildMonthly_(ss, catalog);
  return reply;
}

// Ghi số điện: cùng tháng và tầng thì cập nhật dòng đó, chưa có thì thêm. Không xóa dòng nào.
function upsertMeter_(ss, rows) {
  var sh = ss.getSheetByName(METER_SHEET);
  if (!sh) {
    sh = ss.insertSheet(METER_SHEET);
    sh.getRange(1, 1, 1, METER_HEADERS.length).setValues([METER_HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange('A:A').setNumberFormat('@');
    sh.getRange('L:L').setNumberFormat('@');
    sh.getRange('F:G').setNumberFormat('#,##0');
    sh.getRange('I:K').setNumberFormat('#,##0');
    sh.setColumnWidth(1, 130);
  }
  var last = sh.getLastRow();
  var index = {};
  if (last >= 2) {
    var keys = sh.getRange(2, 1, last - 1, 2).getValues();
    for (var i = 0; i < keys.length; i++) index[ymText_(ss, keys[i][0]) + '|' + Number(keys[i][1])] = i + 2;
  }
  var appendRows = [];
  var count = 0;
  for (var k = 0; k < rows.length; k++) {
    var r = rows[k];
    if (!r || r.length !== METER_HEADERS.length) continue;
    var key = text_(r[0]) + '|' + Number(r[1]);
    count++;
    if (index[key]) sh.getRange(index[key], 1, 1, METER_HEADERS.length).setValues([r]);
    else {
      appendRows.push(r);
      index[key] = last + appendRows.length;
    }
  }
  if (appendRows.length) sh.getRange(last + 1, 1, appendRows.length, METER_HEADERS.length).setValues(appendRows);
  formatMeter_(sh);
  return count;
}

// Tháng mới nhất ở trên, trong một tháng xếp tầng 1 đến 4. Cột cuối đổi từ số mili giây sang ngày giờ để đọc được.
function formatMeter_(sh) {
  var last = sh.getLastRow();
  if (last < 2) return;
  var col = METER_HEADERS.length;
  var range = sh.getRange(2, col, last - 1, 1);
  var vals = range.getValues();
  var changed = false;
  for (var i = 0; i < vals.length; i++) {
    if (typeof vals[i][0] === 'number' && vals[i][0] > 100000000000) {
      vals[i][0] = new Date(vals[i][0]);
      changed = true;
    }
  }
  if (changed) range.setValues(vals);
  range.setNumberFormat('HH:mm - dd - MM - yyyy');
  sh.getRange(2, 1, last - 1, col).sort([{ column: 1, ascending: false }, { column: 2, ascending: true }]);
  sh.setColumnWidth(col, 170);
}

// Ô "Cập nhật lúc" trở lại số mili giây để app so bản nào mới hơn.
function millis_(v) {
  return Object.prototype.toString.call(v) === '[object Date]' ? v.getTime() : Number(v) || 0;
}

// Chạy tay một lần từ trình soạn: sắp lại trang SoDien và dựng lại Bảng tháng, không cần chờ app sao lưu.
function sapXepSoDien() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(METER_SHEET);
  if (sh) formatMeter_(sh);
  var view = ss.getSheetByName(CAT_VIEW_SHEET);
  var catalog = view && view.getLastRow() >= 2 ? view.getRange(2, 1, view.getLastRow() - 1, 3).getValues() : null;
  buildMonthly_(ss, catalog);
  Logger.log('Đã sắp lại SoDien và dựng lại BangThang.');
}

function ymText_(ss, v) {
  return dateText_(ss, v).slice(0, 7);
}

function meterValues_(ss) {
  var sh = ss.getSheetByName(METER_SHEET);
  return sh && sh.getLastRow() >= 2 ? sh.getRange(2, 1, sh.getLastRow() - 1, METER_HEADERS.length).getValues() : [];
}

// Điện tầng giặt là dùng trong tháng M tính vào tháng M+1, cùng chỗ với doanh thu giặt là của tháng M.
function laundryElec_(ss) {
  var vals = meterValues_(ss);
  var out = {};
  for (var i = 0; i < vals.length; i++) {
    if (Number(vals[i][1]) !== LAUNDRY_FLOOR || !(Number(vals[i][6]) > 0)) continue;
    out[monthAdd_(ymText_(ss, vals[i][0]), 1)] = Number(vals[i][6]);
  }
  return out;
}

// Đổi dòng trên trang SoDien về dạng app dùng, khi khôi phục sang máy khác.
function meterPull_(ss) {
  var vals = meterValues_(ss);
  var out = [];
  var numOrNull = function (v) { return v === '' || v === null ? null : Number(v); };
  for (var i = 0; i < vals.length; i++) {
    var r = vals[i];
    var month = ymText_(ss, r[0]);
    if (month.length !== 7) continue;
    out.push({
      id: month + '|' + Number(r[1]),
      month: month,
      floor: Number(r[1]),
      prev: numOrNull(r[2]),
      curr: numOrNull(r[3]),
      kwhPrice: Number(r[5]) || 0,
      persons: Number(r[7]) || 0,
      waterPrice: Number(r[8]) || 0,
      date: dateText_(ss, r[11]),
      updatedAt: millis_(r[12])
    });
  }
  return out;
}

function upsertCats_(ss, cats) {
  if (!cats.length) return;
  var sh = catSheet_(ss);
  var last = sh.getLastRow();
  var index = {};
  if (last >= 2) {
    var ids = sh.getRange(2, 1, last - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) index[String(ids[i][0])] = i + 2;
  }
  var appendRows = [];
  for (var k = 0; k < cats.length; k++) {
    var c = cats[k];
    if (!c || c.length !== CAT_HEADERS.length) continue;
    var id = String(c[0]);
    if (index[id]) sh.getRange(index[id], 1, 1, CAT_HEADERS.length).setValues([c]);
    else {
      appendRows.push(c);
      index[id] = last + appendRows.length;
    }
  }
  if (appendRows.length) sh.getRange(last + 1, 1, appendRows.length, CAT_HEADERS.length).setValues(appendRows);
}

// Bảng danh mục để đọc: mỗi dòng một mục, gồm Loại (Thu/Chi), Nhóm lớn, Mục. Ghi lại toàn bộ mỗi lần app gửi.
function writeCatalog_(ss, catalog) {
  var sh = ss.getSheetByName(CAT_VIEW_SHEET) || ss.insertSheet(CAT_VIEW_SHEET);
  sh.clear();
  var rows = [];
  for (var i = 0; i < catalog.length; i++) {
    var c = catalog[i];
    if (c && c.length === 3) rows.push([text_(c[0]), text_(c[1]), text_(c[2])]);
  }
  sh.getRange(1, 1, 1, 3).setValues([['Loại', 'Nhóm lớn', 'Mục']]).setFontWeight('bold');
  sh.setFrozenRows(1);
  sh.getRange('A:C').setNumberFormat('@');
  if (rows.length) sh.getRange(2, 1, rows.length, 3).setValues(rows);
  sh.setColumnWidth(2, 220);
  sh.setColumnWidth(3, 260);
}

function monthAdd_(ym, n) {
  var y = Number(ym.slice(0, 4));
  var m = Number(ym.slice(5, 7)) - 1 + n;
  y += Math.floor(m / 12);
  m = ((m % 12) + 12) % 12;
  return y + '-' + (m < 9 ? '0' : '') + (m + 1);
}

function colLetter_(n) {
  var s = '';
  while (n > 0) {
    var k = (n - 1) % 26;
    s = String.fromCharCode(65 + k) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

// Trang đầu tiên: bảng cộng theo tháng giống file Excel cũ. Chỉ hiện dòng có số; mỗi ô là công thức đọc từ GiaoDich.
// Tên dòng ở BangThang: tiền ăn cho bố mẹ và cho vợ con tách riêng khỏi "Ăn uống".
// Khoản ghi trước đây mang tên nhóm cũ; bảng tính và email cộng theo tên nhóm mới.
// "Tiền kinh doanh" ghi trước đây chính là doanh thu giặt là.
var GROUP_NOW = {
  'Tiền kinh doanh': 'Doanh thu giặt là',
  'Lộc ngoài': 'Thu khác',
  'Ăn uống': 'Chi tiêu vợ con',
  'Di chuyển': 'Chi tiêu bản thân',
  'Chi tiêu hàng ngày': 'Chi tiêu bản thân',
  'Học tập': 'Đầu tư dropship',
  'Dropship': 'Đầu tư dropship'
};
function renamed_(group) {
  return GROUP_NOW.hasOwnProperty(group) ? GROUP_NOW[group] : group;
}

function grp_(group, item) {
  if (/^Tiền ăn gia đình/.test(item)) return 'Chi tiêu bố mẹ';
  if (/^Tiền ăn cho con/.test(item)) return 'Chi tiêu vợ con';
  return renamed_(group);
}

// Ba mảng kinh doanh: mỗi mảng lấy theo tên nhóm lớn ở cột Nhóm lớn.
var SEGMENTS = [
  ['Cho thuê nhà', 'Tiền phòng', 'Cho thuê nhà'],
  ['Giặt là', 'Doanh thu giặt là', 'Giặt là'],
  ['Dropship', 'Doanh thu dropship', 'Đầu tư dropship']
];
// Điện nước cả tòa nhà. Internet và truyền hình không tính vì khách được dùng miễn phí.
var UTIL_LABELS = ['Phí dịch vụ thu của khách', 'Chi tiền điện', 'Chi tiền điện 3 pha', 'Chi tiền nước'];

// Một dòng giao dịch thuộc dòng nào của bảng điện nước (0 đến 3), -1 là không thuộc.
function utilIndex_(loai, group, item) {
  if (loai === 'Thu') return group === 'Tiền phí dịch vụ' ? 0 : -1;
  if (group !== 'Điện nước, tiện ích' || /giặt/i.test(item)) return -1;
  if (/3 pha/.test(item)) return 2;
  if (/^(Tiền điện|Điện)/.test(item)) return 1;
  if (/^(Tiền nước|Nước)/.test(item)) return 3;
  return -1;
}

function bizNew_() {
  return { seg: [0, 0, 0], util: [0, 0, 0, 0] };
}

function bizAdd_(b, loai, group, item, amt) {
  group = renamed_(group);
  for (var i = 0; i < SEGMENTS.length; i++) {
    if (loai === 'Thu' && group === SEGMENTS[i][1]) b.seg[i] += amt;
    if (loai === 'Chi' && group === SEGMENTS[i][2]) b.seg[i] -= amt;
  }
  var u = utilIndex_(loai, group, item);
  if (u >= 0) b.util[u] += amt;
}

function mustPay_(b) {
  return b.util[1] + b.util[2] + b.util[3] - b.util[0];
}

function buildMonthly_(ss, catalog) {
  var tx = ss.getSheetByName(TX_SHEET);
  if (!tx || tx.getLastRow() < 2) return;
  var vals = tx.getRange(2, 1, tx.getLastRow() - 1, TX_N).getValues();
  var monthSet = {};
  var seen = {};
  var items = [];
  for (var i = 0; i < vals.length; i++) {
    var r = vals[i];
    if (!text_(r[ID_COL - 1]) || isTrue_(r[11])) continue;
    var ym = dateText_(ss, r[0]).slice(0, 7);
    if (ym.length !== 7) continue;
    monthSet[ym] = true;
    var gname = grp_(text_(r[3]), text_(r[4]));
    var key = text_(r[2]) + '|' + gname;
    if (!seen[key]) {
      seen[key] = true;
      items.push([text_(r[2]), gname]);
    }
  }
  var months = Object.keys(monthSet).sort();
  if (!months.length) return;
  var thisMonth = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd').slice(0, 7);
  var lastM = months[months.length - 1] > thisMonth ? months[months.length - 1] : thisMonth;
  var list = [];
  for (var m = months[0]; m <= lastM; m = monthAdd_(m, 1)) list.push(m);
  list.reverse(); // tháng mới nhất ở bên trái

  // Thứ tự dòng: Thu trước Chi, trong mỗi loại theo thứ tự danh mục của app (mục lạ xếp cuối).
  var pos = {};
  if (catalog) {
    for (var c = 0; c < catalog.length; c++) {
      var pk = text_(catalog[c][0]) + '|' + grp_(text_(catalog[c][1]), text_(catalog[c][2]));
      if (pos[pk] === undefined) pos[pk] = c;
    }
  }
  items.sort(function (a, b) {
    if (a[0] !== b[0]) return a[0] === 'Thu' ? -1 : 1;
    var pa = pos[a.join('|')];
    var pb = pos[b.join('|')];
    if (pa === undefined) pa = 100000;
    if (pb === undefined) pb = 100000;
    return pa - pb;
  });

  var sh = ss.getSheetByName(MONTH_SHEET);
  if (!sh) sh = ss.insertSheet(MONTH_SHEET, 0);
  sh.clear();
  var cols = 2 + list.length;
  var first5 = 5;
  sh.getRange(1, 3, 1, list.length).setNumberFormat('@');
  sh.getRange(1, 1, 1, cols).setValues([['Loại', 'Nhóm lớn'].concat(list)]).setFontWeight('bold');

  // Tính sẵn bằng mã (không dùng công thức để khỏi phụ thuộc kiểu gõ công thức của từng ngôn ngữ Google Sheets).
  // Bảng được dựng lại sau mỗi lần app đồng bộ.
  var sums = {};
  var biz = {};
  for (var k = 0; k < vals.length; k++) {
    var v = vals[k];
    if (!text_(v[ID_COL - 1]) || isTrue_(v[11])) continue;
    var key2 = dateText_(ss, v[0]).slice(0, 7) + '|' + text_(v[2]) + '|' + grp_(text_(v[3]), text_(v[4]));
    sums[key2] = (sums[key2] || 0) + (Number(v[6]) || 0);
    var bm = dateText_(ss, v[0]).slice(0, 7);
    if (!biz[bm]) biz[bm] = bizNew_();
    bizAdd_(biz[bm], text_(v[2]), text_(v[3]), text_(v[4]), Number(v[6]) || 0);
  }
  var laundry = laundryElec_(ss);
  list.forEach(function (ym2) {
    if (!laundry[ym2]) return;
    if (!biz[ym2]) biz[ym2] = bizNew_();
    biz[ym2].seg[1] -= laundry[ym2];
  });
  var thuRow = ['THU', ''];
  var chiRow = ['CHI', ''];
  var conRow = ['CÒN LẠI (Thu − Chi)', ''];
  var d = [];
  var kinds = [];
  var gapAt = -1;
  for (var n = 0; n < items.length; n++) {
    if (n > 0 && items[n][0] !== items[n - 1][0]) {
      gapAt = d.length;
      d.push(['', '']);
      kinds.push('');
    }
    d.push([items[n][0], items[n][1]]);
    kinds.push(items[n][0]);
  }
  for (var q = 0; q < list.length; q++) {
    var tT = 0;
    var tC = 0;
    for (var n2 = 0; n2 < d.length; n2++) {
      if (!kinds[n2]) {
        d[n2].push('');
        continue;
      }
      var amt = sums[list[q] + '|' + d[n2][0] + '|' + d[n2][1]] || 0;
      d[n2].push(amt === 0 ? '' : amt);
      if (kinds[n2] === 'Thu') tT += amt;
      else tC += amt;
    }
    thuRow.push(tT);
    chiRow.push(tC);
    conRow.push(tT - tC);
  }
  // Hai khối cuối bảng: lãi từng mảng và điện nước cả tòa nhà (ô bằng 0 để trống).
  var extra = [];
  var blank = ['', ''];
  for (var b0 = 0; b0 < list.length; b0++) blank.push('');
  var addRow = function (a, b2, pick) {
    var row = [a, b2];
    for (var c2 = 0; c2 < list.length; c2++) row.push(pick ? pick(biz[list[c2]] || bizNew_()) || '' : '');
    extra.push(row);
  };
  extra.push(blank);
  addRow('LÃI TỪNG MẢNG (Thu − Chi; giặt là đã trừ điện tầng 1)', '', null);
  SEGMENTS.forEach(function (sg, i3) {
    addRow('Lãi', sg[0], function (x) { return x.seg[i3]; });
  });
  var laundryRow = ['Giặt là', 'Điện giặt là (tạm tính, tầng 1)'];
  for (var c3 = 0; c3 < list.length; c3++) laundryRow.push(laundry[list[c3]] || '');
  extra.push(laundryRow);
  extra.push(blank);
  var utilAt = extra.length;
  addRow('ĐIỆN NƯỚC CẢ TÒA NHÀ', '', null);
  UTIL_LABELS.forEach(function (name, i4) {
    addRow('Điện nước', name, function (x) { return x.util[i4]; });
  });
  addRow('Điện nước', 'Bạn phải bù (Chi − Thu)', mustPay_);
  var extraAt = first5 + d.length;
  sh.getRange(extraAt, 1, extra.length, cols).setValues(extra);
  sh.getRange(extraAt, 3, extra.length, list.length).setNumberFormat('#,##0;-#,##0;');
  sh.getRange(extraAt + 1, 1, 1, cols).setFontWeight('bold').setBackground('#fff2cc');
  sh.getRange(extraAt + utilAt, 1, 1, cols).setFontWeight('bold').setBackground('#cfe2f3');
  sh.getRange(extraAt + extra.length - 1, 1, 1, cols).setFontWeight('bold');

  sh.getRange(1, cols + 2).setValue('Bản mã: số tính sẵn v8 (có điện giặt là), cập nhật ' + Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'dd/MM HH:mm'));
  sh.getRange(2, 1, 3, cols).setValues([thuRow, chiRow, conRow]);
  if (d.length) sh.getRange(first5, 1, d.length, cols).setValues(d);
  sh.getRange(2, 3, 3 + d.length, list.length).setNumberFormat('#,##0;-#,##0;');
  sh.getRange(2, 1, 3, cols).setFontWeight('bold');
  // Tô màu: Thu xanh lá, Chi cam đỏ, Còn lại xám; dòng chi tiết nhạt hơn dòng tổng.
  sh.getRange(1, 1, 1, cols).setBackground('#d9d9d9');
  sh.getRange(2, 1, 1, cols).setBackground('#a8d5a2');
  sh.getRange(3, 1, 1, cols).setBackground('#f4b6a6');
  sh.getRange(4, 1, 1, cols).setBackground('#cfe2f3');
  for (var z = 0; z < kinds.length; z++) {
    if (kinds[z] === 'Thu') sh.getRange(first5 + z, 1, 1, cols).setBackground('#e6f4e3');
    else if (kinds[z] === 'Chi') sh.getRange(first5 + z, 1, 1, cols).setBackground('#fbe5df');
  }
  sh.setFrozenRows(1);
  sh.setFrozenColumns(2);
  sh.setColumnWidth(2, 180);
}

// Trả toàn bộ dữ liệu gốc về cho app (dùng khi khôi phục sang điện thoại mới).
function pull_(ss) {
  var txns = [];
  var sh = ss.getSheetByName(TX_SHEET);
  if (sh && sh.getLastRow() >= 2) {
    var vals = sh.getRange(2, 1, sh.getLastRow() - 1, TX_N).getValues();
    for (var i = 0; i < vals.length; i++) {
      var r = vals[i];
      var id = text_(r[ID_COL - 1]);
      if (!id) continue;
      txns.push({
        id: id,
        date: dateText_(ss, r[0]),
        time: timeText_(ss, r[1]),
        amount: Number(r[6]) || 0,
        categoryId: text_(r[9]),
        note: noteOf_(r[5]),
        updatedAt: Number(r[10]) || 0,
        deleted: isTrue_(r[11]),
        summary: isTrue_(r[12])
      });
    }
  }
  var categories = [];
  var cs = ss.getSheetByName(CAT_SHEET);
  if (cs && cs.getLastRow() >= 2) {
    var cv = cs.getRange(2, 1, cs.getLastRow() - 1, CAT_HEADERS.length).getValues();
    for (var j = 0; j < cv.length; j++) {
      if (!text_(cv[j][0])) continue;
      categories.push({ id: text_(cv[j][0]), name: text_(cv[j][1]), kind: text_(cv[j][2]), parentId: text_(cv[j][3]) });
    }
  }
  return { ok: true, txns: txns, categories: categories, meter: meterPull_(ss) };
}

// ---------- Báo cáo chi tiêu hằng tháng qua email ----------
// Cách bật: chọn hàm batBaoCaoThang ở thanh trên rồi bấm Chạy MỘT lần, và đồng ý cấp quyền.
// Muốn xem thư mẫu ngay: chạy hàm guiThuThu (lấy số của tháng hiện tại tính đến lúc chạy).
// Thư gửi về địa chỉ Google đang chạy đoạn mã này. Muốn gửi địa chỉ khác: Cài đặt dự án > Thuộc tính tập lệnh,
// thêm thuộc tính EMAIL_BAO_CAO.
var REPORT_TZ = 'Asia/Ho_Chi_Minh';

function batBaoCaoThang() {
  var old = ScriptApp.getProjectTriggers();
  for (var i = 0; i < old.length; i++) {
    if (old[i].getHandlerFunction() === 'guiBaoCaoThang') ScriptApp.deleteTrigger(old[i]);
  }
  // Google chạy trong khoảng quanh 7 giờ sáng (có thể lệch khoảng 15 phút).
  ScriptApp.newTrigger('guiBaoCaoThang').timeBased().onMonthDay(1).atHour(7).nearMinute(0).inTimezone(REPORT_TZ).create();
  Logger.log('Đã hẹn gửi báo cáo khoảng 7 giờ sáng ngày 1 hằng tháng tới: ' + reportTo_());
}

// Hẹn giờ gọi hàm này vào ngày 1: gửi báo cáo của tháng vừa hết (từ ngày 1 đến ngày cuối tháng).
function guiBaoCaoThang() {
  var thisMonth = Utilities.formatDate(new Date(), REPORT_TZ, 'yyyy-MM-dd').slice(0, 7);
  sendReport_(monthAdd_(thisMonth, -1), '');
}

function guiThuThu() {
  var today = Utilities.formatDate(new Date(), REPORT_TZ, 'yyyy-MM-dd');
  sendReport_(today.slice(0, 7), ' (thư thử, số tính đến lúc gửi)');
}

function reportTo_() {
  return PropertiesService.getScriptProperties().getProperty('EMAIL_BAO_CAO') || Session.getEffectiveUser().getEmail();
}

function money_(n) {
  var s = String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (n < 0 ? '−' : '') + s;
}

function change_(now, before) {
  var d = now - before;
  if (d === 0) return 'không đổi';
  return (d > 0 ? 'tăng ' : 'giảm ') + money_(Math.abs(d));
}

function html_(s) {
  return text_(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Cộng Thu, Chi và Chi theo nhóm lớn của một tháng (yyyy-MM) từ trang GiaoDich.
function monthTotals_(ss, vals, ym) {
  var t = { thu: 0, chi: 0, groups: {}, count: 0, biz: bizNew_() };
  for (var i = 0; i < vals.length; i++) {
    var r = vals[i];
    if (!text_(r[ID_COL - 1]) || isTrue_(r[11])) continue;
    if (dateText_(ss, r[0]).slice(0, 7) !== ym) continue;
    var amt = Number(r[6]) || 0;
    t.count++;
    bizAdd_(t.biz, text_(r[2]), text_(r[3]), text_(r[4]), amt);
    if (text_(r[2]) === 'Thu') t.thu += amt;
    else {
      t.chi += amt;
      var g = grp_(text_(r[3]), text_(r[4])) || 'Chưa phân loại';
      t.groups[g] = (t.groups[g] || 0) + amt;
    }
  }
  return t;
}

function sendReport_(ym, suffix) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  migrate_(ss);
  var sh = ss.getSheetByName(TX_SHEET);
  var vals = sh && sh.getLastRow() >= 2 ? sh.getRange(2, 1, sh.getLastRow() - 1, TX_N).getValues() : [];
  var prevYm = monthAdd_(ym, -1);
  var cur = monthTotals_(ss, vals, ym);
  var prev = monthTotals_(ss, vals, prevYm);
  var laundry = laundryElec_(ss);
  cur.biz.seg[1] -= laundry[ym] || 0;
  prev.biz.seg[1] -= laundry[prevYm] || 0;
  var y = Number(ym.slice(0, 4));
  var m = Number(ym.slice(5, 7));
  var lastDay = new Date(y, m, 0).getDate();
  var label = 'tháng ' + m + '/' + y;
  var prevLabel = 'tháng ' + Number(prevYm.slice(5, 7)) + '/' + prevYm.slice(0, 4);

  // Lần cuối app gửi khoản mới lên: để biết số trong thư có đủ không.
  var newest = 0;
  for (var i = 0; i < vals.length; i++) newest = Math.max(newest, Number(vals[i][10]) || 0);
  var fresh = newest ? 'Khoản được ghi hoặc sửa gần nhất đã lên Sheet: ' + Utilities.formatDate(new Date(newest), REPORT_TZ, 'HH:mm dd/MM/yyyy') + '.' : '';

  var summary = [
    ['Thu', cur.thu, prev.thu],
    ['Chi', cur.chi, prev.chi],
    ['Còn lại (Thu − Chi)', cur.thu - cur.chi, prev.thu - prev.chi]
  ];
  var names = Object.keys(cur.groups);
  for (var k in prev.groups) if (cur.groups[k] === undefined) names.push(k);
  names.sort(function (a, b) { return (cur.groups[b] || 0) - (cur.groups[a] || 0); });
  var detail = [];
  for (var n = 0; n < names.length; n++) detail.push([names[n], cur.groups[names[n]] || 0, prev.groups[names[n]] || 0]);

  var mm = ym.slice(5, 7);
  var period = 'Từ ngày 01/' + mm + '/' + y + ' đến ngày ' + lastDay + '/' + mm + '/' + y;
  var lines = ['Báo cáo chi tiêu ' + label + suffix, period, ''];
  var cell = 'padding:6px 10px;border:1px solid #ddd';
  var table = function (title, rows) {
    var h = '<h3>' + title + '</h3><table style="border-collapse:collapse"><tr>' +
      ['', label, 'So với ' + prevLabel].map(function (x) { return '<th style="' + cell + '">' + x + '</th>'; }).join('') + '</tr>';
    lines.push(title);
    for (var j = 0; j < rows.length; j++) {
      var row = rows[j];
      var diff = change_(row[1], row[2]);
      h += '<tr><td style="' + cell + '">' + html_(row[0]) + '</td><td style="' + cell + ';text-align:right">' + money_(row[1]) + '</td><td style="' + cell + '">' + diff + '</td></tr>';
      lines.push('- ' + row[0] + ': ' + money_(row[1]) + ' (' + diff + ')');
    }
    lines.push('');
    return h + '</table>';
  };
  var body = '<h2>Báo cáo chi tiêu ' + label + suffix + '</h2><p>' + period + '</p>';
  if (!cur.count) {
    var none = 'Chưa có khoản nào của ' + label + ' trong Google Sheet. Hãy kiểm tra app đã sao lưu chưa.';
    body += '<p><b>' + none + '</b></p>';
    lines.push(none);
  }
  body += table('Tổng hợp', summary);
  if (detail.length) body += table('Chi theo nhóm lớn', detail);
  var segRows = SEGMENTS.map(function (sg, i) {
    return [sg[0], cur.biz.seg[i], prev.biz.seg[i]];
  });
  segRows.push(['Điện giặt là tầng 1, tạm tính (đã trừ vào Giặt là)', laundry[ym] || 0, laundry[prevYm] || 0]);
  body += table('Lãi từng mảng (Thu − Chi; giặt là đã trừ điện tầng 1, điện nước còn lại chưa trừ)', segRows);
  var utilRows = UTIL_LABELS.map(function (name, i) {
    return [name, cur.biz.util[i], prev.biz.util[i]];
  });
  utilRows.push(['Bạn phải bù (Chi − Thu)', mustPay_(cur.biz), mustPay_(prev.biz)]);
  body += table('Điện nước cả tòa nhà', utilRows);
  body += '<p style="color:#666">' + fresh + ' Đơn vị: đồng.</p>';
  lines.push(fresh + ' Đơn vị: đồng.');

  MailApp.sendEmail({
    to: reportTo_(),
    subject: 'Thu Chi: báo cáo ' + label + suffix,
    body: lines.join('\n'),
    htmlBody: body
  });
  Logger.log('Đã gửi báo cáo ' + label + ' tới ' + reportTo_());
}
