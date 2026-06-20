import nodemailer from "nodemailer";

/**
 * ─────────────────────────────────────────────
 * TRANSPORTER SINGLETON (évite recréation)
 * ─────────────────────────────────────────────
 */
let transporter: nodemailer.Transporter | null = null;

function getTransporter() {
  if (transporter) return transporter;

  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    throw new Error(
      "[EMAIL_SERVICE] Missing SMTP config (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS)"
    );
  }

  transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465, // SSL only for 465
    auth: { user, pass },
  });

  return transporter;
}

/**
 * ─────────────────────────────────────────────
 * TYPES
 * ─────────────────────────────────────────────
 */
export interface EmployeeInvitePayload {
  employeeName: string;
  email: string;
  temporaryPassword: string;
  storeName: string;
  loginUrl?: string;
}

/**
 * ─────────────────────────────────────────────
 * EMAIL SENDER
 * ─────────────────────────────────────────────
 */
export async function sendEmployeeInviteEmail(
  payload: EmployeeInvitePayload
): Promise<boolean> {
  const {
    employeeName,
    email,
    temporaryPassword,
    storeName,
    loginUrl = "http://localhost:3000/login/employee",
  } = payload;

  try {
    const transporter = getTransporter();

    const html = buildEmailHTML({
      employeeName,
      email,
      temporaryPassword,
      storeName,
      loginUrl,
    });

    await transporter.sendMail({
      from: `"WIC Store" <${process.env.SMTP_USER}>`,
      to: email,
      subject: "🎉 Your Employee Account - WIC Store",
      html,
      text: buildPlainText({
        employeeName,
        email,
        temporaryPassword,
        storeName,
        loginUrl,
      }),
    });

    console.log(`[EMAIL_SERVICE] Email sent successfully to ${email}`);
    return true;
  } catch (error: any) {
    console.error("[EMAIL_SERVICE] Email send failed:", error?.message || error);
    return false; // important: ne casse pas le flow backend
  }
}

/**
 * ─────────────────────────────────────────────
 * HTML TEMPLATE
 * ─────────────────────────────────────────────
 */
function buildEmailHTML(data: EmployeeInvitePayload) {
  const { employeeName, email, temporaryPassword, storeName, loginUrl } =
    data;

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <title>Employee Invitation</title>
  <style>
    body { margin:0; font-family: Arial; background:#f5f7fb; }
    .card { max-width:560px; margin:40px auto; background:#fff; border-radius:12px; overflow:hidden; }
    .header { background:#1A4D8C; color:#fff; padding:20px; text-align:center; }
    .content { padding:24px; }
    .box { background:#eef4ff; padding:16px; border-radius:8px; margin:16px 0; }
    .pwd { font-weight:bold; font-size:18px; color:#1A4D8C; }
    .btn { display:inline-block; padding:12px 20px; background:#1A4D8C; color:#fff; text-decoration:none; border-radius:8px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <h2>WIC Store - Employee Access</h2>
    </div>

    <div class="content">
      <p>Hello <b>${employeeName}</b>,</p>

      <p>You were added to <b>${storeName}</b> as an employee.</p>

      <div class="box">
        <p>Email: <b>${email}</b></p>
        <p>Password:</p>
        <div class="pwd">${temporaryPassword}</div>
      </div>

      <p style="text-align:center;">
        <a class="btn" href="${loginUrl}">Login Now</a>
      </p>

      <p style="font-size:12px;color:#666;">
        Please change your password after first login.
      </p>
    </div>
  </div>
</body>
</html>
`;
}

/**
 * ─────────────────────────────────────────────
 * TEXT FALLBACK
 * ─────────────────────────────────────────────
 */
function buildPlainText(data: EmployeeInvitePayload) {
  return `
Hello ${data.employeeName},

You were added to ${data.storeName}.

Login: ${data.loginUrl}
Email: ${data.email}
Password: ${data.temporaryPassword}

Please change your password after login.
`;
}