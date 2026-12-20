<?php
// API cho trang quản trị Tết Chay An Lạc – Hòa Bình Xanh (chạy trên Hostinger, PHP 7.4+).
// Dữ liệu công khai: data/content.json, data/tin-tuc.json, data/don-vi.json, data/logos/, data/tin-tuc/
// Dữ liệu riêng tư (chặn bằng .htaccess): data/private/dang-ky.json, data/private/backups/
declare(strict_types=1);
// api-config.php không nằm trong GitHub (chứa mật khẩu). Thiếu file → khóa trang quản trị.
if (is_file(__DIR__ . '/api-config.php')) require __DIR__ . '/api-config.php';
if (!defined('ADMIN_PASSWORD')) define('ADMIN_PASSWORD', '');

date_default_timezone_set('Asia/Ho_Chi_Minh');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

const DATA = __DIR__ . '/data';
const PRIV = DATA . '/private';
const REGS = PRIV . '/dang-ky.json';
const CHECKINS = PRIV . '/checkin.json';
const VEGANCHEF = PRIV . '/vegan-chef.json';
const VC_ANH = PRIV . '/vegan-chef-anh';
const SAVE_FILES = ['content' => 'content.json', 'news' => 'tin-tuc.json', 'units' => 'don-vi.json'];
const UPLOAD_DIRS = ['logos' => 'logos', 'news' => 'tin-tuc', 'images' => 'hinh'];
const FOLDER_PERM = ['logos' => 'don-vi', 'news' => 'tin-tuc', 'images' => 'noi-dung'];
const NAME_RE = '/^[a-z0-9][a-z0-9-]{0,80}\.(webp|png|jpg)$/';
const STATUSES = ['moi', 'da-lien-he', 'hoan-tat', 'huy'];
const JSON_OUT = JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT;

function out(int $code, array $data): void {
  http_response_code($code);
  echo json_encode($data, JSON_UNESCAPED_UNICODE);
  exit;
}
function body(int $max): string {
  $b = file_get_contents('php://input', false, null, 0, $max + 1);
  if ($b === false) out(400, ['error' => 'Không đọc được dữ liệu gửi lên']);
  if (strlen($b) > $max) out(413, ['error' => 'Dữ liệu quá lớn']);
  return $b;
}
function requireMethod(string $m): void {
  if ($_SERVER['REQUEST_METHOD'] !== $m) out(405, ['error' => 'Sai phương thức']);
}
/* ---------- Tài khoản quản trị & phân quyền ----------
   - Mật khẩu chủ (ADMIN_PASSWORD trong api-config.php): toàn quyền, như trước đây.
   - Tài khoản phụ: lưu trong data/private/tai-khoan.json (mật khẩu đã băm), mỗi tài khoản có danh sách quyền.
     Đăng nhập xong nhận mã phiên "t_…" (hết hạn sau 12 giờ không dùng), gửi lại qua header X-Admin-Key. */
const PERMS = [
  'dang-ky' => 'Xem & xử lý đăng ký',
  'don-vi' => 'Đơn vị tham gia',
  'tin-tuc' => 'Tin tức & thông báo',
  'noi-dung' => 'Nội dung website',
  'thu-moi' => 'Tạo thư mời',
  'checkin' => 'Check-in & quay số trúng thưởng',
  'tai-khoan' => 'Quản lý tài khoản quản trị',
];
const USERS = PRIV . '/tai-khoan.json';
const SESS = PRIV . '/phien.json';
const SESSION_TTL = 43200;

function readJson(string $f): array {
  return is_file($f) ? (json_decode((string)file_get_contents($f), true) ?: []) : [];
}
function users(): array { return readJson(USERS); }
function saveUsers(array $u): void { writeAtomic(USERS, json_encode(array_values($u), JSON_OUT)); }
function findUser(string $u): ?array {
  foreach (users() as $x) if ($x['u'] === $u) return $x;
  return null;
}
function publicUser(array $x): array {
  return ['u' => $x['u'], 'name' => $x['name'], 'perms' => array_values($x['perms']), 'active' => !empty($x['active']), 'created' => $x['created'] ?? ''];
}
// Đọc - sửa - ghi file phiên trong khóa file
function withSessions(callable $fn) {
  $fp = fopen(SESS, 'c+');
  if (!$fp) out(500, ['error' => 'Không mở được file phiên']);
  flock($fp, LOCK_EX);
  $all = json_decode(stream_get_contents($fp) ?: '{}', true) ?: [];
  $now = time();
  foreach ($all as $k => $s) if (($s['exp'] ?? 0) < $now) unset($all[$k]);
  [$all, $res] = $fn($all);
  ftruncate($fp, 0); rewind($fp); fwrite($fp, json_encode($all ?: new stdClass())); fflush($fp);
  flock($fp, LOCK_UN); fclose($fp);
  return $res;
}
function dropSessionsOf(string $u): void {
  withSessions(function ($all) use ($u) { foreach ($all as $k => $s) if ($s['u'] === $u) unset($all[$k]); return [$all, null]; });
}
function deny(): void { usleep(600000); out(401, ['error' => 'Sai mật khẩu hoặc phiên đăng nhập đã hết hạn']); }
function auth(): array {
  $key = (string)($_SERVER['HTTP_X_ADMIN_KEY'] ?? '');
  if ($key === '') deny();
  if (ADMIN_PASSWORD !== '' && hash_equals(ADMIN_PASSWORD, $key)) {
    return ['u' => '', 'name' => 'Chủ quản trị', 'perms' => array_keys(PERMS), 'owner' => true];
  }
  if (strncmp($key, 't_', 2) !== 0) deny();
  $h = hash('sha256', $key);
  $u = withSessions(function ($all) use ($h) {
    if (!isset($all[$h])) return [$all, null];
    $all[$h]['exp'] = time() + SESSION_TTL;
    return [$all, $all[$h]['u']];
  });
  $x = $u ? findUser($u) : null;
  if (!$x || empty($x['active'])) deny();
  return ['u' => $x['u'], 'name' => $x['name'], 'perms' => array_values(array_intersect(array_keys(PERMS), $x['perms'])), 'owner' => false];
}
function requireAdmin(?string $perm = null): array {
  $me = auth();
  if ($perm !== null && !in_array($perm, $me['perms'], true)) {
    out(403, ['error' => 'Tài khoản của bạn không có quyền "' . (PERMS[$perm] ?? $perm) . '"']);
  }
  return $me;
}
// Địa chỉ thật của khách. Website chạy sau máy chủ trung gian (Caddy), nên REMOTE_ADDR luôn là địa chỉ nội bộ.
// Chỉ tin X-Forwarded-For khi yêu cầu đến từ mạng nội bộ, và lấy địa chỉ cuối (do Caddy ghi, khách không giả được).
function clientIp(): string {
  $ip = (string)($_SERVER['REMOTE_ADDR'] ?? '');
  $xff = (string)($_SERVER['HTTP_X_FORWARDED_FOR'] ?? '');
  if ($xff === '' || filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) return $ip;
  $parts = explode(',', $xff);
  $last = trim((string)end($parts));
  return filter_var($last, FILTER_VALIDATE_IP) ? $last : $ip;
}
function loginLimited(string $ip, bool $fail): bool {
  $file = PRIV . '/login-fail.json';
  $now = time();
  $data = readJson($file);
  foreach ($data as $k => $t) { $data[$k] = array_values(array_filter($t, function ($x) use ($now) { return $x > $now - 900; })); if (!$data[$k]) unset($data[$k]); }
  $k = hash('sha256', $ip);
  if ($fail) $data[$k][] = $now;
  file_put_contents($file, json_encode($data), LOCK_EX);
  return count($data[$k] ?? []) >= 10;
}
function writeAtomic(string $file, string $data): void {
  $tmp = $file . '.tmp' . bin2hex(random_bytes(4));
  if (file_put_contents($tmp, $data, LOCK_EX) === false || !rename($tmp, $file)) {
    @unlink($tmp);
    out(500, ['error' => 'Không ghi được file. Kiểm tra quyền ghi của thư mục data/.']);
  }
}
function backup(string $file, string $key): void {
  if (!is_file($file)) return;
  $dir = PRIV . '/backups';
  if (!is_dir($dir)) mkdir($dir, 0755, true);
  copy($file, "$dir/$key-" . date('Ymd-His') . '.json');
  $all = glob("$dir/$key-*.json") ?: [];
  rsort($all);
  foreach (array_slice($all, 50) as $old) @unlink($old);
}
// Đọc - sửa - ghi danh sách đăng ký trong một khóa file để không mất đăng ký mới.
function withRegs(callable $fn) { return withFile(REGS, $fn); }
function withFile(string $file, callable $fn) {
  $fp = fopen($file, 'c+');
  if (!$fp) out(500, ['error' => 'Không mở được file đăng ký']);
  flock($fp, LOCK_EX);
  $list = json_decode(stream_get_contents($fp) ?: '[]', true);
  if (!is_array($list)) $list = [];
  [$list, $result] = $fn($list);
  if ($list !== null) {
    ftruncate($fp, 0);
    rewind($fp);
    fwrite($fp, json_encode(array_values($list), JSON_OUT));
    fflush($fp);
  }
  flock($fp, LOCK_UN);
  fclose($fp);
  return $result;
}
// Gửi thêm một bản phiếu Vegan Chef sang Google Form của Ban Tổ chức (để bảng tính Google vẫn đủ đội).
const GFORM = [
  'gia-dinh' => '1FAIpQLScutaq-m04ARRw0w8ZIKojNeK7muh_10CuuVGSZAsyPaF6Dbw',
  'chuyen-nghiep' => '1FAIpQLSeGxeDZhlo_rUBJrIMPd0Sg1hCL7LXfwrUO_j5lSdDQefHlUQ',
];
const GFORM_CAMKET = [
  'the-le' => 'Đã đọc và đồng ý với thể lệ cuộc thi Vegan Chef',
  'nguyen-lieu' => 'Cam kết sử dụng nguyên liệu chay, an toàn và phù hợp quy định của cuộc thi',
  'hinh-anh' => 'Đồng ý cho BTC sử dụng hình ảnh, thông tin của đội thi cho mục đích truyền thông của cuộc thi',
];
function sendToGoogleForm(array $x): string {
  $id = GFORM[$x['bang']] ?? null;
  if (!$id || !function_exists('curl_init')) return 'loi: không cấu hình';
  $f = [
    'entry.877086558' => $x['tenDoi'], 'entry.1498135098' => $x['doiTruong'], 'entry.771369323' => $x['namSinh'],
    'entry.1012153702' => $x['ngheNghiep'], 'entry.1173913880' => $x['dienThoai'], 'entry.907188876' => $x['email'],
    'entry.1159846484' => $x['soThanhVien'], 'entry.1722423622' => $x['doTuoi'], 'entry.677230470' => $x['diaChi'],
    'entry.1152484489' => $x['quanHuyen'], 'entry.1055436696' => $x['tinhThanh'],
    'entry.1879087818' => $x['monAn'], 'entry.1869034279' => $x['yTuong'], 'pageHistory' => '0,1,2', 'fvv' => '1',
  ];
  if ($x['bang'] === 'chuyen-nghiep' && $x['loaiHinh'] !== '') $f['entry.1894159055'] = $x['loaiHinh'];
  $body = http_build_query($f);
  foreach ($x['camKet'] ?? [] as $k) if (isset(GFORM_CAMKET[$k])) $body .= '&' . http_build_query(['entry.951686536' => GFORM_CAMKET[$k]]);
  $ch = curl_init("https://docs.google.com/forms/d/e/$id/formResponse");
  curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 12,
    CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_USERAGENT => 'Mozilla/5.0 (tetchayanlac.com)']);
  $html = curl_exec($ch);
  $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
  curl_close($ch);
  if ($html === false) return 'loi: không kết nối được Google';
  if ($code === 200) return 'ok';
  if ($code === 401) return 'loi: Google Form đang bắt đăng nhập (tắt "Giới hạn 1 câu trả lời" trong cài đặt form)';
  return 'loi: Google trả mã ' . $code;
}
function rateLimited(string $ip, int $max = 5): bool {
  $file = PRIV . '/rate.json';
  $now = time();
  $data = is_file($file) ? (json_decode((string)file_get_contents($file), true) ?: []) : [];
  foreach ($data as $k => $times) {
    $data[$k] = array_values(array_filter($times, function ($t) use ($now) { return $t > $now - 600; }));
    if (!$data[$k]) unset($data[$k]);
  }
  $key = hash('sha256', $ip);
  $hit = count($data[$key] ?? []) >= $max;
  if (!$hit) $data[$key][] = $now;
  file_put_contents($file, json_encode($data), LOCK_EX);
  return $hit;
}

foreach ([DATA, PRIV, DATA . '/logos', DATA . '/tin-tuc', DATA . '/hinh'] as $d) {
  if (!is_dir($d)) mkdir($d, 0755, true);
}
if (!is_file(PRIV . '/.htaccess')) {
  file_put_contents(PRIV . '/.htaccess', "<IfModule mod_authz_core.c>\nRequire all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\nDeny from all\n</IfModule>\n");
}

$action = (string)($_GET['action'] ?? '');

switch ($action) {
  // ---------- Công khai: ảnh banner trang chủ (đổi trong Quản trị → Banner trang chủ) ----------
  case 'banner':
    $c = json_decode((string)@file_get_contents(DATA . '/content.json'), true);
    $b = is_array($c['hero']['banner'] ?? null) ? $c['hero']['banner'] : [];
    $nho = !empty($_GET['nho']);
    $ds = [$b['anh'] ?? '', 'data/hinh/banner-trang-chu-2026-v2' . ($nho && empty($b['anh']) ? '-sm' : '') . '.webp'];
    if ($nho) array_unshift($ds, $b['anhNho'] ?? '');
    foreach ($ds as $f) {
      if (is_string($f) && preg_match('#^data/hinh/[a-z0-9][a-z0-9-]{0,80}\.(webp|png|jpg)$#D', $f) && is_file(__DIR__ . '/' . $f)) {
        header_remove('Content-Type');
        header('Location: ' . $f, true, 302);
        exit;
      }
    }
    out(404, ['error' => 'Chưa có ảnh banner']);

  // ---------- Công khai: gửi đăng ký ----------
  case 'register':
    requireMethod('POST');
    $in = json_decode(body(20000), true);
    if (!is_array($in)) out(400, ['error' => 'Dữ liệu không hợp lệ']);
    if (!empty($in['website'])) out(200, ['ok' => true]); // bẫy bot
    $content = json_decode((string)@file_get_contents(DATA . '/content.json'), true) ?: [];
    if (isset($content['dangKyMo']) && $content['dangKyMo'] === false) out(403, ['error' => 'Cổng đăng ký đã đóng']);
    $s = function (string $k, int $n) use ($in): string { return mb_substr(trim((string)($in[$k] ?? '')), 0, $n); };
    $reg = [
      'id' => bin2hex(random_bytes(6)),
      'thoiGian' => date('c'),
      'hoTen' => $s('name', 120),
      'dienThoai' => $s('phone', 30),
      'email' => $s('email', 120),
      'quanTam' => $s('interest', 40),
      'loiNhan' => $s('message', 2000),
      'trangThai' => 'moi',
      'ghiChu' => '',
    ];
    if ($reg['hoTen'] === '' || !preg_match('/^[0-9 +.]{9,15}$/', $reg['dienThoai'])) {
      out(400, ['error' => 'Vui lòng nhập họ tên và số điện thoại hợp lệ']);
    }
    if (rateLimited(clientIp())) out(429, ['error' => 'Bạn gửi quá nhiều lần, vui lòng thử lại sau ít phút']);
    withRegs(function ($list) use ($reg) { $list[] = $reg; return [$list, null]; });
    out(200, ['ok' => true]);

  // ---------- Quản trị ----------
  case 'login':
    $in = $_SERVER['REQUEST_METHOD'] === 'POST' ? (json_decode(body(5000), true) ?: []) : [];
    $user = strtolower(trim((string)($in['username'] ?? '')));
    if ($user === '') {
      // Đăng nhập bằng mật khẩu chủ (gửi qua header như trước)
      $me = requireAdmin();
      out(200, ['ok' => true, 'me' => $me]);
    }
    $ip = clientIp();
    if (loginLimited($ip, false)) out(429, ['error' => 'Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.']);
    $x = findUser($user);
    if (!$x || empty($x['active']) || !password_verify((string)($in['password'] ?? ''), $x['hash'])) {
      loginLimited($ip, true);
      usleep(600000);
      out(401, ['error' => 'Sai tên đăng nhập hoặc mật khẩu']);
    }
    $token = 't_' . bin2hex(random_bytes(24));
    $h = hash('sha256', $token);
    withSessions(function ($all) use ($h, $user) { $all[$h] = ['u' => $user, 'exp' => time() + SESSION_TTL]; return [$all, null]; });
    out(200, ['ok' => true, 'token' => $token, 'me' => ['u' => $x['u'], 'name' => $x['name'], 'perms' => array_values(array_intersect(array_keys(PERMS), $x['perms'])), 'owner' => false]]);

  case 'me':
    out(200, ['ok' => true, 'me' => requireAdmin(), 'permNames' => PERMS]);

  case 'logout':
    $key = (string)($_SERVER['HTTP_X_ADMIN_KEY'] ?? '');
    if (strncmp($key, 't_', 2) === 0) {
      $h = hash('sha256', $key);
      withSessions(function ($all) use ($h) { unset($all[$h]); return [$all, null]; });
    }
    out(200, ['ok' => true]);

  case 'users':
    requireAdmin('tai-khoan');
    out(200, ['items' => array_map('publicUser', users()), 'permNames' => PERMS]);

  case 'user-save':
    requireMethod('POST');
    $me = requireAdmin('tai-khoan');
    $in = json_decode(body(5000), true);
    if (!is_array($in)) out(400, ['error' => 'Dữ liệu không hợp lệ']);
    $u = strtolower(trim((string)($in['u'] ?? '')));
    if (!preg_match('/^[a-z0-9._-]{3,32}$/', $u)) out(400, ['error' => 'Tên đăng nhập 3–32 ký tự: chữ thường không dấu, số, dấu chấm, gạch']);
    $perms = array_values(array_intersect(array_keys(PERMS), (array)($in['perms'] ?? [])));
    $active = !empty($in['active']);
    $pass = (string)($in['password'] ?? '');
    if ($pass !== '' && mb_strlen($pass) < 8) out(400, ['error' => 'Mật khẩu cần ít nhất 8 ký tự']);
    if ($u === $me['u'] && (!$active || !in_array('tai-khoan', $perms, true))) out(400, ['error' => 'Không thể tự khóa hoặc tự bỏ quyền quản lý tài khoản của chính mình']);
    $list = users();
    $idx = null;
    foreach ($list as $i => $x) if ($x['u'] === $u) $idx = $i;
    if (!empty($in['isNew']) && $idx !== null) out(400, ['error' => 'Tên đăng nhập đã có người dùng']);
    if ($idx === null) {
      if ($pass === '') out(400, ['error' => 'Cần đặt mật khẩu cho tài khoản mới']);
      $list[] = ['u' => $u, 'name' => '', 'hash' => '', 'perms' => [], 'active' => true, 'created' => date('c')];
      $idx = count($list) - 1;
    }
    $list[$idx]['name'] = mb_substr(trim((string)($in['name'] ?? '')), 0, 80) ?: $u;
    $list[$idx]['perms'] = $perms;
    $list[$idx]['active'] = $active;
    if ($pass !== '') $list[$idx]['hash'] = password_hash($pass, PASSWORD_DEFAULT);
    saveUsers($list);
    if ($pass !== '' || !$active) dropSessionsOf($u);
    out(200, ['ok' => true]);

  case 'user-delete':
    requireMethod('POST');
    $me = requireAdmin('tai-khoan');
    $in = json_decode(body(2000), true) ?: [];
    $u = (string)($in['u'] ?? '');
    if ($u === $me['u']) out(400, ['error' => 'Không thể xóa tài khoản đang dùng']);
    saveUsers(array_filter(users(), function ($x) use ($u) { return $x['u'] !== $u; }));
    dropSessionsOf($u);
    out(200, ['ok' => true]);

  case 'change-password':
    requireMethod('POST');
    $me = requireAdmin();
    if (!empty($me['owner'])) out(400, ['error' => 'Mật khẩu chủ đổi bằng lệnh dat-mat-khau.sh trên máy chủ']);
    $in = json_decode(body(2000), true) ?: [];
    $x = findUser($me['u']);
    if (!$x || !password_verify((string)($in['old'] ?? ''), $x['hash'])) out(400, ['error' => 'Mật khẩu hiện tại không đúng']);
    $new = (string)($in['new'] ?? '');
    if (mb_strlen($new) < 8) out(400, ['error' => 'Mật khẩu mới cần ít nhất 8 ký tự']);
    $list = users();
    foreach ($list as $i => $y) if ($y['u'] === $me['u']) $list[$i]['hash'] = password_hash($new, PASSWORD_DEFAULT);
    saveUsers($list);
    out(200, ['ok' => true]);

  case 'save':
    requireMethod('POST');
    $key = (string)($_GET['file'] ?? '');
    if (!isset(SAVE_FILES[$key])) out(400, ['error' => 'Không rõ loại dữ liệu']);
    requireAdmin(['content' => 'noi-dung', 'news' => 'tin-tuc', 'units' => 'don-vi'][$key]);
    $data = json_decode(body(10000000));
    if (json_last_error() !== JSON_ERROR_NONE) out(400, ['error' => 'Dữ liệu JSON lỗi']);
    if ($key === 'content' ? !is_object($data) : !is_array($data)) out(400, ['error' => 'Sai cấu trúc dữ liệu']);
    $file = DATA . '/' . SAVE_FILES[$key];
    backup($file, $key);
    writeAtomic($file, json_encode($data, JSON_OUT));
    out(200, ['ok' => true]);

  case 'upload':
    requireMethod('POST');
    requireAdmin(FOLDER_PERM[(string)($_GET['folder'] ?? '')] ?? 'noi-dung');
    $dir = UPLOAD_DIRS[(string)($_GET['folder'] ?? '')] ?? null;
    $name = (string)($_GET['name'] ?? '');
    if (!$dir || !preg_match(NAME_RE, $name)) out(400, ['error' => 'Tên file không hợp lệ']);
    $bytes = body(3000000);
    $info = @getimagesizefromstring($bytes);
    if (!$info || !in_array($info['mime'], ['image/webp', 'image/png', 'image/jpeg'], true)) out(400, ['error' => 'File không phải ảnh hợp lệ']);
    writeAtomic(DATA . "/$dir/$name", $bytes);
    out(200, ['ok' => true]);

  case 'upload-tai-lieu': // Tài liệu công khai (Quy chế cuộc thi…): PDF hoặc Word, lưu ở data/tai-lieu/
    requireMethod('POST');
    requireAdmin('noi-dung');
    $name = (string)($_GET['name'] ?? '');
    if (!preg_match('/^[a-z0-9][a-z0-9-]{0,80}\.(pdf|docx|doc)$/', $name)) out(400, ['error' => 'Chỉ nhận file PDF hoặc Word (.pdf, .docx, .doc)']);
    $bytes = body(20000000);
    $ext = pathinfo($name, PATHINFO_EXTENSION);
    $magic = ['pdf' => "%PDF-", 'docx' => "PK\x03\x04", 'doc' => "\xD0\xCF\x11\xE0"][$ext];
    if (strncmp($bytes, $magic, strlen($magic)) !== 0) out(400, ['error' => 'File không đúng định dạng ' . strtoupper($ext)]);
    $dir = DATA . '/tai-lieu';
    if (!is_dir($dir) && !mkdir($dir, 0755, true)) out(500, ['error' => 'Không tạo được thư mục data/tai-lieu']);
    writeAtomic("$dir/$name", $bytes);
    out(200, ['ok' => true, 'file' => "data/tai-lieu/$name"]);

  case 'delete-file':
    requireMethod('POST');
    requireAdmin(FOLDER_PERM[(string)($_GET['folder'] ?? '')] ?? 'noi-dung');
    $dir = UPLOAD_DIRS[(string)($_GET['folder'] ?? '')] ?? null;
    $name = (string)($_GET['name'] ?? '');
    if (!$dir || !preg_match(NAME_RE, $name)) out(400, ['error' => 'Tên file không hợp lệ']);
    @unlink(DATA . "/$dir/$name");
    out(200, ['ok' => true]);

  case 'thu-moi-nen':
    // Nền thư mời (chưa có tên khách) – chỉ quản trị mới tải được, dùng cho trang thu-moi.html
    requireAdmin('thu-moi');
    $f = DATA . '/private/thu-moi-nen.jpg';
    if (!is_file($f)) out(404, ['error' => 'Chưa có nền thư mời trên máy chủ']);
    header_remove('Content-Type');
    header('Content-Type: image/jpeg');
    header('Cache-Control: private, no-store');
    header('Content-Length: ' . filesize($f));
    readfile($f);
    exit;

  case 'registrations':
    requireAdmin('dang-ky');
    $list = is_file(REGS) ? (json_decode((string)file_get_contents(REGS), true) ?: []) : [];
    out(200, ['items' => $list]);

  case 'registration-update':
    requireMethod('POST');
    requireAdmin('dang-ky');
    $in = json_decode(body(20000), true);
    if (!is_array($in) || empty($in['id'])) out(400, ['error' => 'Thiếu mã đăng ký']);
    $found = withRegs(function ($list) use ($in) {
      foreach ($list as $i => $r) {
        if (($r['id'] ?? '') !== $in['id']) continue;
        if (!empty($in['xoa'])) { unset($list[$i]); return [$list, true]; }
        if (isset($in['trangThai']) && in_array($in['trangThai'], STATUSES, true)) $list[$i]['trangThai'] = $in['trangThai'];
        if (isset($in['ghiChu'])) $list[$i]['ghiChu'] = mb_substr((string)$in['ghiChu'], 0, 1000);
        return [$list, true];
      }
      return [null, false];
    });
    if (!$found) out(404, ['error' => 'Không tìm thấy đăng ký']);
    out(200, ['ok' => true]);

  // ---------- Đăng ký thi Vegan Chef (công khai) ----------
  case 'veganchef':
    // Phiếu theo Quy chế 12/12/2026 (Điều 7): đội, danh sách thành viên, 02 món (kèm ảnh nếu có), thiết bị điện.
    requireMethod('POST');
    $in = json_decode(body(6000000), true);
    if (!is_array($in)) out(400, ['error' => 'Dữ liệu không hợp lệ']);
    if (!empty($in['website'])) out(200, ['ok' => true, 'ma' => '---']); // bẫy bot
    $content = json_decode((string)@file_get_contents(DATA . '/content.json'), true) ?: [];
    $vcCfg = $content['veganChef'] ?? [];
    if (($vcCfg['hien'] ?? true) === false) out(403, ['error' => 'Cuộc thi hiện chưa mở đăng ký']);
    if (($vcCfg['mo'] ?? true) === false) out(403, ['error' => 'Đã hết hạn đăng ký cuộc thi']);
    $han = trim((string)($vcCfg['hanCuoi'] ?? ''));
    if ($han !== '' && ($ts = strtotime($han)) && time() > $ts) out(403, ['error' => 'Đã hết hạn đăng ký cuộc thi (' . ($vcCfg['hanDangKy'] ?? $han) . ')']);
    $s = function ($v, int $n): string { return mb_substr(trim(is_scalar($v) ? (string)$v : ''), 0, $n); };
    $bang = ($in['bang'] ?? '') === 'chuyen-nghiep' ? 'chuyen-nghiep' : 'gia-dinh';
    // Đóng riêng từng bảng (Quản trị → Cuộc thi Vegan Chef)
    if (($vcCfg[$bang === 'chuyen-nghiep' ? 'moChuyenNghiep' : 'moGiaDinh'] ?? true) === false)
      out(403, ['error' => 'Bảng Bếp Chay ' . ($bang === 'chuyen-nghiep' ? 'Chuyên nghiệp' : 'Gia đình') . ' đã đóng đăng ký']);
    $sdt = preg_replace('/[^0-9]/', '', (string)($in['dienThoai'] ?? ''));
    if (strpos($sdt, '84') === 0 && strlen($sdt) === 11) $sdt = '0' . substr($sdt, 2);
    $miss = [];
    $tv = [];
    foreach (array_slice(is_array($in['thanhVien'] ?? null) ? array_values($in['thanhVien']) : [], 0, 4) as $i => $m) {
      if (!is_array($m)) continue;
      $r = ['ten' => $s($m['ten'] ?? '', 80), 'namSinh' => $s($m['namSinh'] ?? '', 4), 'ngheNghiep' => $s($m['ngheNghiep'] ?? '', 120),
        'vaiTro' => $s($m['vaiTro'] ?? '', 60), 'diUng' => $s($m['diUng'] ?? '', 200)];
      if ($i === 0 && $r['ten'] === '') $r['ten'] = $s($in['doiTruong'] ?? '', 80);
      if ($r['ten'] === '' || $r['ngheNghiep'] === '' || $r['vaiTro'] === '' || !preg_match('/^(19|20)\d\d$/', $r['namSinh'])) $miss[] = 'đủ thông tin thành viên ' . ($i + 1);
      $tv[] = $r;
    }
    if (count($tv) < 2) $miss[] = 'ít nhất 2 thành viên';
    $mon = [];
    $anhMoi = [];
    foreach (['monChinh' => 'món chính', 'monTrangMieng' => 'món tráng miệng hoặc khai vị'] as $k => $lbl) {
      $m = is_array($in[$k] ?? null) ? $in[$k] : [];
      $mon[$k] = ['ten' => $s($m['ten'] ?? '', 150), 'thanhPhan' => $s($m['thanhPhan'] ?? '', 800), 'yTuong' => $s($m['yTuong'] ?? '', 2000), 'anh' => ''];
      if ($mon[$k]['ten'] === '' || $mon[$k]['thanhPhan'] === '' || $mon[$k]['yTuong'] === '') $miss[] = 'đủ thông tin ' . $lbl;
      $a = is_string($m['anh'] ?? null) ? $m['anh'] : '';
      if ($a !== '') {
        if (!preg_match('#^data:image/(jpeg|png|webp);base64,#', $a)) out(400, ['error' => 'Ảnh ' . $lbl . ' không hợp lệ']);
        $bin = base64_decode(substr($a, strpos($a, ',') + 1), true);
        $info = $bin !== false ? @getimagesizefromstring($bin) : false;
        $ext = $info ? ([IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png', IMAGETYPE_WEBP => 'webp'][$info[2]] ?? '') : '';
        if ($ext === '') out(400, ['error' => 'Ảnh ' . $lbl . ' không hợp lệ']);
        if (strlen($bin) > 2500000) out(413, ['error' => 'Ảnh ' . $lbl . ' quá lớn']);
        $anhMoi[$k] = [$bin, $ext];
      }
    }
    $rec = [
      'v' => 2, 'bang' => $bang, 'tenDoi' => $s($in['tenDoi'] ?? '', 120), 'doiTruong' => $s($in['doiTruong'] ?? '', 80),
      'dienThoai' => $sdt, 'email' => $s($in['email'] ?? '', 120), 'thanhVien' => $tv, 'soThanhVien' => (string)count($tv),
      'monChinh' => $mon['monChinh'], 'monTrangMieng' => $mon['monTrangMieng'],
      'monAn' => 'Món chính: ' . $mon['monChinh']['ten'] . ' · Tráng miệng/khai vị: ' . $mon['monTrangMieng']['ten'],
      'thietBi' => $s($in['thietBi'] ?? '', 800),
      'camKet' => array_values(array_intersect(['quy-che', 'nguyen-lieu', 'hinh-anh'], (array)($in['camKet'] ?? []))),
    ];
    if ($rec['tenDoi'] === '') $miss[] = 'tên đội';
    if ($rec['doiTruong'] === '') $miss[] = 'họ tên trưởng đội';
    if (!preg_match('/^0[0-9]{9}$/', $sdt)) $miss[] = 'điện thoại 10 số';
    if (!filter_var($rec['email'], FILTER_VALIDATE_EMAIL)) $miss[] = 'email đúng định dạng';
    if ($rec['thietBi'] === '') $miss[] = 'danh mục thiết bị điện';
    // Cam kết "đã đọc Quy chế" chỉ bắt buộc khi Quy chế đang hiện trên website
    $qcCfg = $vcCfg['quyChe'] ?? [];
    $canKet = ($qcCfg['hien'] ?? false) === true && trim((string)($qcCfg['file'] ?? '')) !== '' ? ['quy-che', 'nguyen-lieu', 'hinh-anh'] : ['nguyen-lieu', 'hinh-anh'];
    if (array_diff($canKet, $rec['camKet'])) $miss[] = 'đủ ' . count($canKet) . ' cam kết';
    if ($miss) out(400, ['error' => 'Vui lòng điền/chọn: ' . implode('; ', array_unique($miss))]);
    if (rateLimited('veganchef:' . clientIp(), 10)) out(429, ['error' => 'Bạn gửi quá nhiều lần, vui lòng thử lại sau ít phút']);
    $res = withFile(VEGANCHEF, function ($list) use ($rec, $anhMoi) {
      $luuAnh = function (string $id, array &$r) use ($anhMoi) {
        if (!$anhMoi) return;
        if (!is_dir(VC_ANH)) mkdir(VC_ANH, 0750, true);
        foreach ($anhMoi as $k => $a) {
          $ten = $id . '-' . ($k === 'monChinh' ? 'chinh' : 'trang-mieng');
          foreach (glob(VC_ANH . '/' . $ten . '.*') ?: [] as $old) @unlink($old);
          file_put_contents(VC_ANH . '/' . $ten . '.' . $a[1], $a[0]);
          $r[$k]['anh'] = $ten . '.' . $a[1];
        }
      };
      foreach ($list as $i => $x) {
        if ($x['bang'] === $rec['bang'] && $x['dienThoai'] === $rec['dienThoai']) {
          $r = $rec;
          foreach (['monChinh', 'monTrangMieng'] as $k) if (!isset($anhMoi[$k])) $r[$k]['anh'] = $x[$k]['anh'] ?? '';
          $luuAnh($x['id'], $r);
          $list[$i] = array_merge($x, $r, ['capNhat' => date('c')]);
          return [$list, ['ma' => $x['ma'], 'cu' => true]];
        }
      }
      $n = 1;
      foreach ($list as $x) if ($x['bang'] === $rec['bang'] && (int)substr($x['ma'], 3) >= $n) $n = (int)substr($x['ma'], 3) + 1;
      $ma = ($rec['bang'] === 'chuyen-nghiep' ? 'CN' : 'GD') . '-' . str_pad((string)$n, 3, '0', STR_PAD_LEFT);
      $id = bin2hex(random_bytes(6));
      $r = $rec;
      $luuAnh($id, $r);
      $list[] = ['id' => $id, 'ma' => $ma, 'thoiGian' => date('c')] + $r + ['trangThai' => 'moi', 'ghiChu' => ''];
      return [$list, ['ma' => $ma, 'cu' => false]];
    });
    // Phiếu theo mẫu mới không gửi sang Google Form cũ (câu hỏi không còn khớp Quy chế).
    out(200, ['ok' => true] + $res);

  case 'veganchef-anh':
    requireAdmin('dang-ky');
    $f = (string)($_GET['f'] ?? '');
    if (!preg_match('/^[a-f0-9]{12}-(chinh|trang-mieng)\.(jpg|png|webp)$/', $f) || !is_file(VC_ANH . '/' . $f)) out(404, ['error' => 'Không có ảnh']);
    header('Content-Type: ' . ['jpg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp'][pathinfo($f, PATHINFO_EXTENSION)]);
    header('Cache-Control: private, max-age=3600');
    readfile(VC_ANH . '/' . $f);
    exit;

  case 'veganchef-list':
    requireAdmin('dang-ky');
    out(200, ['items' => readJson(VEGANCHEF)]);

  case 'veganchef-resend':
    requireMethod('POST');
    requireAdmin('dang-ky');
    $in = json_decode(body(2000), true) ?: [];
    $ids = (array)($in['ids'] ?? []);
    $items = array_values(array_filter(readJson(VEGANCHEF), function ($x) use ($ids) { return in_array($x['id'], $ids, true) && ($x['v'] ?? 1) !== 2; }));
    $done = [];
    foreach ($items as $x) $done[$x['id']] = sendToGoogleForm($x);
    withFile(VEGANCHEF, function ($list) use ($done) {
      foreach ($list as $i => $x) if (isset($done[$x['id']])) { $list[$i]['googleForm'] = $done[$x['id']]; $list[$i]['googleFormLuc'] = date('c'); }
      return [$list, null];
    });
    out(200, ['ok' => true, 'ketQua' => $done]);

  case 'veganchef-update':
    requireMethod('POST');
    requireAdmin('dang-ky');
    $in = json_decode(body(5000), true) ?: [];
    $found = withFile(VEGANCHEF, function ($list) use ($in) {
      foreach ($list as $i => $x) {
        if ($x['id'] !== ($in['id'] ?? '')) continue;
        if (!empty($in['xoa'])) { foreach (glob(VC_ANH . '/' . $x['id'] . '-*') ?: [] as $f) @unlink($f); unset($list[$i]); return [$list, true]; }
        if (isset($in['trangThai']) && in_array($in['trangThai'], ['moi', 'da-lien-he', 'xac-nhan', 'huy'], true)) $list[$i]['trangThai'] = $in['trangThai'];
        if (isset($in['ghiChu'])) $list[$i]['ghiChu'] = mb_substr((string)$in['ghiChu'], 0, 1000);
        return [$list, true];
      }
      return [null, false];
    });
    if (!$found) out(404, ['error' => 'Không tìm thấy đăng ký']);
    out(200, ['ok' => true]);

  // ---------- Check-in nhận số may mắn (công khai) ----------
  case 'checkin':
    requireMethod('POST');
    $in = json_decode(body(5000), true);
    if (!is_array($in)) out(400, ['error' => 'Dữ liệu không hợp lệ']);
    if (!empty($in['website'])) out(200, ['ok' => true, 'so' => 0]); // bẫy bot
    $content = json_decode((string)@file_get_contents(DATA . '/content.json'), true) ?: [];
    if (($content['checkIn']['mo'] ?? true) === false) out(403, ['error' => 'Chương trình check-in hiện đang tạm đóng']);
    $ten = mb_substr(trim((string)($in['ten'] ?? '')), 0, 80);
    $sdt = preg_replace('/[^0-9]/', '', (string)($in['sdt'] ?? ''));
    if (strpos($sdt, '84') === 0 && strlen($sdt) === 11) $sdt = '0' . substr($sdt, 2);
    $link = mb_substr(trim((string)($in['link'] ?? '')), 0, 300);
    if ($link !== '' && !preg_match('#^https?://#i', $link)) $link = '';
    if ($ten === '') out(400, ['error' => 'Vui lòng nhập họ tên']);
    if (!preg_match('/^0[0-9]{9}$/', $sdt)) out(400, ['error' => 'Số điện thoại chưa đúng (10 số, ví dụ 0903404504)']);
    $ngay = date('Y-m-d');
    // Chống phá: một địa chỉ mạng lấy tối đa 500 lượt / 10 phút (wifi sự kiện có thể dùng chung địa chỉ)
    if (rateLimited('checkin:' . clientIp(), 500)) out(429, ['error' => 'Có quá nhiều lượt đăng ký từ mạng này, vui lòng thử lại sau ít phút']);
    $res = withFile(CHECKINS, function ($list) use ($ten, $sdt, $link, $ngay) {
      foreach ($list as $c) {
        if ($c['ngay'] === $ngay && $c['sdt'] === $sdt) return [null, ['so' => $c['so'], 'ngay' => $ngay, 'ten' => $c['ten'], 'cu' => true]];
      }
      $so = 1;
      foreach ($list as $c) if ($c['ngay'] === $ngay && $c['so'] >= $so) $so = $c['so'] + 1;
      $list[] = ['id' => bin2hex(random_bytes(6)), 'ngay' => $ngay, 'so' => $so, 'ten' => $ten, 'sdt' => $sdt, 'link' => $link,
        'thoiGian' => date('c'), 'trung' => null, 'daNhan' => false];
      return [$list, ['so' => $so, 'ngay' => $ngay, 'ten' => $ten, 'cu' => false]];
    });
    out(200, ['ok' => true] + $res);

  // ---------- Check-in: quản trị ----------
  case 'checkins':
    requireAdmin('checkin');
    $all = readJson(CHECKINS);
    $days = [];
    foreach ($all as $c) $days[$c['ngay']] = ($days[$c['ngay']] ?? 0) + 1;
    ksort($days);
    $ngay = (string)($_GET['ngay'] ?? date('Y-m-d'));
    out(200, ['ngay' => $ngay, 'homNay' => date('Y-m-d'), 'days' => $days,
      'items' => array_values(array_filter($all, function ($c) use ($ngay) { return $c['ngay'] === $ngay; }))]);

  case 'checkin-draw':
    requireMethod('POST');
    $me = requireAdmin('checkin');
    $in = json_decode(body(2000), true) ?: [];
    $ngay = (string)($in['ngay'] ?? date('Y-m-d'));
    $giai = mb_substr(trim((string)($in['giai'] ?? '')), 0, 80) ?: 'Giải may mắn';
    $win = withFile(CHECKINS, function ($list) use ($ngay, $giai, $me) {
      $pool = [];
      foreach ($list as $i => $c) if ($c['ngay'] === $ngay && empty($c['trung'])) $pool[] = $i;
      if (!$pool) return [null, null];
      $i = $pool[random_int(0, count($pool) - 1)];
      $list[$i]['trung'] = ['giai' => $giai, 'luc' => date('c'), 'boi' => $me['name']];
      return [$list, $list[$i] + ['conLai' => count($pool) - 1]];
    });
    if (!$win) out(400, ['error' => 'Không còn số nào để quay trong ngày này']);
    out(200, ['ok' => true, 'winner' => $win]);

  case 'checkin-update':
    requireMethod('POST');
    requireAdmin('checkin');
    $in = json_decode(body(2000), true) ?: [];
    $found = withFile(CHECKINS, function ($list) use ($in) {
      foreach ($list as $i => $c) {
        if ($c['id'] !== ($in['id'] ?? '')) continue;
        if (array_key_exists('daNhan', $in)) $list[$i]['daNhan'] = (bool)$in['daNhan'];
        if (!empty($in['huyTrung'])) { $list[$i]['trung'] = null; $list[$i]['daNhan'] = false; }
        if (!empty($in['xoa'])) unset($list[$i]);
        return [$list, true];
      }
      return [null, false];
    });
    if (!$found) out(404, ['error' => 'Không tìm thấy lượt check-in']);
    out(200, ['ok' => true]);

  default:
    out(404, ['error' => 'Không có chức năng này']);
}
