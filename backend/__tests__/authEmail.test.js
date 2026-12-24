const { buildAuthEmail } = require('../src/services/authEmail');

describe('Silent Screen email codes', () => {
  test.each([
    ['verification', 'en', 'Verify your email', 'ltr'],
    ['verification', 'ur', 'ای میل کی تصدیق کریں', 'rtl'],
    ['reset', 'en', 'Reset your password', 'ltr'],
    ['reset', 'ur', 'پاس ورڈ تبدیل کریں', 'rtl']
  ])('%s in %s has one copyable code in each format', (purpose, language, title, direction) => {
    const code = '381062';
    const { subject, htmlContent, textContent } = buildAuthEmail({ code, purpose, language });
    expect(subject).not.toContain(code);
    expect(htmlContent).toContain(`<html lang="${language}" dir="${direction}">`);
    expect(htmlContent).toMatch(/<div dir="ltr"[^>]*>381062<\/div>/);
    expect(htmlContent).not.toMatch(/<(img|script|a|form)\b/i);
    for (const content of [htmlContent, textContent]) {
      expect(content).toContain(title);
      expect(content).toContain(language === 'ur' ? '15 منٹ' : '15 minutes');
      expect(content.match(/381062/g)).toHaveLength(1);
    }
  });

  test('rejects malformed code and unknown purpose before rendering', () => {
    expect(() => buildAuthEmail({ purpose: 'reset', code: '<span>' })).toThrow();
    expect(() => buildAuthEmail({ purpose: 'unknown', code: '123456' })).toThrow();
  });
});
