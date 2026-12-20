(function () {
  'use strict';

  var INTERESTS = {
    'gian-hang': 'Đăng ký gian hàng', 'vegan-run': 'Vegan Run', 'nau-an': 'Cuộc thi Bếp Chay An Lạc',
    'tinh-nguyen': 'Tình nguyện viên', 'tai-tro': 'Tài trợ / Đồng hành', 'khac': 'Khác'
  };
  var STATUSES = { 'moi': 'Mới', 'da-lien-he': 'Đã liên hệ', 'hoan-tat': 'Hoàn tất', 'huy': 'Hủy' };
  var UNIT_COLUMNS = [
    ['ten', 'Tên đơn vị'], ['nganh', 'Ngành nghề'], ['sanPham', 'Sản phẩm tiêu biểu'], ['moTa', 'Giới thiệu ngắn'],
    ['nguoiLienHe', 'Người liên hệ'], ['dienThoai', 'Điện thoại'], ['email', 'Email'], ['website', 'Website / Fanpage'],
    ['diaChi', 'Địa chỉ'], ['khu', 'Gian hàng / Khu'], ['logoFile', 'Tên file logo']
  ];
  var HEADER_ALIASES = {
    tendonvi: 'ten', ten: 'ten', donvi: 'ten', tendoanhnghiep: 'ten', doanhnghiep: 'ten',
    nganhnghe: 'nganh', nganh: 'nganh', linhvuc: 'nganh',
    sanphamtieubieu: 'sanPham', sanpham: 'sanPham',
    gioithieungan: 'moTa', gioithieu: 'moTa', mota: 'moTa',
    nguoilienhe: 'nguoiLienHe', lienhe: 'nguoiLienHe',
    dienthoai: 'dienThoai', sodienthoai: 'dienThoai', sdt: 'dienThoai',
    email: 'email', websitefanpage: 'website', website: 'website', fanpage: 'website',
    diachi: 'diaChi', gianhangkhu: 'khu', khugianhang: 'khu', gianhang: 'khu', khu: 'khu',
    tenfilelogo: 'logoFile', filelogo: 'logoFile', logo: 'logoFile'
  };
  var CONTENT_DEFAULTS = {
    lienHe: { hotline: '', email: '', fanpage: '', zalo: '', diaChi: '' },
    dangKyMo: true,
    thongBao: { bat: false, kieu: 'info', noiDung: '', lienKet: '' },
    lichTrinh: [],
    taiTro: { tongThe: [], chuyenDe: [] }
  };
  var TEMPLATES = {
    social: function () { return { ten: '', url: '', ghiChu: '' }; },
    day: function () { return { tab: '', nhan: '', tieuDe: '', muc: [] }; },
    item: function () { return { gio: '', ten: '', moTa: '', noiBat: false }; },
    tier: function () { return { ten: '', gia: '', nhan: '', kieu: 'green', quyenLoi: [] }; },
    topic: function () { return { ten: '', gia: '', moTa: '' }; },
    stat: function () { return { so: '', nhan: '' }; },
    aim: function () { return { tieuDe: '', moTa: '' }; },
    field: function () { return { nhan: '', giaTri: '', ghiChu: '' }; },
    zone: function () { return { nhan: '', ten: '', moTa: '' }; },
    stage: function () { return { ten: '', moTa: '' }; },
    info: function () { return { nhan: '', noiDung: '' }; },
    legend: function () { return { mau: '#7a9a01', nhan: '', moTa: '' }; },
    card: function () { return { tieuDe: '', moTa: '' }; },
    group: function () { return { tieuDe: '', muc: [] }; },
    edition: function () { return { nhan: '', ten: '', diaDiem: '', moTa: '', hienTai: false }; },
    custom: function () { return { tieuDe: 'Mục mới', nhan: '', moTa: '', dong: [], lienKet: '', nutChu: '', menu: '', an: false }; },
    partnerGroup: function () { return { tieuDe: 'Nhóm mới', donVi: [TEMPLATES.partner(), TEMPLATES.partner(), TEMPLATES.partner()] }; },
    partner: function () { return { ten: '', logo: '', lienKet: '', moTa: '' }; }
  };

  var S = {
    key: null, content: null, news: [], units: [], regs: [],
    pendingImg: { units: {}, news: {} },   // id -> Blob chờ tải lên
    preview: {},                           // id -> objectURL xem trước
    removeFiles: { units: [], news: [] },  // file cần xóa trên máy chủ khi lưu
    dirty: { content: false, news: false, units: false },
    editing: null
  };

  // ---------- Tiện ích ----------
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function slug(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  }
  function key(s) { return slug(s).replace(/-/g, ''); }
  function uniqueId(name, list) {
    var base = slug(name) || 'muc', id = base, i = 2;
    while (list.some(function (x) { return x.id === id; })) id = base + '-' + i++;
    return id;
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function toast(msg, err) {
    var t = $('#toast');
    t.textContent = msg;
    t.className = 'toast show' + (err ? ' err' : '');
    clearTimeout(toast.t);
    toast.t = setTimeout(function () { t.className = 'toast'; }, err ? 6000 : 3000);
  }
  function fmtTime(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return esc(iso);
    return d.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  function store(k, v) { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) {} }
  function load(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function setDirty(part, on) {
    S.dirty[part] = on;
    $$('[data-save="' + part + '"]').forEach(function (b) { b.classList.toggle('dirty', on); });
  }

  function api(action, opt) {
    opt = opt || {};
    var qs = new URLSearchParams(Object.assign({ action: action }, opt.query || {}));
    var headers = { 'X-Admin-Key': opt.pw || S.key || '' };
    if (opt.type) headers['Content-Type'] = opt.type;
    return fetch('api.php?' + qs, { method: opt.method || 'GET', headers: headers, body: opt.body })
      .catch(function () { throw new Error('Không kết nối được máy chủ. Kiểm tra mạng hoặc máy chủ đang chạy.'); })
      .then(function (r) {
        return r.json().catch(function () { return null; }).then(function (data) {
          // Trang tĩnh (GitHub Pages…) trả về mã nguồn PHP thay vì chạy nó
          if (data === null) throw new Error('Máy chủ này không chạy được trang quản trị (cần hosting có PHP, ví dụ Hostinger).');
          if (r.status === 401 && action !== 'login') { logout('Phiên đăng nhập không hợp lệ, vui lòng đăng nhập lại.'); }
          if (!r.ok) throw new Error(data.error || ('Lỗi máy chủ (' + r.status + ')'));
          if (action === 'login' && data.ok !== true) throw new Error('Máy chủ trả lời không hợp lệ.');
          return data;
        });
      });
  }
  function getJson(file, fallback) {
    return fetch('data/' + file + '?t=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : fallback; })
      .catch(function () { return fallback; });
  }
  // Thu nhỏ ảnh và chuyển sang WebP trên trình duyệt trước khi tải lên
  function toWebp(file, max) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var w = img.naturalWidth || max, h = img.naturalHeight || max;
        var s = Math.min(1, max / Math.max(w, h));
        var c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { b ? resolve(b) : reject(new Error('Không chuyển được ảnh ' + file.name)); }, 'image/webp', 0.88);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Không đọc được ảnh ' + file.name)); };
      img.src = url;
    });
  }
  function setPreview(id, blob) {
    if (S.preview[id]) URL.revokeObjectURL(S.preview[id]);
    S.preview[id] = blob ? URL.createObjectURL(blob) : null;
  }
  function fileNameOf(path) { return String(path || '').split('?')[0].split('/').pop(); }

  // ---------- Đăng nhập ----------
  function logout(msg) {
    if (S.key && String(S.key).indexOf('t_') === 0) api('logout', { method: 'POST' }).catch(function () {});
    S.key = null; S.me = null; store('ak', null);
    $('#app').hidden = true; $('#login').hidden = false;
    $('#login-msg').textContent = msg || '';
  }
  $('#login-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var pw = $('#login-pw').value, user = $('#login-user').value.trim();
    $('#login-msg').textContent = 'Đang kiểm tra…';
    var req = user
      ? api('login', { method: 'POST', pw: '-', type: 'application/json', body: JSON.stringify({ username: user, password: pw }) })
      : api('login', { pw: pw });
    req.then(function (d) {
      S.key = user ? d.token : pw; S.me = d.me; store('ak', S.key);
      $('#login-pw').value = ''; start();
    }).catch(function (err) { $('#login-msg').textContent = err.message; });
  });
  function can(p) { return !!(S.me && S.me.perms && S.me.perms.indexOf(p) >= 0); }
  var VIEW_PERM = { 'tong-quan': 'dang-ky', 'dang-ky': 'dang-ky', 'don-vi': 'don-vi', 'tin-tuc': 'tin-tuc', 'noi-dung': 'noi-dung', 'banner': 'noi-dung', 'checkin': 'checkin', 'vegan-chef': 'dang-ky', 'tai-khoan': 'tai-khoan' };
  function applyPerms() {
    var first = null;
    $$('#side-nav button[data-view]').forEach(function (b) {
      var ok = can(VIEW_PERM[b.dataset.view]);
      b.hidden = !ok;
      if (ok && !first) first = b;
    });
    $('#link-thu-moi').hidden = !can('thu-moi');
    $('#change-pw').hidden = !S.me || !!S.me.owner;
    $('#side-user').textContent = S.me ? '👤 ' + S.me.name : '';
    var active = $('#side-nav button.active');
    if (!active || active.hidden) active = first;
    $$('#side-nav button').forEach(function (x) { x.classList.toggle('active', x === active); });
    $$('.view').forEach(function (v) { v.hidden = !active || v.id !== 'view-' + active.dataset.view; });
    if (!first) toast('Tài khoản này chưa được cấp quyền mục nào. Liên hệ quản trị chính.', true);
  }
  $('#change-pw').addEventListener('click', function () {
    var old = prompt('Mật khẩu hiện tại:'); if (!old) return;
    var nw = prompt('Mật khẩu mới (ít nhất 8 ký tự):'); if (!nw) return;
    api('change-password', { method: 'POST', type: 'application/json', body: JSON.stringify({ old: old, new: nw }) })
      .then(function () { toast('Đã đổi mật khẩu.'); }).catch(function (err) { toast(err.message, true); });
  });
  $('#logout').addEventListener('click', function () {
    if (anyDirty() && !confirm('Có thay đổi chưa lưu. Vẫn đăng xuất?')) return;
    logout('Đã đăng xuất.');
  });
  function anyDirty() { return S.dirty.content || S.dirty.news || S.dirty.units; }
  window.addEventListener('beforeunload', function (e) { if (S.key && anyDirty()) { e.preventDefault(); e.returnValue = ''; } });

  function start() {
    $('#login').hidden = true; $('#app').hidden = false;
    applyPerms();
    if (can('tai-khoan')) loadAccounts();
    Promise.all([getJson('content.json', {}), getJson('tin-tuc.json', []), getJson('don-vi.json', [])]).then(function (r) {
      S.content = Object.assign(clone(CONTENT_DEFAULTS), r[0] || {});
      S.content.lienHe = Object.assign(clone(CONTENT_DEFAULTS.lienHe), S.content.lienHe || {});
      S.content.thongBao = Object.assign(clone(CONTENT_DEFAULTS.thongBao), S.content.thongBao || {});
      S.content.taiTro = Object.assign(clone(CONTENT_DEFAULTS.taiTro), S.content.taiTro || {});
      S.news = Array.isArray(r[1]) ? r[1] : [];
      S.units = Array.isArray(r[2]) ? r[2] : [];
      renderUnits(); renderNews(); renderContent();
      if (can('dang-ky')) { loadRegs(); loadVc(); }
    });
  }

  // ---------- Đăng ký thi Vegan Chef ----------
  var VC = { items: [] };
  var VC_BANG = { 'gia-dinh': 'Gia đình', 'chuyen-nghiep': 'Chuyên nghiệp' };
  var VC_ST = { 'moi': 'Mới', 'da-lien-he': 'Đã liên hệ', 'xac-nhan': 'Đã xác nhận', 'huy': 'Hủy' };
  function loadVc() {
    return api('veganchef-list').then(function (d) {
      VC.items = (d.items || []).slice().sort(function (a, b) { return String(b.thoiGian).localeCompare(String(a.thoiGian)); });
      renderVc();
    }).catch(function (err) { toast(err.message, true); });
  }
  function vcFiltered() {
    var q = ($('#vc-q').value || '').toLowerCase().trim(), bg = $('#vc-bang').value, st = $('#vc-status').value;
    return VC.items.filter(function (x) {
      if (bg && x.bang !== bg) return false;
      if (st && x.trangThai !== st) return false;
      return !q || [x.ma, x.tenDoi, x.doiTruong, x.dienThoai, x.monAn, x.email, (x.thanhVien || []).map(function (m) { return m.ten; }).join(' ')].join(' ').toLowerCase().indexOf(q) >= 0;
    });
  }
  function renderVc() {
    var fresh = VC.items.filter(function (x) { return x.trangThai === 'moi'; }).length;
    $('#badge-vc').hidden = !fresh; $('#badge-vc').textContent = fresh;
    var n = function (b) { return VC.items.filter(function (x) { return x.bang === b && x.trangThai !== 'huy'; }).length; };
    $('#vc-kpis').innerHTML = [['Tổng phiếu', VC.items.length, ''], ['Bảng Gia đình', n('gia-dinh'), ''], ['Bảng Chuyên nghiệp', n('chuyen-nghiep'), ''],
      ['Chưa xử lý', fresh, fresh ? 'warn' : ''], ['Đã xác nhận', VC.items.filter(function (x) { return x.trangThai === 'xac-nhan'; }).length, '']].map(function (k) {
      return '<div class="kpi ' + k[2] + '"><b>' + k[1] + '</b><span>' + esc(k[0]) + '</span></div>';
    }).join('');
    var rows = vcFiltered();
    $('#vc-table tbody').innerHTML = rows.length ? rows.map(function (x) {
      var addr = [x.diaChi, x.quanHuyen, x.tinhThanh].filter(Boolean).join(', '), v2 = x.v === 2;
      var gf = v2 ? '<small class="muted-note">Mẫu theo Quy chế mới</small>' :
        (x.googleForm === 'ok' ? '<small class="gf-ok">✓ Đã sang Google Form</small>' : '<small class="gf-bad" title="' + esc(x.googleForm || 'Chưa gửi') + '">⚠ Chưa sang Google Form</small>');
      var members = v2 ? '<ol class="vc-mem">' + (x.thanhVien || []).map(function (m) {
        return '<li><b>' + esc(m.ten) + '</b> (' + esc(m.namSinh) + ') · ' + esc(m.vaiTro) + '<br><small>' + esc(m.ngheNghiep) + '</small>' +
          (m.diUng ? '<br><small class="gf-bad">Dị ứng: ' + esc(m.diUng) + '</small>' : '') + '</li>';
      }).join('') + '</ol>' : esc(x.soThanhVien) + (x.doTuoi ? '<br><small>' + esc(x.doTuoi) + '</small>' : '');
      var dish = function (m, lbl) {
        m = m || {};
        return '<div class="vc-dish">' + (m.anh ? '<img class="vc-thumb" data-vc-img="' + esc(m.anh) + '" alt="Ảnh ' + esc(lbl) + '">' : '') +
          '<div><small>' + esc(lbl) + '</small><br><b>' + esc(m.ten) + '</b><br><small>' + esc(m.thanhPhan) + '</small><br><small><i>' + esc(m.yTuong) + '</i></small></div></div>';
      };
      var mon = v2 ? dish(x.monChinh, 'Món chính') + dish(x.monTrangMieng, 'Món tráng miệng/khai vị') + '<small><b>Thiết bị điện:</b> ' + esc(x.thietBi) + '</small>'
        : '<b>' + esc(x.monAn) + '</b><br><small>' + esc(x.yTuong) + '</small>';
      return '<tr class="' + (x.trangThai === 'huy' ? 'muted' : '') + '">' +
        '<td class="nowrap"><b>' + esc(x.ma) + '</b><br><small>' + esc(VC_BANG[x.bang] || x.bang) + '</small><br><small>' + esc(fmtTime(x.thoiGian)) + '</small><br>' + gf + '</td>' +
        '<td><b>' + esc(x.tenDoi) + '</b>' + (x.loaiHinh ? '<br><small>' + esc(x.loaiHinh) + '</small>' : '') + (addr ? '<br><small>' + esc(addr) + '</small>' : '') + '</td>' +
        '<td>' + esc(x.doiTruong) + (x.namSinh ? ' (' + esc(x.namSinh) + ')' : '') + '<br><a href="tel:' + esc(x.dienThoai) + '">' + esc(x.dienThoai) + '</a>' +
          (x.email ? '<br><a href="mailto:' + esc(x.email) + '">' + esc(x.email) + '</a>' : '') + (x.ngheNghiep ? '<br><small>' + esc(x.ngheNghiep) + '</small>' : '') + '</td>' +
        '<td>' + members + '</td>' +
        '<td class="msg">' + mon + '</td>' +
        '<td><select data-vc-st="' + esc(x.id) + '">' + Object.keys(VC_ST).map(function (k) { return '<option value="' + k + '"' + (x.trangThai === k ? ' selected' : '') + '>' + VC_ST[k] + '</option>'; }).join('') + '</select></td>' +
        '<td><input data-vc-note="' + esc(x.id) + '" value="' + esc(x.ghiChu || '') + '" placeholder="Ghi chú…"></td>' +
        '<td class="row-actions"><button class="btn btn-danger" data-vc-del="' + esc(x.id) + '">Xóa</button></td></tr>';
    }).join('') : '<tr><td colspan="8" class="empty">Chưa có phiếu đăng ký nào.</td></tr>';
    Array.prototype.forEach.call(document.querySelectorAll('#vc-table [data-vc-img]'), loadVcImg);
  }
  var VC_IMG = {};
  function loadVcImg(img) {
    var f = img.dataset.vcImg;
    if (VC_IMG[f]) { img.src = VC_IMG[f]; return; }
    fetch('api.php?' + new URLSearchParams({ action: 'veganchef-anh', f: f }), { headers: { 'X-Admin-Key': S.key || '' } })
      .then(function (r) { if (!r.ok) throw 0; return r.blob(); })
      .then(function (b) { VC_IMG[f] = URL.createObjectURL(b); img.src = VC_IMG[f]; })
      .catch(function () { img.alt = 'Không tải được ảnh'; });
  }
  $('#vc-table').addEventListener('click', function (e) {
    var im = e.target.closest('[data-vc-img]');
    if (im && im.src) window.open(im.src, '_blank');
  });
  function vcUpdate(body, msg) {
    return api('veganchef-update', { method: 'POST', type: 'application/json', body: JSON.stringify(body) })
      .then(function () { if (msg) toast(msg); }).catch(function (err) { toast(err.message, true); });
  }
  ['#vc-q', '#vc-bang', '#vc-status'].forEach(function (s) { $(s).addEventListener('input', renderVc); });
  $('#vc-reload').addEventListener('click', loadVc);
  $('#vc-resend').addEventListener('click', function () {
    var ids = VC.items.filter(function (x) { return x.v !== 2 && x.googleForm !== 'ok'; }).map(function (x) { return x.id; });
    if (!ids.length) { toast('Không còn phiếu mẫu cũ nào cần gửi sang Google Form (phiếu theo Quy chế mới chỉ lưu trên website).'); return; }
    var btn = this; btn.disabled = true;
    api('veganchef-resend', { method: 'POST', type: 'application/json', body: JSON.stringify({ ids: ids }) }).then(function (d) {
      var r = d.ketQua || {}, ok = Object.keys(r).filter(function (k) { return r[k] === 'ok'; }).length, fail = Object.keys(r).length - ok;
      var firstErr = Object.keys(r).map(function (k) { return r[k]; }).filter(function (v) { return v !== 'ok'; })[0];
      toast('Đã gửi ' + ok + ' phiếu sang Google Form' + (fail ? '; ' + fail + ' phiếu lỗi: ' + String(firstErr).replace(/^loi: /, '') : '.'), !!fail);
      return loadVc();
    }).catch(function (err) { toast(err.message, true); }).then(function () { btn.disabled = false; });
  });
  $('#vc-table').addEventListener('change', function (e) {
    var st = e.target.closest('[data-vc-st]'), nt = e.target.closest('[data-vc-note]');
    if (st) vcUpdate({ id: st.dataset.vcSt, trangThai: st.value }, 'Đã cập nhật trạng thái.').then(loadVc);
    if (nt) vcUpdate({ id: nt.dataset.vcNote, ghiChu: nt.value }, 'Đã lưu ghi chú.');
  });
  $('#vc-table').addEventListener('click', function (e) {
    var b = e.target.closest('[data-vc-del]');
    if (b && confirm('Xóa hẳn phiếu đăng ký này?')) vcUpdate({ id: b.dataset.vcDel, xoa: true }, 'Đã xóa phiếu.').then(loadVc);
  });
  $('#vc-export').addEventListener('click', function () {
    var CK = { 'the-le': 'Đồng ý thể lệ', 'quy-che': 'Đồng ý Quy chế', 'nguyen-lieu': 'Cam kết nguyên liệu chay', 'hinh-anh': 'Đồng ý dùng hình ảnh' };
    var tvText = function (x) {
      return (x.thanhVien || []).map(function (m, i) { return (i + 1) + '. ' + m.ten + ' (' + m.namSinh + ') – ' + m.vaiTro + ' – ' + m.ngheNghiep + (m.diUng ? ' – Dị ứng: ' + m.diUng : ''); }).join('\n');
    };
    var mm = function (m, k) { return (m || {})[k] || ''; };
    var rows = [['Mã', 'Bảng', 'Thời gian', 'Tên đội/đơn vị', 'Trưởng đội', 'Điện thoại', 'Email', 'Số thành viên', 'Danh sách thành viên (năm sinh – vai trò – nghề nghiệp – dị ứng)',
      'Món chính', 'Thành phần món chính', 'Ý tưởng món chính', 'Ảnh món chính', 'Món tráng miệng/khai vị', 'Thành phần món tráng miệng/khai vị', 'Ý tưởng món tráng miệng/khai vị', 'Ảnh món tráng miệng/khai vị',
      'Thiết bị điện & công suất', 'Cam kết', 'Trạng thái', 'Ghi chú', 'Phiếu mẫu cũ: Loại hình', 'Năm sinh', 'Nghề nghiệp', 'Độ tuổi', 'Địa chỉ', 'Món dự thi', 'Ý tưởng']]
      .concat(vcFiltered().map(function (x) {
        var v2 = x.v === 2;
        return [x.ma, VC_BANG[x.bang], fmtTime(x.thoiGian), x.tenDoi, x.doiTruong, x.dienThoai, x.email, x.soThanhVien, tvText(x),
          mm(x.monChinh, 'ten'), mm(x.monChinh, 'thanhPhan'), mm(x.monChinh, 'yTuong'), mm(x.monChinh, 'anh') ? 'Có' : '',
          mm(x.monTrangMieng, 'ten'), mm(x.monTrangMieng, 'thanhPhan'), mm(x.monTrangMieng, 'yTuong'), mm(x.monTrangMieng, 'anh') ? 'Có' : '',
          x.thietBi || '', (x.camKet || []).map(function (k) { return CK[k] || k; }).join('; '), VC_ST[x.trangThai] || x.trangThai, x.ghiChu,
          v2 ? '' : x.loaiHinh, v2 ? '' : x.namSinh, v2 ? '' : x.ngheNghiep, v2 ? '' : x.doTuoi,
          v2 ? '' : [x.diaChi, x.quanHuyen, x.tinhThanh].filter(Boolean).join(', '), v2 ? '' : x.monAn, v2 ? '' : x.yTuong];
      }));
    writeXlsx(rows, 'Vegan Chef', 'dang-ky-vegan-chef-tet-chay-an-lac.xlsx', [8, 14, 16, 26, 22, 13, 24, 8, 60, 24, 36, 44, 8, 24, 36, 44, 8, 36, 30, 12, 24, 16, 8, 18, 14, 30, 30, 40]);
  });

  // ---------- Check-in & quay số ----------
  var CI = { ngay: null, items: [], days: {}, rolling: false };
  function pad3(n) { return n > 999 ? String(n) : ('00' + n).slice(-3); }
  function dayLabel(d) { var p = String(d).split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  function loadCheckins(day) {
    return api('checkins', { query: day ? { ngay: day } : {} }).then(function (d) {
      CI.ngay = d.ngay; CI.items = d.items || []; CI.days = d.days || {};
      var days = Object.keys(CI.days); if (days.indexOf(d.homNay) < 0) days.push(d.homNay); if (days.indexOf(d.ngay) < 0) days.push(d.ngay);
      days.sort();
      $('#ci-day').innerHTML = days.map(function (x) {
        return '<option value="' + esc(x) + '"' + (x === d.ngay ? ' selected' : '') + '>Ngày ' + esc(dayLabel(x)) + (x === d.homNay ? ' (hôm nay)' : '') + ' · ' + (CI.days[x] || 0) + ' lượt</option>';
      }).join('');
      renderCheckins();
    }).catch(function (err) { toast(err.message, true); });
  }
  function renderCheckins() {
    var win = CI.items.filter(function (c) { return c.trung; });
    var left = CI.items.length - win.length;
    $('#ci-kpis').innerHTML = [['Lượt check-in', CI.items.length, ''], ['Đã trúng thưởng', win.length, ''], ['Còn trong vòng quay', left, left ? '' : 'warn'],
      ['Đã trao quà', win.filter(function (c) { return c.daNhan; }).length, '']].map(function (k) {
      return '<div class="kpi ' + k[2] + '"><b>' + k[1] + '</b><span>' + esc(k[0]) + '</span></div>';
    }).join('');
    $('#ci-winners tbody').innerHTML = win.length ? win.sort(function (a, b) { return String(a.trung.luc).localeCompare(String(b.trung.luc)); }).map(function (c) {
      return '<tr><td><b>' + pad3(c.so) + '</b></td><td>' + esc(c.ten) + '</td><td class="nowrap"><a href="tel:' + esc(c.sdt) + '">' + esc(c.sdt) + '</a></td><td>' + esc(c.trung.giai) + '</td>' +
        '<td><label class="chk"><input type="checkbox" data-ci-given="' + esc(c.id) + '"' + (c.daNhan ? ' checked' : '') + '> Đã trao</label></td>' +
        '<td class="row-actions"><button class="btn btn-danger" data-ci-unwin="' + esc(c.id) + '">Hủy kết quả</button></td></tr>';
    }).join('') : '<tr><td colspan="6" class="empty">Chưa quay số nào trong ngày này.</td></tr>';
    var q = ($('#ci-q').value || '').toLowerCase().trim();
    var rows = CI.items.slice().sort(function (a, b) { return b.so - a.so; }).filter(function (c) {
      return !q || (pad3(c.so) + ' ' + c.ten + ' ' + c.sdt).toLowerCase().indexOf(q) >= 0;
    });
    $('#ci-table tbody').innerHTML = rows.length ? rows.map(function (c) {
      return '<tr class="' + (c.trung ? 'ci-win' : '') + '"><td><b>' + pad3(c.so) + '</b></td><td>' + esc(c.ten) + '</td><td class="nowrap">' + esc(c.sdt) + '</td><td class="nowrap">' + esc(fmtTime(c.thoiGian).split(' ').pop()) + '</td>' +
        '<td>' + (c.trung ? '🎁 ' + esc(c.trung.giai) : 'Chờ quay') + '</td><td class="row-actions"><button class="btn btn-danger" data-ci-del="' + esc(c.id) + '">Xóa</button></td></tr>';
    }).join('') : '<tr><td colspan="6" class="empty">Chưa có lượt check-in.</td></tr>';
  }
  function ciUpdate(body, msg) {
    return api('checkin-update', { method: 'POST', type: 'application/json', body: JSON.stringify(body) })
      .then(function () { if (msg) toast(msg); return loadCheckins(CI.ngay); }).catch(function (err) { toast(err.message, true); });
  }
  function drawOnce() {
    if (CI.rolling) return;
    var pool = CI.items.filter(function (c) { return !c.trung; });
    if (!pool.length) { toast('Không còn số nào để quay trong ngày này.', true); return; }
    CI.rolling = true;
    var num = $('#ci-num'), who = $('#ci-who'), giai = $('#ci-prize').value.trim() || 'Giải may mắn';
    $('#ci-stage-title').textContent = 'Tết Chay An Lạc · ' + giai;
    $('#ci-draw2').hidden = true; who.textContent = 'Đang quay…'; num.className = 'draw-num rolling';
    var max = CI.items.reduce(function (m, c) { return Math.max(m, c.so); }, 1);
    var spin = setInterval(function () { num.textContent = pad3(pool[Math.floor(Math.random() * pool.length)].so || Math.ceil(Math.random() * max)); }, 70);
    var started = Date.now();
    api('checkin-draw', { method: 'POST', type: 'application/json', body: JSON.stringify({ ngay: CI.ngay, giai: giai }) }).then(function (d) {
      setTimeout(function () {
        clearInterval(spin);
        var w = d.winner;
        num.textContent = pad3(w.so); num.className = 'draw-num win';
        var phone = String(w.sdt); who.textContent = '🎉 ' + w.ten + ' · ' + phone.slice(0, 4) + '***' + phone.slice(-3);
        $('#ci-draw2').hidden = false; CI.rolling = false;
        loadCheckins(CI.ngay);
      }, Math.max(0, 3000 - (Date.now() - started)));
    }).catch(function (err) { clearInterval(spin); CI.rolling = false; num.className = 'draw-num'; num.textContent = '---'; who.textContent = ''; toast(err.message, true); });
  }
  $('#ci-draw').addEventListener('click', drawOnce);
  $('#ci-draw2').addEventListener('click', drawOnce);
  $('#ci-full').addEventListener('click', function () {
    var st = $('#ci-stage');
    if (document.fullscreenElement) document.exitFullscreen(); else if (st.requestFullscreen) st.requestFullscreen();
  });
  $('#ci-day').addEventListener('change', function () { loadCheckins(this.value); });
  $('#ci-reload').addEventListener('click', function () { loadCheckins(CI.ngay); });
  $('#ci-q').addEventListener('input', renderCheckins);
  $('#ci-winners').addEventListener('change', function (e) {
    var cb = e.target.closest('[data-ci-given]'); if (cb) ciUpdate({ id: cb.dataset.ciGiven, daNhan: cb.checked }, cb.checked ? 'Đã đánh dấu trao quà.' : 'Đã bỏ đánh dấu.');
  });
  $('#ci-winners').addEventListener('click', function (e) {
    var b = e.target.closest('[data-ci-unwin]');
    if (b && confirm('Hủy kết quả trúng thưởng của số này? Số sẽ quay lại vòng quay.')) ciUpdate({ id: b.dataset.ciUnwin, huyTrung: true }, 'Đã hủy kết quả.');
  });
  $('#ci-table').addEventListener('click', function (e) {
    var b = e.target.closest('[data-ci-del]');
    if (b && confirm('Xóa lượt check-in này (ví dụ đăng ký giả)? Số thứ tự sẽ không được cấp lại.')) ciUpdate({ id: b.dataset.ciDel, xoa: true }, 'Đã xóa.');
  });
  $('#ci-export').addEventListener('click', function () {
    var rows = [['Số', 'Họ tên', 'Điện thoại', 'Thời gian', 'Giải', 'Đã trao quà']].concat(CI.items.slice().sort(function (a, b) { return a.so - b.so; }).map(function (c) {
      return [pad3(c.so), c.ten, c.sdt, fmtTime(c.thoiGian), c.trung ? c.trung.giai : '', c.daNhan ? 'Có' : ''];
    }));
    writeXlsx(rows, 'Check-in', 'checkin-tet-chay-an-lac-' + CI.ngay + '.xlsx', [6, 24, 14, 18, 20, 12]);
  });

  // ---------- Tài khoản quản trị ----------
  var ACC = { list: [], names: {}, editing: null };
  function loadAccounts() {
    return api('users').then(function (d) { ACC.list = d.items || []; ACC.names = d.permNames || {}; renderAccounts(); })
      .catch(function (err) { toast(err.message, true); });
  }
  function accForm(x) {
    ACC.editing = x ? x.u : null;
    $('#acc-title').textContent = x ? 'Sửa tài khoản ' + x.u : 'Thêm tài khoản';
    $('#acc-submit').textContent = x ? 'Lưu thay đổi' : 'Thêm tài khoản';
    $('#acc-cancel').hidden = !x;
    $('#acc-u').value = x ? x.u : ''; $('#acc-u').disabled = !!x;
    $('#acc-name').value = x ? x.name : '';
    $('#acc-pw').value = '';
    $('#acc-pw-hint').textContent = x ? '(để trống nếu giữ nguyên)' : '(ít nhất 8 ký tự)';
    $('#acc-active').checked = x ? x.active : true;
    var box = $('#acc-perms'); box.innerHTML = '';
    Object.keys(ACC.names).forEach(function (k) {
      var on = x ? x.perms.indexOf(k) >= 0 : false;
      box.insertAdjacentHTML('beforeend', '<label class="chk"><input type="checkbox" value="' + esc(k) + '"' + (on ? ' checked' : '') + '> ' + esc(ACC.names[k]) + '</label>');
    });
  }
  function renderAccounts() {
    var tb = $('#acc-table tbody');
    if (!ACC.list.length) tb.innerHTML = '<tr><td colspan="5" class="empty">Chưa có tài khoản phụ nào. Thêm tài khoản ở trên.</td></tr>';
    else tb.innerHTML = ACC.list.map(function (x) {
      return '<tr class="' + (x.active ? '' : 'muted') + '"><td class="nowrap"><b>' + esc(x.u) + '</b></td><td>' + esc(x.name) + '</td>' +
        '<td><div class="perm-tags">' + (x.perms.length ? x.perms.map(function (p) { return '<span>' + esc(ACC.names[p] || p) + '</span>'; }).join('') : '<i>Chưa có quyền</i>') + '</div></td>' +
        '<td class="nowrap">' + (x.active ? 'Đang hoạt động' : 'Đã khóa') + '</td>' +
        '<td class="row-actions"><button class="btn" data-acc-edit="' + esc(x.u) + '">Sửa</button> <button class="btn btn-danger" data-acc-del="' + esc(x.u) + '">Xóa</button></td></tr>';
    }).join('');
    if (!ACC.editing) accForm(null);
  }
  $('#acc-table').addEventListener('click', function (e) {
    var ed = e.target.closest('[data-acc-edit]'), del = e.target.closest('[data-acc-del]');
    if (ed) { accForm(ACC.list.filter(function (x) { return x.u === ed.dataset.accEdit; })[0]); $('#acc-form').scrollIntoView({ behavior: 'smooth' }); }
    if (del) {
      if (!confirm('Xóa hẳn tài khoản "' + del.dataset.accDel + '"? Người này sẽ bị đăng xuất ngay.')) return;
      api('user-delete', { method: 'POST', type: 'application/json', body: JSON.stringify({ u: del.dataset.accDel }) })
        .then(function () { toast('Đã xóa tài khoản.'); ACC.editing = null; loadAccounts(); }).catch(function (err) { toast(err.message, true); });
    }
  });
  $('#acc-cancel').addEventListener('click', function () { accForm(null); });
  $('#acc-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var body = {
      u: $('#acc-u').value.trim().toLowerCase(), name: $('#acc-name').value.trim(), password: $('#acc-pw').value,
      active: $('#acc-active').checked, isNew: !ACC.editing,
      perms: $$('#acc-perms input:checked').map(function (i) { return i.value; })
    };
    api('user-save', { method: 'POST', type: 'application/json', body: JSON.stringify(body) })
      .then(function () { toast(ACC.editing ? 'Đã lưu tài khoản.' : 'Đã thêm tài khoản.'); ACC.editing = null; loadAccounts(); })
      .catch(function (err) { toast(err.message, true); });
  });

  // ---------- Điều hướng ----------
  $('#side-nav').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-view]');
    if (!b) return;
    $$('#side-nav button').forEach(function (x) { x.classList.toggle('active', x === b); });
    $$('.view').forEach(function (v) { v.hidden = v.id !== 'view-' + b.dataset.view; });
    if ((b.dataset.view === 'tong-quan' || b.dataset.view === 'dang-ky') && can('dang-ky')) loadRegs();
    if (b.dataset.view === 'tai-khoan') loadAccounts();
    if (b.dataset.view === 'checkin') loadCheckins(CI.ngay);
    if (b.dataset.view === 'vegan-chef') loadVc();
    window.scrollTo(0, 0);
  });

  // ---------- Đăng ký ----------
  Object.keys(INTERESTS).forEach(function (k) { $('#regs-interest').insertAdjacentHTML('beforeend', '<option value="' + k + '">' + esc(INTERESTS[k]) + '</option>'); });
  Object.keys(STATUSES).forEach(function (k) { $('#regs-status').insertAdjacentHTML('beforeend', '<option value="' + k + '">' + esc(STATUSES[k]) + '</option>'); });

  function loadRegs() {
    return api('registrations').then(function (d) {
      S.regs = (d.items || []).slice().sort(function (a, b) { return String(b.thoiGian).localeCompare(String(a.thoiGian)); });
      renderRegs(); renderDashboard();
    }).catch(function (err) { toast(err.message, true); });
  }
  function filteredRegs() {
    var q = key($('#regs-q').value), it = $('#regs-interest').value, st = $('#regs-status').value;
    return S.regs.filter(function (r) {
      if (it && r.quanTam !== it) return false;
      if (st && r.trangThai !== st) return false;
      if (q && key([r.hoTen, r.dienThoai, r.email, r.loiNhan, r.ghiChu].join(' ')).indexOf(q) < 0) return false;
      return true;
    });
  }
  function renderRegs() {
    var list = filteredRegs();
    $('#regs-count').textContent = list.length + ' / ' + S.regs.length + ' đăng ký';
    var body = $('#regs-table tbody');
    if (!list.length) { body.innerHTML = '<tr><td colspan="8" class="empty">Chưa có đăng ký nào phù hợp.</td></tr>'; return; }
    body.innerHTML = list.map(function (r) {
      var opts = Object.keys(STATUSES).map(function (k) { return '<option value="' + k + '"' + (r.trangThai === k ? ' selected' : '') + '>' + STATUSES[k] + '</option>'; }).join('');
      return '<tr data-id="' + esc(r.id) + '">' +
        '<td class="nowrap">' + fmtTime(r.thoiGian) + '</td>' +
        '<td><b>' + esc(r.hoTen) + '</b></td>' +
        '<td class="nowrap"><a href="tel:' + esc(String(r.dienThoai).replace(/[^0-9+]/g, '')) + '">' + esc(r.dienThoai) + '</a>' +
          (r.email ? '<br><a href="mailto:' + esc(r.email) + '">' + esc(r.email) + '</a>' : '') + '</td>' +
        '<td>' + esc(INTERESTS[r.quanTam] || r.quanTam) + '</td>' +
        '<td class="msg">' + esc(r.loiNhan) + '</td>' +
        '<td><select data-act="status">' + opts + '</select></td>' +
        '<td><input data-act="note" value="' + esc(r.ghiChu) + '" placeholder="Ghi chú…"></td>' +
        '<td class="row-actions"><button class="icon-btn del" data-act="del-reg" title="Xóa">Xóa</button></td></tr>';
    }).join('');
  }
  ['#regs-q', '#regs-interest', '#regs-status'].forEach(function (s) { $(s).addEventListener('input', renderRegs); });
  $('#regs-reload').addEventListener('click', function () { loadRegs().then(function () { toast('Đã tải lại danh sách.'); }); });
  function regById(id) { return S.regs.find(function (r) { return r.id === id; }); }
  $('#regs-table').addEventListener('change', function (e) {
    var tr = e.target.closest('tr[data-id]'); if (!tr) return;
    var r = regById(tr.dataset.id), payload = { id: r.id };
    if (e.target.dataset.act === 'status') payload.trangThai = e.target.value;
    else if (e.target.dataset.act === 'note') payload.ghiChu = e.target.value;
    else return;
    api('registration-update', { method: 'POST', type: 'application/json', body: JSON.stringify(payload) })
      .then(function () { Object.assign(r, payload); renderDashboard(); toast('Đã cập nhật.'); })
      .catch(function (err) { toast(err.message, true); });
  });
  $('#regs-table').addEventListener('click', function (e) {
    if (e.target.dataset.act !== 'del-reg') return;
    var r = regById(e.target.closest('tr').dataset.id);
    if (!confirm('Xóa đăng ký của "' + r.hoTen + '"? Không thể hoàn tác.')) return;
    api('registration-update', { method: 'POST', type: 'application/json', body: JSON.stringify({ id: r.id, xoa: true }) })
      .then(function () { S.regs = S.regs.filter(function (x) { return x !== r; }); renderRegs(); renderDashboard(); toast('Đã xóa.'); })
      .catch(function (err) { toast(err.message, true); });
  });
  $('#regs-export').addEventListener('click', function () {
    var rows = [['Thời gian', 'Họ tên', 'Điện thoại', 'Email', 'Nhu cầu', 'Lời nhắn', 'Trạng thái', 'Ghi chú']].concat(filteredRegs().map(function (r) {
      return [fmtTime(r.thoiGian), r.hoTen, r.dienThoai, r.email, INTERESTS[r.quanTam] || r.quanTam, r.loiNhan, STATUSES[r.trangThai] || r.trangThai, r.ghiChu];
    }));
    writeXlsx(rows, 'Đăng ký', 'dang-ky-tet-chay-an-lac-hoa-binh-xanh.xlsx', [18, 24, 14, 26, 22, 40, 12, 30]);
  });

  // ---------- Tổng quan ----------
  function renderDashboard() {
    var fresh = S.regs.filter(function (r) { return r.trangThai === 'moi'; }).length;
    var badge = $('#badge-new'); badge.hidden = !fresh; badge.textContent = fresh;
    var kp = [
      ['Tổng đăng ký', S.regs.length, ''], ['Đăng ký mới chưa xử lý', fresh, fresh ? 'warn' : ''],
      ['Đơn vị tham gia', S.units.length, ''], ['Đơn vị chưa có logo', S.units.filter(function (u) { return !u.logo && !S.pendingImg.units[u.id]; }).length, ''],
      ['Tin tức đã đăng', S.news.filter(function (n) { return !n.an; }).length, '']
    ];
    $('#kpis').innerHTML = kp.map(function (k) { return '<div class="kpi ' + k[2] + '"><b>' + k[1] + '</b><span>' + esc(k[0]) + '</span></div>'; }).join('');
    var counts = {}; S.regs.forEach(function (r) { counts[r.quanTam] = (counts[r.quanTam] || 0) + 1; });
    var max = Math.max.apply(null, [1].concat(Object.keys(counts).map(function (k) { return counts[k]; })));
    $('#kpi-interest').innerHTML = Object.keys(INTERESTS).map(function (k) {
      var n = counts[k] || 0;
      return '<div class="ibar"><span>' + esc(INTERESTS[k]) + '</span><i style="width:' + (n / max * 100) + '%"></i><b>' + n + '</b></div>';
    }).join('');
    var latest = S.regs.slice(0, 5);
    $('#latest-regs').innerHTML = latest.length ? '<div class="table-wrap"><table class="table"><tbody>' + latest.map(function (r) {
      return '<tr><td class="nowrap">' + fmtTime(r.thoiGian) + '</td><td><b>' + esc(r.hoTen) + '</b></td><td>' + esc(INTERESTS[r.quanTam] || r.quanTam) + '</td><td><span class="st st-' + esc(r.trangThai) + '">' + esc(STATUSES[r.trangThai] || r.trangThai) + '</span></td></tr>';
    }).join('') + '</tbody></table></div>' : '<p class="hint">Chưa có đăng ký nào.</p>';
  }

  // ---------- Excel ----------
  function writeXlsx(rows, sheet, filename, widths) {
    if (!window.XLSX) { toast('Chưa tải được thư viện Excel, kiểm tra kết nối mạng.', true); return; }
    var ws = XLSX.utils.aoa_to_sheet(rows);
    if (widths) ws['!cols'] = widths.map(function (w) { return { wch: w }; });
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheet);
    XLSX.writeFile(wb, filename);
  }
  function readSheet(file) {
    if (!window.XLSX) return Promise.reject(new Error('Chưa tải được thư viện Excel, kiểm tra kết nối mạng.'));
    var isCsv = /\.csv$/i.test(file.name);
    return (isCsv ? file.text() : file.arrayBuffer()).then(function (data) {
      var wb = XLSX.read(data, { type: isCsv ? 'string' : 'array' });
      return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false });
    });
  }

  // ---------- Đơn vị tham gia ----------
  function splitList(v) {
    if (Array.isArray(v)) return v.map(function (s) { return String(s).trim(); }).filter(Boolean);
    return String(v || '').split(/[;\n|]+/).map(function (s) { return s.trim(); }).filter(Boolean);
  }
  function normWeb(v) {
    v = String(v || '').trim();
    if (v && !/^https?:\/\//i.test(v)) v = 'https://' + v;
    return v;
  }
  function unitLogo(u) { return S.preview[u.id] || u.logo || ''; }
  function filteredUnits() {
    var q = key($('#units-q').value), ind = $('#units-industry').value, noLogo = $('#units-nologo').checked;
    return S.units.filter(function (u) {
      if (ind && u.nganh !== ind) return false;
      if (noLogo && unitLogo(u)) return false;
      if (q && key([u.ten, u.nganh, (u.sanPham || []).join(' '), u.khu, u.nguoiLienHe].join(' ')).indexOf(q) < 0) return false;
      return true;
    });
  }
  function renderUnits() {
    var inds = Array.from(new Set(S.units.map(function (u) { return u.nganh; }).filter(Boolean))).sort(function (a, b) { return a.localeCompare(b, 'vi'); });
    var sel = $('#units-industry'), cur = sel.value;
    sel.innerHTML = '<option value="">Mọi ngành nghề</option>' + inds.map(function (i) { return '<option' + (i === cur ? ' selected' : '') + '>' + esc(i) + '</option>'; }).join('');
    $('#industry-list').innerHTML = inds.map(function (i) { return '<option value="' + esc(i) + '">'; }).join('');
    var list = filteredUnits();
    $('#units-count').textContent = list.length + ' / ' + S.units.length + ' đơn vị';
    var body = $('#units-table tbody');
    if (!list.length) {
      body.innerHTML = '<tr><td colspan="8" class="empty">' + (S.units.length ? 'Không có đơn vị phù hợp bộ lọc.' : 'Chưa có đơn vị nào. Hãy nhập từ Excel hoặc bấm “+ Thêm đơn vị”.') + '</td></tr>';
    } else {
      body.innerHTML = list.map(function (u) {
        var logo = unitLogo(u);
        var thumb = logo ? '<div class="thumb' + (S.pendingImg.units[u.id] ? ' pending' : '') + '" style="background-image:url(&quot;' + esc(logo) + '&quot;)"></div>'
                         : '<div class="thumb" title="Chưa có logo">' + esc((u.ten || '?').trim().charAt(0).toUpperCase()) + '</div>';
        return '<tr data-id="' + esc(u.id) + '"' + (u.an ? ' class="muted"' : '') + '>' +
          '<td>' + thumb + '</td>' +
          '<td><b>' + esc(u.ten) + '</b>' + (u.diaChi ? '<br><small>' + esc(u.diaChi) + '</small>' : '') + '</td>' +
          '<td>' + esc(u.nganh) + '</td>' +
          '<td><div class="tags">' + (u.sanPham || []).slice(0, 4).map(function (p) { return '<span class="tag">' + esc(p) + '</span>'; }).join('') + ((u.sanPham || []).length > 4 ? '<span class="tag">+' + (u.sanPham.length - 4) + '</span>' : '') + '</div></td>' +
          '<td class="nowrap">' + esc(u.nguoiLienHe) + (u.dienThoai ? '<br>' + esc(u.dienThoai) : '') + (u.email ? '<br><small>' + esc(u.email) + '</small>' : '') + '</td>' +
          '<td>' + esc(u.khu) + '</td>' +
          '<td>' + (u.an ? 'Ẩn' : '✓') + '</td>' +
          '<td class="row-actions"><button class="icon-btn" data-act="edit">Sửa</button><button class="icon-btn del" data-act="del">Xóa</button></td></tr>';
      }).join('');
    }
    renderDashboard();
  }
  ['#units-q', '#units-industry', '#units-nologo'].forEach(function (s) { $(s).addEventListener('input', renderUnits); });

  function cleanUnit(raw) {
    var u = {};
    UNIT_COLUMNS.forEach(function (c) { u[c[0]] = c[0] === 'sanPham' ? splitList(raw.sanPham) : String(raw[c[0]] == null ? '' : raw[c[0]]).trim(); });
    u.website = normWeb(u.website);
    return u;
  }
  function report(html, warn) {
    var el = $('#units-report');
    el.hidden = false; el.className = 'import-report' + (warn ? ' warn' : '');
    el.innerHTML = html + ' <button class="link" type="button" onclick="this.parentNode.hidden=true">Đóng</button>';
  }

  $('#units-template').addEventListener('click', function () {
    writeXlsx([
      UNIT_COLUMNS.map(function (c) { return c[1]; }),
      ['Hợp tác xã Mẫu (DÒNG VÍ DỤ – XÓA TRƯỚC KHI NHẬP)', 'Nông sản hữu cơ', 'Gạo lứt; Đậu phụ non; Tương bần', 'Giới thiệu 1–2 câu về đơn vị', 'Nguyễn Văn A', '0900000000', 'lienhe@vidu.vn', 'facebook.com/vidu', 'Hà Nội', 'Khu D', 'hop-tac-xa-mau.png']
    ], 'Đơn vị tham gia', 'mau-don-vi-tham-gia.xlsx', [34, 20, 36, 36, 18, 14, 24, 26, 22, 14, 24]);
  });

  $('#units-import').addEventListener('change', function (e) {
    var file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    readSheet(file).then(function (rows) {
      var added = 0, updated = 0, skipped = [];
      rows.forEach(function (row, i) {
        var raw = {};
        Object.keys(row).forEach(function (h) { var f = HEADER_ALIASES[key(h)]; if (f && raw[f] == null) raw[f] = row[h]; });
        var u = cleanUnit(raw);
        if (!u.ten) { if (Object.keys(row).some(function (k) { return String(row[k]).trim(); })) skipped.push('Dòng ' + (i + 2) + ': thiếu tên đơn vị'); return; }
        if (/dòng ví dụ/i.test(u.ten)) { skipped.push('Dòng ' + (i + 2) + ': dòng ví dụ'); return; }
        var exist = S.units.find(function (x) { return key(x.ten) === key(u.ten); });
        if (exist) {
          Object.keys(u).forEach(function (k) { if (k === 'sanPham' ? u[k].length : u[k]) exist[k] = u[k]; });
          updated++;
        } else {
          u.id = uniqueId(u.ten, S.units); u.logo = ''; u.an = false;
          S.units.push(u); added++;
        }
      });
      if (!added && !updated && !skipped.length) { report('Không tìm thấy dữ liệu. Kiểm tra dòng tiêu đề có cột <b>Tên đơn vị</b>.', true); return; }
      setDirty('units', true); renderUnits();
      report('Đã nhập: <b>' + added + '</b> đơn vị mới, cập nhật <b>' + updated + '</b> đơn vị. Bấm <b>Lưu &amp; xuất bản</b> để đưa lên website.' +
        (skipped.length ? '<ul>' + skipped.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>' : ''), skipped.length > 0);
    }).catch(function (err) { toast('Không đọc được file: ' + err.message, true); });
  });

  $('#units-logos').addEventListener('change', function (e) {
    var files = Array.prototype.slice.call(e.target.files); e.target.value = '';
    if (!files.length) return;
    var matched = [], unmatched = [];
    Promise.all(files.map(function (f) {
      var base = f.name.replace(/\.[^.]+$/, '');
      var u = S.units.find(function (x) { return x.logoFile && x.logoFile.toLowerCase() === f.name.toLowerCase(); }) ||
              S.units.find(function (x) { return x.logoFile && key(x.logoFile.replace(/\.[^.]+$/, '')) === key(base); }) ||
              S.units.find(function (x) { return key(x.ten) === key(base) || x.id === slug(base); });
      if (!u) { unmatched.push(f.name); return null; }
      return toWebp(f, 480).then(function (blob) {
        S.pendingImg.units[u.id] = blob; setPreview(u.id, blob); matched.push(f.name + ' → ' + u.ten);
      }).catch(function (err) { unmatched.push(f.name + ' (' + err.message + ')'); });
    })).then(function () {
      if (matched.length) setDirty('units', true);
      renderUnits();
      report('Đã ghép <b>' + matched.length + '</b> logo.' + (unmatched.length ? ' <b>' + unmatched.length + '</b> file không khớp đơn vị nào (đổi tên file trùng tên đơn vị, hoặc ghi vào cột “Tên file logo”):<ul>' +
        unmatched.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>' : ''), unmatched.length > 0);
    });
  });

  $('#units-add').addEventListener('click', function () { openUnit(null); });
  $('#units-table').addEventListener('click', function (e) {
    var act = e.target.dataset.act; if (!act) return;
    var u = S.units.find(function (x) { return x.id === e.target.closest('tr').dataset.id; });
    if (act === 'edit') openUnit(u);
    if (act === 'del' && confirm('Xóa đơn vị "' + u.ten + '"?')) {
      if (u.logo) S.removeFiles.units.push(fileNameOf(u.logo));
      delete S.pendingImg.units[u.id]; setPreview(u.id, null);
      S.units = S.units.filter(function (x) { return x !== u; });
      setDirty('units', true); renderUnits();
    }
  });
  $('#units-export').addEventListener('click', function () {
    writeXlsx([UNIT_COLUMNS.map(function (c) { return c[1]; })].concat(S.units.map(function (u) {
      return UNIT_COLUMNS.map(function (c) { return c[0] === 'sanPham' ? (u.sanPham || []).join('; ') : c[0] === 'logoFile' ? fileNameOf(u.logo) : (u[c[0]] || ''); });
    })), 'Đơn vị tham gia', 'don-vi-tham-gia-hoa-binh-xanh.xlsx', [34, 20, 36, 36, 18, 14, 24, 26, 22, 14, 24]);
  });

  // Hộp sửa đơn vị
  var unitDraft = null;
  function openUnit(u) {
    var f = $('#unit-form');
    unitDraft = { unit: u, blob: undefined, removeLogo: false };
    $('#unit-dlg-title').textContent = u ? 'Sửa đơn vị' : 'Thêm đơn vị';
    var v = u || {};
    ['ten', 'nganh', 'khu', 'moTa', 'nguoiLienHe', 'dienThoai', 'email', 'website', 'diaChi'].forEach(function (k) { f.elements[k].value = v[k] || ''; });
    f.elements.sanPham.value = (v.sanPham || []).join('\n');
    f.elements.an.checked = !!v.an;
    showUnitLogo(u ? unitLogo(u) : '');
    $('#unit-dlg').showModal();
  }
  function showUnitLogo(src) {
    var box = $('#unit-logo-preview');
    box.style.backgroundImage = src ? 'url("' + src.replace(/"/g, '%22') + '")' : '';
    box.textContent = src ? '' : 'Chưa có logo';
  }
  $('#unit-logo-input').addEventListener('change', function (e) {
    var file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    toWebp(file, 480).then(function (blob) {
      unitDraft.blob = blob; unitDraft.removeLogo = false;
      if (unitDraft.tmpUrl) URL.revokeObjectURL(unitDraft.tmpUrl);
      unitDraft.tmpUrl = URL.createObjectURL(blob); showUnitLogo(unitDraft.tmpUrl);
    }).catch(function (err) { toast(err.message, true); });
  });
  $('#unit-logo-remove').addEventListener('click', function () { unitDraft.blob = null; unitDraft.removeLogo = true; showUnitLogo(''); });
  // Xử lý ngay khi bấm nút trong hộp (sự kiện submit chạy đồng bộ, không phụ thuộc thời điểm hộp đóng)
  $('#unit-form').addEventListener('submit', function (e) {
    var f = $('#unit-form'), u = unitDraft.unit;
    if (!e.submitter || e.submitter.value !== 'ok') { if (unitDraft.tmpUrl) URL.revokeObjectURL(unitDraft.tmpUrl); return; }
    if (!f.elements.ten.value.trim()) { e.preventDefault(); f.elements.ten.focus(); toast('Vui lòng nhập tên đơn vị.', true); return; }
    var data = cleanUnit({
      ten: f.elements.ten.value, nganh: f.elements.nganh.value, khu: f.elements.khu.value, moTa: f.elements.moTa.value,
      nguoiLienHe: f.elements.nguoiLienHe.value, dienThoai: f.elements.dienThoai.value, email: f.elements.email.value,
      website: f.elements.website.value, diaChi: f.elements.diaChi.value, sanPham: f.elements.sanPham.value
    });
    delete data.logoFile;
    data.an = f.elements.an.checked;
    if (!u) { u = { id: uniqueId(data.ten, S.units), logo: '' }; S.units.push(u); }
    Object.assign(u, data);
    if (unitDraft.removeLogo) {
      if (u.logo) S.removeFiles.units.push(fileNameOf(u.logo));
      u.logo = ''; delete S.pendingImg.units[u.id]; setPreview(u.id, null);
    }
    if (unitDraft.blob) { S.pendingImg.units[u.id] = unitDraft.blob; setPreview(u.id, unitDraft.blob); }
    if (unitDraft.tmpUrl) URL.revokeObjectURL(unitDraft.tmpUrl);
    setDirty('units', true); renderUnits();
  });

  // ---------- Tin tức ----------
  function newsImg(n) { return S.preview['news:' + n.id] || n.anh || ''; }
  function renderNews() {
    var list = S.news.slice().sort(function (a, b) { return (b.ghim ? 1 : 0) - (a.ghim ? 1 : 0) || String(b.ngay).localeCompare(String(a.ngay)); });
    $('#news-list').innerHTML = list.length ? list.map(function (n) {
      var img = newsImg(n);
      return '<div class="news-item' + (n.an ? ' hidden-item' : '') + '" data-id="' + esc(n.id) + '">' +
        '<div class="img"' + (img ? ' style="background-image:url(&quot;' + esc(img) + '&quot;)"' : '') + '></div>' +
        '<div><h4>' + (n.ghim ? '<span class="pin">GHIM · </span>' : '') + esc(n.tieuDe) + (n.an ? ' <small>(đang ẩn)</small>' : '') + '</h4><p>' + esc(n.ngay) + ' · ' + esc(n.tomTat || String(n.noiDung || '').slice(0, 120)) + '</p></div>' +
        '<div class="row-actions"><button class="icon-btn" data-act="edit">Sửa</button><button class="icon-btn del" data-act="del">Xóa</button></div></div>';
    }).join('') : '<div class="panel"><p class="hint">Chưa có bài viết nào. Bấm “+ Viết tin mới”.</p></div>';
    renderDashboard();
  }
  var newsDraft = null;
  function openNews(n) {
    var now = new Date(), today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    var f = $('#news-form'), v = n || { ngay: today };
    newsDraft = { item: n, blob: undefined, remove: false };
    ['tieuDe', 'ngay', 'tomTat', 'noiDung'].forEach(function (k) { f.elements[k].value = v[k] || ''; });
    f.elements.ghim.checked = !!v.ghim; f.elements.an.checked = !!v.an;
    showNewsImg(n ? newsImg(n) : '');
    $('#news-dlg').showModal();
  }
  function showNewsImg(src) {
    var b = $('#news-img-preview');
    b.style.backgroundImage = src ? 'url("' + src.replace(/"/g, '%22') + '")' : '';
    b.textContent = src ? '' : 'Chưa có ảnh';
  }
  $('#news-add').addEventListener('click', function () { openNews(null); });
  $('#news-list').addEventListener('click', function (e) {
    var act = e.target.dataset.act; if (!act) return;
    var n = S.news.find(function (x) { return x.id === e.target.closest('[data-id]').dataset.id; });
    if (act === 'edit') openNews(n);
    if (act === 'del' && confirm('Xóa bài "' + n.tieuDe + '"?')) {
      if (n.anh) S.removeFiles.news.push(fileNameOf(n.anh));
      delete S.pendingImg.news[n.id]; setPreview('news:' + n.id, null);
      S.news = S.news.filter(function (x) { return x !== n; });
      setDirty('news', true); renderNews();
    }
  });
  $('#news-img-input').addEventListener('change', function (e) {
    var file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    toWebp(file, 1400).then(function (blob) {
      newsDraft.blob = blob; newsDraft.remove = false;
      if (newsDraft.tmpUrl) URL.revokeObjectURL(newsDraft.tmpUrl);
      newsDraft.tmpUrl = URL.createObjectURL(blob); showNewsImg(newsDraft.tmpUrl);
    }).catch(function (err) { toast(err.message, true); });
  });
  $('#news-img-remove').addEventListener('click', function () { newsDraft.blob = null; newsDraft.remove = true; showNewsImg(''); });
  $('#news-form').addEventListener('submit', function (e) {
    var f = $('#news-form'), n = newsDraft.item;
    if (!e.submitter || e.submitter.value !== 'ok') { if (newsDraft.tmpUrl) URL.revokeObjectURL(newsDraft.tmpUrl); return; }
    var title = f.elements.tieuDe.value.trim();
    if (!title) { e.preventDefault(); f.elements.tieuDe.focus(); toast('Bài viết cần có tiêu đề.', true); return; }
    if (!n) { n = { id: uniqueId(title, S.news), anh: '' }; S.news.push(n); }
    Object.assign(n, {
      tieuDe: title, ngay: f.elements.ngay.value, tomTat: f.elements.tomTat.value.trim(),
      noiDung: f.elements.noiDung.value.trim(), ghim: f.elements.ghim.checked, an: f.elements.an.checked
    });
    if (newsDraft.remove) {
      if (n.anh) S.removeFiles.news.push(fileNameOf(n.anh));
      n.anh = ''; delete S.pendingImg.news[n.id]; setPreview('news:' + n.id, null);
    }
    if (newsDraft.blob) { S.pendingImg.news[n.id] = newsDraft.blob; setPreview('news:' + n.id, newsDraft.blob); }
    if (newsDraft.tmpUrl) URL.revokeObjectURL(newsDraft.tmpUrl);
    setDirty('news', true); renderNews();
  });

  // ---------- Nội dung website ----------
  function getPath(o, p) { return p.split('.').reduce(function (a, k) { return a == null ? undefined : a[k]; }, o); }
  function setPath(o, p, v) {
    var ks = p.split('.'), last = ks.pop();
    var t = ks.reduce(function (a, k) { if (a[k] == null) a[k] = {}; return a[k]; }, o);
    t[last] = v;
  }
  function fld(label, path, opt) {
    opt = opt || {};
    var v = getPath(S.content, path), cls = opt.cls ? ' class="' + opt.cls + '"' : '';
    if (opt.type === 'bool') return '<label class="chk' + (opt.cls ? ' ' + opt.cls : '') + '"><input type="checkbox" data-path="' + path + '" data-type="bool"' + (v ? ' checked' : '') + '> ' + esc(label) + '</label>';
    if (opt.type === 'lines') return '<label' + cls + '>' + esc(label) + ' <small>(mỗi dòng một ý)</small><textarea data-path="' + path + '" data-type="lines" rows="' + (opt.rows || 4) + '">' + esc((v || []).join('\n')) + '</textarea></label>';
    if (opt.options) return '<label' + cls + '>' + esc(label) + '<select data-path="' + path + '">' + opt.options.map(function (o) { return '<option value="' + o[0] + '"' + (v === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></label>';
    if (opt.rows) return '<label' + cls + '>' + esc(label) + '<textarea data-path="' + path + '" rows="' + opt.rows + '">' + esc(v || '') + '</textarea></label>';
    if (opt.type === 'color') return '<label' + cls + '>' + esc(label) + '<input type="color" data-path="' + path + '" value="' + esc(/^#[0-9a-f]{6}$/i.test(v || '') ? v : '#7a9a01') + '"></label>';
    if (opt.type === 'datetime') return '<label' + cls + '>' + esc(label) + '<input type="datetime-local" data-path="' + path + '" value="' + esc(v || '') + '"></label>';
    if (opt.type === 'image') return '<div class="img-field' + (opt.cls ? ' ' + opt.cls : '') + '"><span class="lbl">' + esc(label) + '</span>' +
      (v ? '<img src="' + esc(v) + '?t=' + Date.now() + '" alt="">' : '<span class="hint">Chưa có ảnh</span>') +
      '<label class="btn btn-sm">Tải ảnh mới lên<input type="file" accept="image/*" data-upload="' + path + '" hidden></label><small class="hint">' + esc(v || '') + '</small></div>';
    return '<label' + cls + '>' + esc(label) + '<input data-path="' + path + '" value="' + esc(v || '') + '"' + (opt.ph ? ' placeholder="' + esc(opt.ph) + '"' : '') + '></label>';
  }
  function rowBtns(path, i, n) {
    return '<span class="row-actions">' +
      (i > 0 ? '<button type="button" class="icon-btn" data-act="up" data-path="' + path + '" data-i="' + i + '" title="Lên">↑</button>' : '') +
      (i < n - 1 ? '<button type="button" class="icon-btn" data-act="down" data-path="' + path + '" data-i="' + i + '" title="Xuống">↓</button>' : '') +
      '<button type="button" class="icon-btn del" data-act="del" data-path="' + path + '" data-i="' + i + '">Xóa</button></span>';
  }
  // Danh sách các dòng sửa được: mỗi dòng có các trường, nút lên/xuống/xóa và nút "+ Thêm"
  function listEditor(path, tpl, fields, addLabel, titleOf) {
    var arr = getPath(S.content, path) || [], h = '';
    arr.forEach(function (it, i) {
      var p = path + '.' + i;
      h += '<div class="sub"><div class="sub-head"><b>' + esc(titleOf(it, i)) + '</b>' + rowBtns(path, i, arr.length) + '</div><div class="grid">' +
        fields.map(function (f) { return fld(f[0], p + '.' + f[1], f[2]); }).join('') + '</div></div>';
    });
    return h + '<p><button type="button" class="btn btn-sm" data-act="add" data-path="' + path + '" data-tpl="' + tpl + '">' + esc(addLabel) + '</button></p>';
  }
  function panel(title, hint, body, open) {
    return '<details class="panel cpanel"' + (open ? ' open' : '') + '><summary><h3>' + esc(title) + '</h3>' + (hint ? '<span class="hint">' + esc(hint) + '</span>' : '') + '</summary>' + body + '</details>';
  }
  function headFields(base) {
    return '<div class="grid">' + fld('Tiêu đề mục', base + '.tieuDe') + '</div>' + fld('Đoạn mô tả dưới tiêu đề', base + '.moTa', { rows: 3 });
  }
  var BANNER_GOC = { anh: 'data/hinh/banner-trang-chu-2026-v2.webp', anhNho: 'data/hinh/banner-trang-chu-2026-v2-sm.webp' };
  function renderBanner() {
    var b = S.content.hero.banner;
    $('#banner-form').innerHTML = '<div class="panel">' +
      fld('Hiện banner ở đầu trang chủ', 'hero.banner.hien', { type: 'bool' }) +
      fld('Ảnh banner (máy tính)', 'hero.banner.anh', { type: 'image' }) +
      '<p class="hint">Ảnh ngang, nên 2000 × 760 px. Ảnh hiện đủ cả khung, không bị cắt. Nhận JPG, PNG, WebP.</p>' +
      fld('Ảnh banner cho điện thoại (không bắt buộc)', 'hero.banner.anhNho', { type: 'image' }) +
      '<p class="hint">Nên 1100 × 453 px, chữ to hơn. Để trống thì điện thoại dùng ảnh máy tính. Khi đổi ảnh máy tính, ảnh điện thoại cũ tự bỏ để không hiện hai banner khác nhau.</p>' +
      fld('Mô tả ảnh (cho Google và người khiếm thị)', 'hero.banner.moTa', { rows: 2 }) +
      '<p>' + (b.anhNho ? '<button type="button" class="btn btn-sm" data-banner="bo-nho">Bỏ ảnh điện thoại</button> ' : '') +
      (b.anh !== BANNER_GOC.anh || b.anhNho !== BANNER_GOC.anhNho ? '<button type="button" class="btn btn-sm" data-banner="goc">Dùng lại banner gốc</button>' : '') + '</p>' +
      '<p class="hint">Đổi xong nhớ bấm “Lưu &amp; xuất bản”.</p></div>';
  }
  $('#banner-form').addEventListener('click', function (e) {
    var b = e.target.closest('[data-banner]'); if (!b) return;
    var bn = S.content.hero.banner;
    if (b.dataset.banner === 'goc') { bn.anh = BANNER_GOC.anh; bn.anhNho = BANNER_GOC.anhNho; }
    else bn.anhNho = '';
    setDirty('content', true); renderBanner();
  });
  function ensureContent() {
    var c = S.content;
    ['hero', 'gioiThieu', 'toChuc', 'tongQuan', 'banDo', 'soDo', 'hoatDong', 'tieuChi', 'cacKy', 'doiTac', 'checkIn', 'veganChef'].forEach(function (k) { if (!c[k] || typeof c[k] !== 'object') c[k] = {}; });
    if (!c.hero.banner || typeof c.hero.banner !== 'object') c.hero.banner = {};
    if (c.hero.banner.hien === undefined) c.hero.banner.hien = true;
    if (!c.hero.banner.anh) { c.hero.banner.anh = BANNER_GOC.anh; c.hero.banner.anhNho = BANNER_GOC.anhNho; }
    if (!Array.isArray(c.doiTac.nhom)) c.doiTac.nhom = [];
    ['hien', 'moChuyenNghiep', 'moGiaDinh'].forEach(function (k) { if (c.veganChef[k] === undefined) c.veganChef[k] = true; });
    if (!c.veganChef.quyChe || typeof c.veganChef.quyChe !== 'object') c.veganChef.quyChe = { hien: false, file: '' };
    if (!c.taiTro || typeof c.taiTro !== 'object') c.taiTro = {};
    if (c.taiTro.hien === undefined) c.taiTro.hien = true;
    if (!c.lienHe || typeof c.lienHe !== 'object') c.lienHe = {};
    if (!Array.isArray(c.lienHe.mangXaHoi)) c.lienHe.mangXaHoi = [];
    ['phanKhu', 'sanKhau', 'mucTuyChinh', 'lichTrinh'].forEach(function (k) { if (!Array.isArray(c[k])) c[k] = []; });
  }

  function renderContent() {
    ensureContent();
    var openSet = {};
    $$('#content-form details[open]').forEach(function (d) { openSet[d.dataset.key] = true; });
    var c = S.content, h = '';
    var parts = [];
    parts.push(['dau-trang', 'Đầu trang', 'Tên sự kiện, thời gian, địa điểm, đếm ngược, các con số nổi bật',
      '<div class="grid">' + fld('Dòng chữ nhỏ phía trên', 'hero.nhanTren') + fld('Tên dòng 1', 'hero.tieuDe1') + fld('Tên dòng 2 (chữ nghiêng)', 'hero.tieuDe2') +
      fld('Thời gian hiển thị', 'hero.thoiGian') + fld('Địa điểm hiển thị', 'hero.diaDiem') +
      fld('Bắt đầu (đếm ngược)', 'hero.batDau', { type: 'datetime' }) + fld('Kết thúc', 'hero.ketThuc', { type: 'datetime' }) + '</div>' +
      '<h4>Các con số nổi bật</h4>' + listEditor('hero.thongKe', 'stat', [['Con số', 'so'], ['Chú thích', 'nhan']], '+ Thêm con số', function (s, i) { return (s.so || '…') + ' ' + (s.nhan || '') ; })]);
    parts.push(['gioi-thieu', '1. Giới thiệu', 'Đoạn giới thiệu, các mục đích, đơn vị tổ chức',
      headFields('gioiThieu') + '<h4>Mục đích</h4>' +
      listEditor('gioiThieu.mucDich', 'aim', [['Tiêu đề', 'tieuDe'], ['Nội dung', 'moTa', { rows: 2 }]], '+ Thêm mục đích', function (m, i) { return (i + 1) + '. ' + (m.tieuDe || 'Mục mới'); }) +
      '<h4>Đơn vị tổ chức</h4><div class="grid">' + fld('Nhãn', 'toChuc.nhan', { ph: 'Đơn vị tổ chức' }) + fld('Tên đơn vị', 'toChuc.ten') + fld('Dòng phụ', 'toChuc.phu') + '</div>']);
    parts.push(['tong-quan', '2. Tổng quan', 'Bảng thông tin chung (thêm trường tùy ý), phân khu, sân khấu',
      '<div class="grid">' + fld('Tiêu đề mục', 'tongQuan.tieuDe') + '</div><h4>Các trường thông tin</h4>' +
      listEditor('tongQuan.truong', 'field', [['Tên trường', 'nhan'], ['Nội dung', 'giaTri', { rows: 2 }], ['Ghi chú nhỏ (không bắt buộc)', 'ghiChu']], '+ Thêm trường thông tin', function (r) { return r.nhan || 'Trường mới'; }) +
      '<h4>Phân khu</h4>' + listEditor('phanKhu', 'zone', [['Nhãn nhỏ', 'nhan'], ['Tên phân khu', 'ten'], ['Mô tả', 'moTa', { rows: 2 }]], '+ Thêm phân khu', function (z) { return z.ten || 'Phân khu mới'; }) +
      '<h4>Sân khấu &amp; tiện ích</h4>' + listEditor('sanKhau', 'stage', [['Tên', 'ten'], ['Mô tả', 'moTa', { rows: 2 }]], '+ Thêm thẻ', function (z) { return z.ten || 'Thẻ mới'; })]);
    parts.push(['ban-do', '3. Bản đồ', 'Vị trí trên Google Maps, thông tin đi lại, link hội chợ 3D',
      headFields('banDo') + '<div class="grid">' +
      fld('Tọa độ (vĩ độ, kinh độ)', 'banDo.toaDo', { ph: '21.0663226,105.7867101' }) + fld('Link hội chợ online 3D (để trống để ẩn nút)', 'banDo.link3D', { ph: 'https://…' }) + '</div>' +
      '<p class="hint">Lấy tọa độ: mở Google Maps, nhấp chuột phải vào vị trí → bấm dòng số đầu tiên để sao chép.</p><h4>Thông tin đi lại</h4>' +
      listEditor('banDo.thongTin', 'info', [['Nhãn', 'nhan'], ['Nội dung', 'noiDung', { rows: 2 }]], '+ Thêm dòng', function (t) { return t.nhan || 'Dòng mới'; })]);
    parts.push(['so-do', '4. Sơ đồ gian hàng', 'Ảnh sơ đồ và chú thích màu',
      headFields('soDo') + fld('Ảnh sơ đồ', 'soDo.anh', { type: 'image' }) + '<h4>Chú thích</h4>' +
      listEditor('soDo.chuThich', 'legend', [['Màu', 'mau', { type: 'color' }], ['Tên', 'nhan'], ['Mô tả', 'moTa']], '+ Thêm chú thích', function (l) { return l.nhan || 'Chú thích mới'; })]);
    var sched = '';
    (c.lichTrinh || []).forEach(function (d, i) {
      var p = 'lichTrinh.' + i;
      sched += '<div class="sub"><div class="sub-head"><b>' + esc(d.nhan || 'Ngày ' + (i + 1)) + '</b>' + rowBtns('lichTrinh', i, c.lichTrinh.length) + '</div><div class="grid">' +
        fld('Nhãn trên nút chọn ngày', p + '.tab', { ph: 'T5 · 24/12' }) + fld('Nhãn nhỏ', p + '.nhan', { ph: 'Ngày 1' }) + fld('Chủ đề ngày', p + '.tieuDe') + '</div>';
      (d.muc || []).forEach(function (m, j) {
        var q = p + '.muc.' + j;
        sched += '<div class="item-row">' + fld('Thời gian', q + '.gio') + fld('Hoạt động', q + '.ten') + fld('Mô tả', q + '.moTa', { rows: 2 }) +
          fld('Nổi bật', q + '.noiBat', { type: 'bool' }) + rowBtns(p + '.muc', j, d.muc.length) + '</div>';
      });
      sched += '<button type="button" class="btn btn-sm" data-act="add" data-path="' + p + '.muc" data-tpl="item">+ Thêm hoạt động</button></div>';
    });
    parts.push(['hoat-dong', '5. Hoạt động chính', 'Lịch từng ngày và các hoạt động diễn ra hằng ngày',
      headFields('hoatDong') + '<h4>Lịch từng ngày</h4>' + sched +
      '<p><button type="button" class="btn btn-sm" data-act="add" data-path="lichTrinh" data-tpl="day">+ Thêm ngày</button></p>' +
      '<h4>Hoạt động hằng ngày</h4>' + listEditor('hoatDong.khac', 'card', [['Tên hoạt động', 'tieuDe'], ['Mô tả', 'moTa', { rows: 2 }]], '+ Thêm hoạt động', function (a) { return a.tieuDe || 'Hoạt động mới'; })]);
    parts.push(['tieu-chi', '6. Tiêu chí', 'Các nhóm tiêu chí tham gia, mỗi nhóm nhiều dòng',
      headFields('tieuChi') +
      listEditor('tieuChi.nhom', 'group', [['Tên nhóm', 'tieuDe'], ['Các tiêu chí', 'muc', { type: 'lines', rows: 5 }]], '+ Thêm nhóm tiêu chí', function (g) { return g.tieuDe || 'Nhóm mới'; })]);
    parts.push(['cac-ky', '7. Các kỳ Tết Chay An Lạc', 'Danh sách các kỳ tổ chức',
      '<div class="grid">' + fld('Tiêu đề mục', 'cacKy.tieuDe') + '</div>' +
      listEditor('cacKy.ky', 'edition', [['Nhãn', 'nhan', { ph: 'Kỳ trước / Kỳ này' }], ['Tên kỳ', 'ten'], ['Địa điểm, thời gian', 'diaDiem'], ['Mô tả', 'moTa', { rows: 2 }], ['Đánh dấu là kỳ hiện tại', 'hienTai', { type: 'bool' }]], '+ Thêm kỳ', function (k) { return k.ten || 'Kỳ mới'; })]);
    var dh = '';
    (c.doiTac.nhom || []).forEach(function (g, i) {
      var gp = 'doiTac.nhom.' + i;
      dh += '<div class="sub partner-sub"><div class="sub-head"><b>' + esc(g.tieuDe || 'Nhóm ' + (i + 1)) + '</b>' + rowBtns('doiTac.nhom', i, c.doiTac.nhom.length) + '</div>' +
        '<div class="grid">' + fld('Tên nhóm', gp + '.tieuDe', { ph: 'Đơn vị đồng hành chiến lược' }) + '</div><div class="partner-slots">';
      (g.donVi || []).forEach(function (d, j) {
        var q = gp + '.donVi.' + j;
        dh += '<div class="partner-slot"><div class="sub-head"><b>' + esc(d.ten || 'Ô ' + (j + 1)) + '</b>' + rowBtns(gp + '.donVi', j, g.donVi.length) + '</div>' +
          fld('Logo', q + '.logo', { type: 'image' }) + fld('Tên đơn vị', q + '.ten') +
          fld('Link website/fanpage (không bắt buộc)', q + '.lienKet', { ph: 'https://…' }) + fld('Ghi chú nhỏ (không bắt buộc)', q + '.moTa', { ph: 'VD: Phụng sự để dẫn đầu' }) + '</div>';
      });
      dh += '</div><button type="button" class="btn btn-sm" data-act="add" data-path="' + gp + '.donVi" data-tpl="partner">+ Thêm ô logo</button></div>';
    });
    parts.push(['dong-hanh', 'Đơn vị tổ chức & đồng hành (logo)', 'Các ô để tải logo đơn vị tổ chức, đồng hành, nhà tài trợ',
      '<p class="hint">Mỗi ô: bấm “Tải ảnh mới lên” để đưa logo vào (nên dùng ảnh PNG nền trong suốt), điền tên đơn vị. Ô để trống tên và logo sẽ không hiện trên website. Có logo thì website hiện logo, chưa có logo thì hiện tên.</p>' +
      '<div class="grid">' + fld('Dòng chữ nhỏ phía trên', 'doiTac.nhan', { ph: 'Bức tường danh dự' }) + fld('Tiêu đề mục', 'doiTac.tieuDe', { ph: 'Đơn vị tổ chức & đồng hành' }) + fld('Tạm ẩn cả mục này', 'doiTac.an', { type: 'bool' }) + '</div>' +
      fld('Mô tả (không bắt buộc)', 'doiTac.moTa', { rows: 2 }) + dh +
      '<p><button type="button" class="btn btn-sm" data-act="add" data-path="doiTac.nhom" data-tpl="partnerGroup">+ Thêm nhóm đơn vị</button></p>']);
    parts.push(['tuy-chinh', 'Mục tùy chỉnh', 'Thêm mục mới hiển thị trước phần Đơn vị tham gia',
      '<p class="hint">Mỗi mục là một phần riêng trên trang chủ: tiêu đề, đoạn văn (để trống một dòng giữa các đoạn), danh sách gạch đầu dòng, nút bấm. Điền “Tên trên menu” nếu muốn mục xuất hiện ở thanh menu.</p>' +
      listEditor('mucTuyChinh', 'custom', [['Tiêu đề', 'tieuDe'], ['Dòng chữ nhỏ phía trên', 'nhan'], ['Tên trên menu (không bắt buộc)', 'menu'],
        ['Nội dung', 'moTa', { rows: 4 }], ['Danh sách', 'dong', { type: 'lines', rows: 3 }], ['Chữ trên nút', 'nutChu', { ph: 'Xem thêm' }],
        ['Link của nút (không bắt buộc)', 'lienKet', { ph: 'https://… hoặc #dang-ky' }], ['Tạm ẩn mục này', 'an', { type: 'bool' }]], '+ Thêm mục mới', function (m) { return (m.an ? '(ẩn) ' : '') + (m.tieuDe || 'Mục mới'); })]);
    parts.push(['tai-tro', (c.taiTro.hien === false ? '(đang ẩn) ' : '') + 'Phần nhà tài trợ', 'Ẩn/hiện mọi nội dung về nhà tài trợ trên website',
      '<p class="hint">Bỏ tích rồi bấm Lưu thì website ẩn toàn bộ phần nhà tài trợ: mục "Cấu trúc tài trợ &amp; đặc quyền hợp tác" và nút "Tài trợ" trên menu (mọi mục tùy chỉnh có chữ "tài trợ" ở tiêu đề), các nhóm logo "Nhà tài trợ…" trong phần Đơn vị tổ chức &amp; đồng hành, và lựa chọn "Tài trợ / Đồng hành" trong ô đăng ký. Tích lại rồi Lưu là hiện lại như cũ, nội dung không bị xóa.</p>' +
      '<div class="grid">' + fld('Hiện phần nhà tài trợ trên website', 'taiTro.hien', { type: 'bool' }) + '</div>']);
    parts.push(['vegan-chef', (c.veganChef.hien === false ? '(đang ẩn) ' : '') + 'Cuộc thi Vegan Chef', 'Ẩn/hiện cuộc thi trên website, đóng/mở đăng ký, hạn đăng ký, ngày thi',
      '<p class="hint">Phiếu đăng ký: <a href="vegan-chef.html" target="_blank" rel="noopener">vegan-chef.html</a>. Danh sách đội ở mục <b>Thi Vegan Chef</b>.</p>' +
      '<p class="hint"><b>Hiện cuộc thi trên website</b>: bỏ tích rồi bấm Lưu thì ẩn toàn bộ cuộc thi (khu Vegan Chef cuối trang chủ, mục trên menu, ô giới thiệu ở phần Hoạt động, lựa chọn trong ô đăng ký) và trang đăng ký thi không nhận phiếu. Tích lại rồi Lưu là hiện lại như cũ. Danh sách đội đã đăng ký vẫn giữ nguyên.</p><div class="grid">' +
      fld('Hiện cuộc thi trên website', 'veganChef.hien', { type: 'bool' }) +
      fld('Mở nhận đăng ký (cả cuộc thi)', 'veganChef.mo', { type: 'bool' }) +
      fld('Mở bảng Chuyên nghiệp', 'veganChef.moChuyenNghiep', { type: 'bool' }) + fld('Mở bảng Gia đình', 'veganChef.moGiaDinh', { type: 'bool' }) + fld('Thời hạn đăng ký (chữ hiện trên web)', 'veganChef.hanDangKy', { ph: 'trước 17:00 ngày 20/12/2026' }) +
      fld('Tự đóng đăng ký lúc', 'veganChef.hanCuoi', { ph: '2026-12-20 17:00 (để trống nếu không tự đóng)' }) +
      fld('Ngày thi', 'veganChef.ngayThi', { ph: '25/12/2026' }) + '</div>' +
      '<h4>Quy chế cuộc thi</h4><p class="hint">Tải file Quy chế (PDF hoặc Word) lên, tích <b>Hiện quy chế trên website</b> rồi bấm Lưu: website hiện nút xem/tải Quy chế ở khu Vegan Chef trang chủ và trang đăng ký thi. Bỏ tích rồi Lưu là ẩn hết các nút đó (file vẫn giữ trên máy chủ). Nên dùng PDF để người xem mở được ngay trên điện thoại.</p>' +
      '<div class="grid">' + fld('Hiện quy chế trên website', 'veganChef.quyChe.hien', { type: 'bool' }) +
      '<div class="img-field"><span class="lbl">File Quy chế đang dùng</span>' +
      (getPath(S.content, 'veganChef.quyChe.file') ? '<a href="' + esc(getPath(S.content, 'veganChef.quyChe.file')) + '" target="_blank" rel="noopener">' + esc(getPath(S.content, 'veganChef.quyChe.file').split('/').pop()) + '</a>' : '<span class="hint">Chưa có file</span>') +
      '<label class="btn btn-sm">Tải file Quy chế lên<input type="file" accept=".pdf,.docx,.doc,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword" data-upload-doc="veganChef.quyChe.file" hidden></label></div></div>']);
    parts.push(['check-in', 'Check-in nhận quà', 'Trang checkin.html: đóng/mở, thể lệ, giờ quay số',
      '<p class="hint">Khách quét QR mở <a href="checkin.html" target="_blank" rel="noopener">checkin.html</a>. Danh sách và quay số ở mục <b>Check-in &amp; quay số</b>.</p><div class="grid">' +
      fld('Mở nhận check-in', 'checkIn.mo', { type: 'bool' }) + fld('Giờ quay số', 'checkIn.gioQuay', { ph: 'Để trống = 20h hàng ngày (hiện trên vé số: “Theo dõi quay số… tại Fanpage vào …”)' }) + '</div>' +
      fld('Dòng giới thiệu dưới tiêu đề', 'checkIn.moTa', { rows: 2, ph: 'Quay số may mắn trực tiếp trên Fanpage Tết Chay An Lạc lúc 20h mỗi ngày, 24 – 27/12/2026' }) +
      fld('Thể lệ', 'checkIn.theLe', { type: 'lines', rows: 6 })]);
    parts.push(['lien-he', 'Liên hệ, đăng ký, thông báo', 'Hotline, email, fanpage; đóng/mở form; thông báo đầu trang',
      '<div class="grid">' +
      fld('Điện thoại / Hotline', 'lienHe.hotline', { ph: '09xx xxx xxx' }) + fld('Email', 'lienHe.email') +
      fld('Fanpage Facebook', 'lienHe.fanpage', { ph: 'https://facebook.com/…' }) + fld('Zalo (số hoặc link)', 'lienHe.zalo') +
      fld('WhatsApp (số điện thoại)', 'lienHe.whatsapp', { ph: '+84 90 …' }) + fld('Messenger (link)', 'lienHe.messenger', { ph: 'https://m.me/…' }) +
      fld('Địa chỉ giao dịch', 'lienHe.diaChiGiaoDich') + fld('Địa điểm sự kiện', 'lienHe.diaChi') + '</div>' +
      '<h4>Các kênh mạng xã hội</h4><p class="hint">Hiện thành hàng nút ở mục Liên hệ và chân trang. Ghi chú (không bắt buộc) hiện nhỏ dưới tên, ví dụ “Nhận lịch hoạt động”.</p>' +
      listEditor('lienHe.mangXaHoi', 'social', [['Tên kênh', 'ten', { ph: 'Facebook' }], ['Đường link', 'url', { ph: 'https://…' }], ['Ghi chú', 'ghiChu']],
        '+ Thêm kênh', function (s) { return s.ten || 'Kênh mới'; }) +
      fld('Mở nhận đăng ký trên website', 'dangKyMo', { type: 'bool' }) +
      '<h4>Thông báo trên đầu website</h4><div class="grid">' + fld('Hiện thông báo', 'thongBao.bat', { type: 'bool' }) +
      fld('Kiểu', 'thongBao.kieu', { options: [['info', 'Thông tin (màu xanh)'], ['khan', 'Khẩn (màu cam)']] }) +
      fld('Đường dẫn khi bấm (không bắt buộc)', 'thongBao.lienKet', { ph: '#lich-trinh hoặc https://…' }) + '</div>' +
      fld('Nội dung thông báo', 'thongBao.noiDung', { rows: 2 })]);
    h = parts.map(function (p) { return panel(p[1], p[2], p[3], openSet[p[0]]).replace('<details ', '<details data-key="' + p[0] + '" '); }).join('');
    $('#content-form').innerHTML = h;
    renderBanner();
  }
  // Tải ảnh (ví dụ ảnh sơ đồ) lên máy chủ ngay khi chọn file
  // Tải tài liệu (Quy chế…) lên máy chủ ngay khi chọn file
  $('#content-form').addEventListener('change', function (e) {
    var el = e.target, path = el.dataset.uploadDoc;
    if (!path || !el.files || !el.files[0]) return;
    var file = el.files[0]; el.value = '';
    var ext = (file.name.split('.').pop() || '').toLowerCase();
    if (['pdf', 'docx', 'doc'].indexOf(ext) < 0) { toast('Chỉ nhận file PDF hoặc Word (.pdf, .docx, .doc).', true); return; }
    if (file.size > 20000000) { toast('File quá lớn (tối đa 20 MB).', true); return; }
    var name = 'quy-che-vegan-chef-' + Date.now().toString(36) + '.' + ext;
    toast('Đang tải file lên…');
    api('upload-tai-lieu', { method: 'POST', query: { name: name }, type: 'application/octet-stream', body: file }).then(function (r) {
      setPath(S.content, path, r.file);
      setDirty('content', true); renderContent();
      toast('Đã tải file Quy chế lên. Tích “Hiện quy chế trên website” (nếu muốn hiện) rồi bấm “Lưu & xuất bản”.');
    }).catch(function (err) { toast('Chưa tải được file: ' + err.message, true); });
  });
  function onUploadImg(e) {
    var el = e.target, path = el.dataset.upload;
    if (!path || !el.files || !el.files[0]) return;
    var file = el.files[0]; el.value = '';
    var name = (path.indexOf('hero.banner') === 0 ? 'banner' : slug(path.split('.')[0])) + '-' + Date.now().toString(36) + '.webp';
    toast('Đang tải ảnh lên…');
    toWebp(file, /logo/i.test(path) ? 900 : 2600).then(function (blob) {
      return api('upload', { method: 'POST', query: { folder: 'images', name: name }, type: 'image/webp', body: blob });
    }).then(function () {
      setPath(S.content, path, 'data/hinh/' + name);
      if (path === 'hero.banner.anh') S.content.hero.banner.anhNho = '';
      setDirty('content', true); renderContent();
      toast('Đã tải ảnh lên. Bấm “Lưu & xuất bản” để áp dụng trên website.');
    }).catch(function (err) { toast('Chưa tải được ảnh: ' + err.message, true); });
  }
  function onFieldInput(e) {
    var el = e.target, p = el.dataset.path; if (!p) return;
    var v = el.dataset.type === 'bool' ? el.checked
      : el.dataset.type === 'lines' ? el.value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean)
      : el.value;
    setPath(S.content, p, v);
    setDirty('content', true);
  }
  ['#content-form', '#banner-form'].forEach(function (f) {
    $(f).addEventListener('change', onUploadImg);
    $(f).addEventListener('input', onFieldInput);
  });
  $('#content-form').addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (!b) return;
    var arr = getPath(S.content, b.dataset.path), i = +b.dataset.i;
    if (!Array.isArray(arr)) { arr = []; setPath(S.content, b.dataset.path, arr); }
    if (b.dataset.act === 'add') arr.push(TEMPLATES[b.dataset.tpl]());
    if (b.dataset.act === 'del') { if (!confirm('Xóa mục này?')) return; arr.splice(i, 1); }
    if (b.dataset.act === 'up') arr.splice(i - 1, 0, arr.splice(i, 1)[0]);
    if (b.dataset.act === 'down') arr.splice(i + 1, 0, arr.splice(i, 1)[0]);
    setDirty('content', true); renderContent();
  });

  // ---------- Lưu ----------
  // folder = khóa API ('logos' | 'news'), dir = thư mục thật trong data/
  function uploadPending(part, folder, dir, list, field, prefix) {
    var ids = Object.keys(S.pendingImg[part]);
    return ids.reduce(function (p, id) {
      return p.then(function () {
        var item = list.find(function (x) { return x.id === id; });
        if (!item) { delete S.pendingImg[part][id]; return; }
        var name = slug(id) + '-' + Date.now().toString(36) + '.webp';
        return api('upload', { method: 'POST', query: { folder: folder, name: name }, type: 'image/webp', body: S.pendingImg[part][id] }).then(function () {
          if (item[field]) S.removeFiles[part].push(fileNameOf(item[field]));
          item[field] = 'data/' + dir + '/' + name;
          delete S.pendingImg[part][id];
          setPreview(prefix + id, null);
        });
      });
    }, Promise.resolve());
  }
  function removeOld(part, folder) {
    var names = S.removeFiles[part].filter(Boolean); S.removeFiles[part] = [];
    return Promise.all(names.map(function (n) {
      return api('delete-file', { method: 'POST', query: { folder: folder, name: n } }).catch(function () {});
    }));
  }
  function save(part) {
    var btns = $$('[data-save="' + part + '"]'), label = btns[0].textContent;
    btns.forEach(function (b) { b.disabled = true; b.textContent = 'Đang lưu…'; });
    var job;
    if (part === 'units') {
      job = uploadPending('units', 'logos', 'logos', S.units, 'logo', '').then(function () {
        var clean = S.units.map(function (u) { var o = Object.assign({}, u); delete o.logoFile; return o; });
        return api('save', { method: 'POST', query: { file: 'units' }, type: 'application/json', body: JSON.stringify(clean) });
      }).then(function () { return removeOld('units', 'logos'); });
    } else if (part === 'news') {
      job = uploadPending('news', 'news', 'tin-tuc', S.news, 'anh', 'news:').then(function () {
        return api('save', { method: 'POST', query: { file: 'news' }, type: 'application/json', body: JSON.stringify(S.news) });
      }).then(function () { return removeOld('news', 'news'); });
    } else {
      job = api('save', { method: 'POST', query: { file: 'content' }, type: 'application/json', body: JSON.stringify(S.content) });
    }
    job.then(function () {
      setDirty(part, false); toast('Đã lưu và xuất bản lên website.');
      if (part === 'units') renderUnits(); if (part === 'news') renderNews();
    }).catch(function (err) { toast('Chưa lưu được: ' + err.message, true); })
      .then(function () { btns.forEach(function (b) { b.disabled = false; b.textContent = label; }); });
  }
  $$('[data-save]').forEach(function (b) { b.addEventListener('click', function () { save(b.dataset.save); }); });

  // ---------- Khởi động ----------
  var saved = load('ak');
  if (saved) {
    api('me', { pw: saved }).then(function (d) { S.key = saved; S.me = d.me; start(); }).catch(function () { S.key = null; store('ak', null); });
  }
})();
