const copy = {
  en: {
    verification: {
      subject: 'Your Silent Screen verification code',
      heading: 'Verify your email',
      instruction: 'Enter this code in the Silent Screen app to finish creating your account.',
      ignore: 'If you didn’t request an account, you can ignore this email.'
    },
    reset: {
      subject: 'Your Silent Screen password reset code',
      heading: 'Reset your password',
      instruction: 'Enter this code in the Silent Screen app to choose a new password.',
      ignore: 'If you didn’t request a reset, ignore this email. Your password hasn’t changed.'
    },
    adminReset: {
      subject: 'Your Silent Screen Admin code',
      heading: 'Set your admin password',
      instruction: 'Enter this code in the Silent Screen Admin portal to set a password for your approved account.',
      ignore: 'If you didn’t request this code, ignore this email. Your password hasn’t changed.'
    },
    expiry: 'Valid for 15 minutes',
    privacy: 'Never share this code with anyone.'
  },
  ur: {
    verification: {
      subject: 'سائلنٹ اسکرین کا تصدیقی کوڈ',
      heading: 'ای میل کی تصدیق کریں',
      instruction: 'اپنا اکاؤنٹ بنانے کے لیے سائلنٹ اسکرین ایپ میں یہ کوڈ درج کریں۔',
      ignore: 'اگر آپ نے اکاؤنٹ بنانے کی درخواست نہیں کی تو اس ای میل کو نظر انداز کر دیں۔'
    },
    reset: {
      subject: 'سائلنٹ اسکرین کا پاس ورڈ تبدیل کرنے کا کوڈ',
      heading: 'پاس ورڈ تبدیل کریں',
      instruction: 'نیا پاس ورڈ بنانے کے لیے سائلنٹ اسکرین ایپ میں یہ کوڈ درج کریں۔',
      ignore: 'اگر آپ نے یہ درخواست نہیں کی تو اس ای میل کو نظر انداز کر دیں۔ آپ کا پاس ورڈ تبدیل نہیں ہوا۔'
    },
    adminReset: {
      subject: 'سائلنٹ اسکرین ایڈمن کا کوڈ',
      heading: 'ایڈمن پاس ورڈ بنائیں',
      instruction: 'اپنے منظور شدہ اکاؤنٹ کا پاس ورڈ بنانے کے لیے یہ کوڈ سائلنٹ اسکرین ایڈمن پورٹل میں درج کریں۔',
      ignore: 'اگر آپ نے کوڈ نہیں مانگا تو اس ای میل کو نظر انداز کریں۔ آپ کا پاس ورڈ تبدیل نہیں ہوا۔'
    },
    expiry: 'یہ کوڈ 15 منٹ تک کارآمد ہے',
    privacy: 'یہ کوڈ کسی کو نہ بتائیں۔'
  }
};

// A small sound wave built from table cells also renders with remote images blocked.
const wave = [10, 22, 34, 24, 14].map((height, index) => `
  <td valign="middle" style="padding:0 2px">
    <div style="width:5px;height:${height}px;border-radius:5px;background:${index === 2 ? '#FFD6A5' : '#A8E4E4'};font-size:1px;line-height:1px">&nbsp;</div>
  </td>`).join('');

function buildAuthEmail({ code, purpose, language }) {
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) throw new Error('Expected a six-digit email code');
  if (!['verification', 'reset', 'adminReset'].includes(purpose)) throw new Error('Unknown email purpose');

  const rtl = language === 'ur';
  const lang = rtl ? 'ur' : 'en';
  const dir = rtl ? 'rtl' : 'ltr';
  const { expiry, privacy, [purpose]: message } = copy[lang];
  const { subject, heading, instruction, ignore } = message;
  const font = rtl ? 'Tahoma, Arial, sans-serif' : 'Arial, Helvetica, sans-serif';
  const textContent = ['Silent Screen', heading, instruction, code, expiry, privacy, ignore].join('\n\n');
  // Keep the digits in a single LTR text node for copy/paste, including in Urdu emails.
  const htmlContent = `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${subject}</title>
  <style>
    @media only screen and (max-width:480px) {
      .outer { padding:16px 10px !important; }
      .content { padding:26px 18px 22px !important; }
      .title { font-size:${rtl ? 22 : 25}px !important; }
      .digits { font-size:32px !important; letter-spacing:5px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#F1F5FA;color:#172B40;font-family:${font}">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#F1F5FA">
    <tr><td class="outer" align="center" style="padding:36px 14px">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#FFFFFF"
        style="max-width:510px;border:1px solid #DDE6EF;border-radius:24px;border-spacing:0">
        <tr><td align="center" bgcolor="#124F70" style="padding:24px 12px;border-radius:23px 23px 0 0">
          <table role="presentation" dir="ltr" cellspacing="0" cellpadding="0" border="0">
            <tr>${wave}
              <td style="padding-left:10px;font:700 22px/32px Arial,Helvetica,sans-serif;letter-spacing:-0.6px;color:#FFFFFF">Silent Screen</td>
            </tr>
          </table>
        </td></tr>
        <tr><td dir="${dir}" align="center" class="content" style="padding:34px 38px 28px;font-family:${font}">
          <h1 class="title" style="margin:0 0 10px;color:#152D42;font-size:29px;line-height:${rtl ? '1.8' : '1.25'};font-weight:700">${heading}</h1>
          <p style="margin:0 auto 24px;max-width:360px;color:#43576A;font-size:${rtl ? 18 : 16}px;line-height:${rtl ? '2' : '1.6'}">${instruction}</p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#EBF6FC"
            style="border:1px solid #C8E5F5;border-radius:16px">
            <tr><td align="center" style="padding:20px 4px 18px">
              <div dir="ltr" class="digits" style="font-family:Consolas,'Courier New',monospace;color:#0D537A;font-weight:700;font-size:40px;letter-spacing:7px;padding-left:7px;white-space:nowrap;line-height:1.25">${code}</div>
              <p style="margin:6px 0 0;color:#275B71;font-size:${rtl ? 16 : 14}px;line-height:${rtl ? '2' : '1.5'}">${expiry}</p>
            </td></tr>
          </table>
          <p style="margin:22px 0;color:#30485D;font-size:${rtl ? 16 : 14}px;line-height:${rtl ? '2' : '1.6'};font-weight:600">${privacy}</p>
          <p style="margin:0;padding-top:18px;border-top:1px solid #E3EAF1;color:#5B6C7C;font-size:${rtl ? 15 : 13}px;line-height:${rtl ? '2' : '1.6'}">${ignore}</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  return { subject, htmlContent, textContent };
}

async function sendAuthEmail({ email, code, purpose, language }) {
  const content = buildAuthEmail({ code, purpose, language });
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    signal: AbortSignal.timeout(8000),
    headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({
      sender: { name: process.env.BREVO_SENDER_NAME || 'Silent Screen', email: process.env.BREVO_SENDER_EMAIL },
      to: [{ email }],
      ...content
    })
  });
  if (!response.ok) throw new Error(`Brevo email delivery failed (${response.status})`);
}

module.exports = { buildAuthEmail, sendAuthEmail };
