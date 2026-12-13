process.env.ALLOW_MEMORY_DB = 'true';
process.env.VERCEL = '1'; // Prevent standalone app.listen() on import
process.env.EMAIL_PROVIDER = 'console';
process.env.EMAIL_CAPTURE = 'true';
process.env.EMAIL_SILENT = 'true';
process.env.APP_URL = 'https://flippedclassroom.site/dev';

import http from 'http';
import jwt from 'jsonwebtoken';
import app from './src/index';
import { connectDB } from './src/config/db';
import { seedData } from './src/seeder';
import { User } from './src/models/User';
import { computeClientHashOnServer } from './src/utils/crypto';
import { generateInitialPassword } from './src/utils/passwordGenerator';
import { renderWelcomeEmail } from './src/templates/welcomeEmail';
import { getCapturedEmails, clearCapturedEmails } from './src/services/emailService';

const JWT_SECRET = process.env.JWT_SECRET || 'flipped_classroom_secret_jwt_key_2026_super_secure';

function createToken(userId: any): string {
  return jwt.sign({ id: userId.toString() }, JWT_SECRET, { expiresIn: '1d' });
}

function extractPasswordFromEmailText(text: string): string {
  const match = text.match(/Mật khẩu khởi tạo:\s*(\S+)/);
  return match ? match[1].trim() : '';
}

async function runWelcomeEmailTests() {
  console.log('========================================================================');
  console.log('🧪 BẮT ĐẦU KIỂM THỬ: EMAIL THÔNG BÁO / KÍCH HOẠT TÀI KHOẢN (ADMIN)');
  console.log('========================================================================\n');

  let passed = 0;
  let total = 0;

  function assert(condition: boolean, testName: string) {
    total++;
    if (condition) {
      console.log(`✅ [PASS ${total}] ${testName}`);
      passed++;
    } else {
      console.error(`❌ [FAIL ${total}] ${testName}`);
    }
  }

  // --- KHỐI 1: UNIT TESTS CHO PASSWORD GENERATOR & EMAIL TEMPLATE ---
  console.log('--- KHỐI 1: PASSWORD GENERATOR & HTML ESCAPING ---');
  const genPwd = generateInitialPassword(10);
  assert(genPwd.length === 10, `generateInitialPassword(10) có độ dài 10 (${genPwd})`);
  assert(/[A-Z]/.test(genPwd) && /[a-z]/.test(genPwd) && /[0-9]/.test(genPwd) && /[@#$%&*!]/.test(genPwd), 'Mật khẩu sinh tự động chứa đủ chữ hoa, chữ thường, số và ký tự đặc biệt');
  assert(!/[0O1lI]/.test(genPwd), 'Mật khẩu sinh tự động loại bỏ các ký tự dễ nhầm lẫn (0, O, 1, l, I)');

  const xssRendered = renderWelcomeEmail({
    fullName: '<script>alert("xss")</script> & Nguyễn A',
    email: 'xss.test@gmail.com',
    role: 'student',
    initialPassword: 'Abc<123>&!',
    loginUrl: 'https://flippedclassroom.site/dev/dang-nhap',
    profileUrl: 'https://flippedclassroom.site/dev/tai-khoan',
  });
  assert(!xssRendered.html.includes('<script>'), 'Template HTML đã escape thẻ <script> an toàn');
  assert(xssRendered.html.includes('&lt;script&gt;'), 'Template HTML giữ nguyên nội dung sau khi escape');
  assert(xssRendered.html.includes('https://flippedclassroom.site/dev/dang-nhap'), 'Template HTML chứa đúng link đăng nhập theo APP_URL');

  const TEST_EMAILS = [
    'new.teacher.auto@gmail.com',
    'student.manual.email@gmail.com',
    'legacy.noemail@gmail.com',
    'smtp.fail.user@gmail.com',
    'hash.reject@gmail.com',
  ];

  // --- KHỐI 2: KHỞI ĐỘNG HTTP SERVER & SEED IN-MEMORY DB ---
  await connectDB();
  await seedData(false);
  await User.deleteMany({ email: { $in: TEST_EMAILS } });

  const admin = await User.findOne({ email: 'hailua112003@gmail.com' });
  const teacher = await User.findOne({ role: 'teacher' });
  assert(!!admin && !!teacher, 'Đã nạp Super Admin và Teacher từ in-memory DB');

  const adminToken = createToken(admin!._id);
  const teacherToken = createToken(teacher!._id);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, () => resolve()));
  const port = (server.address() as any).port;
  const baseUrl = `http://127.0.0.1:${port}/api`;

  try {
    // --- KHỐI 3: TẠO NGƯỜI DÙNG TỰ ĐỘNG SINH MẬT KHẨU + GỬI EMAIL ---
    console.log('\n--- KHỐI 2: TẠO TÀI KHOẢN TỰ ĐỘNG SINH MẬT KHẨU + GỬI EMAIL ---');
    clearCapturedEmails();
    const autoEmail = 'new.teacher.auto@gmail.com';
    const autoRes = await fetch(`${baseUrl}/admin/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        fullName: 'Cô Lê Minh Anh',
        email: autoEmail,
        role: 'teacher',
        sendEmail: true,
        autoGeneratePassword: true,
      }),
    });
    const autoBody = await autoRes.json();

    assert(autoRes.status === 201 && autoBody.success === true, 'POST /api/admin/users (auto + email) trả về 201');
    assert(autoBody.emailDelivery?.attempted === true && autoBody.emailDelivery?.sent === true, 'emailDelivery báo gửi thành công');
    assert(autoBody.data?.mustChangePassword === true, 'Tài khoản mới có mustChangePassword = true');
    assert(!!autoBody.data?.welcomeEmailSentAt, 'welcomeEmailSentAt được cập nhật sau khi gửi email');
    assert(autoBody.generatedPassword === undefined, 'Không lộ generatedPassword trong API response khi email gửi thành công');

    const captured1 = getCapturedEmails();
    assert(captured1.length === 1 && captured1[0].to === autoEmail, 'Đã gửi đúng 1 email tới địa chỉ Gmail mới tạo');
    assert(captured1[0].text.includes('Cô Lê Minh Anh') && captured1[0].text.includes('Giáo viên'), 'Nội dung email chứa đầy đủ Họ tên và Vai trò');
    assert(captured1[0].text.includes('https://flippedclassroom.site/dev/dang-nhap'), 'Nội dung email chứa đường dẫn đăng nhập /dev/dang-nhap');

    const emailedAutoPassword = extractPasswordFromEmailText(captured1[0].text);
    assert(emailedAutoPassword.length === 10, `Trích xuất được mật khẩu khởi tạo từ email (${emailedAutoPassword})`);

    // Đăng nhập bằng mật khẩu nhận được trong email (dạng client SHA-256 hash)
    const loginAutoRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: autoEmail,
        password: computeClientHashOnServer(emailedAutoPassword, autoEmail),
      }),
    });
    const loginAutoBody = await loginAutoRes.json();
    assert(loginAutoRes.status === 200 && !!loginAutoBody.token, 'Người dùng đăng nhập thành công bằng mật khẩu từ email');
    assert(loginAutoBody.user?.mustChangePassword === true, 'Login response phản ánh mustChangePassword = true');

    // Đổi mật khẩu lần đầu -> mustChangePassword chuyển thành false
    const newPersonalPass = 'MySecurePass2026!';
    const changePwdRes = await fetch(`${baseUrl}/auth/change-password`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loginAutoBody.token}`,
      },
      body: JSON.stringify({
        currentPassword: computeClientHashOnServer(emailedAutoPassword, autoEmail),
        newPassword: computeClientHashOnServer(newPersonalPass, autoEmail),
      }),
    });
    assert(changePwdRes.status === 200, 'Người dùng đổi mật khẩu thành công sau khi đăng nhập lần đầu');

    const meAfterChange = await fetch(`${baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${loginAutoBody.token}` },
    });
    const meBody = await meAfterChange.json();
    assert(meBody.user?.mustChangePassword === false, 'mustChangePassword tự động đặt về false sau khi đổi mật khẩu');

    // --- KHỐI 4: CHẾ ĐỘ NHẬP MẬT KHẨU THỦ CÔNG + GỬI EMAIL & VALIDATION ---
    console.log('\n--- KHỐI 3: MẬT KHẨU THỦ CÔNG + GỬI EMAIL & VALIDATION ---');
    clearCapturedEmails();
    const rejectHashRes = await fetch(`${baseUrl}/admin/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        fullName: 'Hash Test',
        email: 'hash.reject@gmail.com',
        password: computeClientHashOnServer('123456', 'hash.reject@gmail.com'),
        sendEmail: true,
        autoGeneratePassword: false,
      }),
    });
    assert(rejectHashRes.status === 400, 'Từ chối mật khẩu đã băm sẵn (64 hex) khi sendEmail = true');

    const manualEmail = 'student.manual.email@gmail.com';
    const manualPass = 'InitPass@2026';
    const manualRes = await fetch(`${baseUrl}/admin/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        fullName: 'Trần Hoàng Bảo',
        email: manualEmail,
        password: manualPass,
        role: 'student',
        sendEmail: true,
        autoGeneratePassword: false,
      }),
    });
    const manualBody = await manualRes.json();
    assert(manualRes.status === 201 && manualBody.emailDelivery?.sent === true, 'Tạo tài khoản mật khẩu thủ công + gửi email thành công');
    const capturedManual = getCapturedEmails();
    assert(capturedManual.length === 1 && capturedManual[0].text.includes(manualPass), 'Email chứa đúng mật khẩu thủ công admin đã nhập');

    const loginManualRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: manualEmail,
        password: computeClientHashOnServer(manualPass, manualEmail),
      }),
    });
    assert(loginManualRes.status === 200, 'Đăng nhập thành công với mật khẩu thủ công');

    // --- KHỐI 5: TƯƠNG THÍCH NGƯỢC (sendEmail = false + client hash) ---
    console.log('\n--- KHỐI 4: TƯƠNG THÍCH NGƯỢC (KHÔNG GỬI EMAIL) ---');
    clearCapturedEmails();
    const legacyEmail = 'legacy.noemail@gmail.com';
    const legacyPass = 'Legacy1234';
    const legacyRes = await fetch(`${baseUrl}/admin/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        fullName: 'Học Sinh Cũ',
        email: legacyEmail,
        password: computeClientHashOnServer(legacyPass, legacyEmail),
        role: 'student',
        sendEmail: false,
        autoGeneratePassword: false,
      }),
    });
    const legacyBody = await legacyRes.json();
    assert(legacyRes.status === 201 && legacyBody.emailDelivery?.attempted === false, 'Tạo tài khoản không gửi email (client-hash) vẫn tương thích ngược');
    assert(getCapturedEmails().length === 0, 'Không gửi email khi sendEmail = false');

    // --- KHỐI 6: XỬ LÝ LỖI GỬI EMAIL (GRACEFUL FALLBACK) ---
    console.log('\n--- KHỐI 5: XỬ LÝ LỖI GỬI EMAIL & MẬT KHẨU DỰ PHÒNG ---');
    clearCapturedEmails();
    process.env.EMAIL_SIMULATE_FAILURE = 'true';
    const failMailEmail = 'smtp.fail.user@gmail.com';
    const failRes = await fetch(`${baseUrl}/admin/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        fullName: 'Người Dùng Lỗi Email',
        email: failMailEmail,
        role: 'student',
        sendEmail: true,
        autoGeneratePassword: true,
      }),
    });
    const failBody = await failRes.json();
    delete process.env.EMAIL_SIMULATE_FAILURE;

    assert(failRes.status === 201 && failBody.success === true, 'Vẫn lưu tài khoản thành công (201) kể cả khi gửi email thất bại');
    assert(failBody.emailDelivery?.attempted === true && failBody.emailDelivery?.sent === false && !!failBody.emailDelivery?.error, 'emailDelivery phản ánh sent = false kèm thông báo lỗi');
    assert(failBody.data?.welcomeEmailSentAt === null, 'welcomeEmailSentAt giữ null khi gửi email thất bại');
    assert(typeof failBody.generatedPassword === 'string' && failBody.generatedPassword.length === 10, 'Trả về generatedPassword một lần làm phương án dự phòng cho admin');

    const failUserLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: failMailEmail,
        password: computeClientHashOnServer(failBody.generatedPassword, failMailEmail),
      }),
    });
    assert(failUserLoginRes.status === 200, 'Đăng nhập thành công bằng mật khẩu dự phòng (fallback)');

    // --- KHỐI 7: GỬI LẠI EMAIL KÍCH HOẠT (POST /api/admin/users/:id/resend-welcome) ---
    console.log('\n--- KHỐI 6: GỬI LẠI EMAIL (RESEND WELCOME) & PHÂN QUYỀN ---');
    clearCapturedEmails();
    const failUserId = failBody.data.id;
    const resendRes = await fetch(`${baseUrl}/admin/users/${failUserId}/resend-welcome`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const resendBody = await resendRes.json();
    assert(resendRes.status === 200 && resendBody.emailDelivery?.sent === true, 'POST /api/admin/users/:id/resend-welcome gửi lại email thành công');
    assert(!!resendBody.data?.welcomeEmailSentAt, 'welcomeEmailSentAt được cập nhật sau khi gửi lại thành công');

    const capturedResend = getCapturedEmails();
    assert(capturedResend.length === 1 && capturedResend[0].subject.includes('Cấp lại'), 'Tiêu đề email gửi lại thể hiện rõ nội dung cấp lại mật khẩu');
    const rotatedPassword = extractPasswordFromEmailText(capturedResend[0].text);
    assert(rotatedPassword.length === 10 && rotatedPassword !== failBody.generatedPassword, 'Mật khẩu khởi tạo mới khác mật khẩu cũ');

    // Mật khẩu cũ phải bị vô hiệu hóa
    const oldPwdLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: failMailEmail,
        password: computeClientHashOnServer(failBody.generatedPassword, failMailEmail),
      }),
    });
    assert(oldPwdLogin.status === 401, 'Mật khẩu cũ bị vô hiệu hóa sau khi resend');

    // Mật khẩu mới đăng nhập thành công
    const newPwdLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: failMailEmail,
        password: computeClientHashOnServer(rotatedPassword, failMailEmail),
      }),
    });
    assert(newPwdLogin.status === 200, 'Mật khẩu mới từ email resend đăng nhập thành công');

    // Bảo vệ Super Admin & phân quyền non-admin & tài khoản bị khóa
    const resendSuperAdmin = await fetch(`${baseUrl}/admin/users/${admin!._id}/resend-welcome`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(resendSuperAdmin.status === 400, 'Chặn resend-welcome cho Super Admin (400)');

    const resendAsTeacher = await fetch(`${baseUrl}/admin/users/${failUserId}/resend-welcome`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${teacherToken}` },
    });
    assert(resendAsTeacher.status === 403, 'Chặn Giáo viên gọi resend-welcome (403)');

    // Khóa tài khoản rồi thử resend -> phải chặn (400)
    await User.findByIdAndUpdate(failUserId, { isActive: false });
    const resendLocked = await fetch(`${baseUrl}/admin/users/${failUserId}/resend-welcome`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(resendLocked.status === 400, 'Chặn resend-welcome cho tài khoản đang bị khóa (400)');
  } finally {
    await User.deleteMany({ email: { $in: TEST_EMAILS } });
    server.close();
  }

  console.log('\n========================================================================');
  console.log(`📊 KẾT QUẢ KIỂM THỬ: ${passed}/${total} TIÊU CHÍ ĐẠT (${Math.round((passed / total) * 100)}%)`);
  console.log('========================================================================');

  if (passed === total) {
    console.log('🎉 TẤT CẢ KIỂM THỬ EMAIL THÔNG BÁO TÀI KHOẢN ĐÃ ĐẠT 100%!');
    process.exit(0);
  } else {
    process.exit(1);
  }
}

runWelcomeEmailTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
