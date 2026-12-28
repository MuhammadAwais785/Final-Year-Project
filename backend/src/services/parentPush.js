const http2 = require('node:http2');
const jwt = require('jsonwebtoken');

// Notification payloads have an opaque event ID and a generic recommendation.
// Names, activity, measurements and registration tokens never go in the message.
const messages = {
  en: 'Please check in gently with your child. Open the Parent Portal for details.',
  ur: 'براہ کرم نرمی سے بچے کا حال پوچھیں۔ تفصیل کے لیے والدین پورٹل کھولیں۔'
};
const TIMEOUT_MS = 10000;
let google;
let apple;

function configured(platform) {
  if (platform === 'android') {
    return !!(process.env.FCM_PROJECT_ID && process.env.FCM_CLIENT_EMAIL && process.env.FCM_PRIVATE_KEY);
  }
  return platform === 'ios' && !!(process.env.APNS_KEY_ID && process.env.APNS_TEAM_ID &&
    process.env.APNS_PRIVATE_KEY && process.env.APNS_BUNDLE_ID);
}

async function googleToken() {
  if (google?.until > Date.now()) return google.value;
  const assertion = jwt.sign({
    iss: process.env.FCM_CLIENT_EMAIL, scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token'
  }, process.env.FCM_PRIVATE_KEY.replace(/\\n/g, '\n'), { algorithm: 'RS256', expiresIn: '1h' });
  const result = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', signal: AbortSignal.timeout(TIMEOUT_MS),
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion })
  });
  if (!result.ok) throw new Error('Push authentication failed');
  const data = await result.json();
  if (!data.access_token) throw new Error('Push credentials unavailable');
  google = { value: data.access_token, until: Date.now() + (data.expires_in - 90) * 1000 };
  return google.value;
}

async function android(device, id, body) {
  const access = await googleToken();
  const project = encodeURIComponent(process.env.FCM_PROJECT_ID);
  const result = await fetch(`https://fcm.googleapis.com/v1/projects/${project}/messages:send`, {
    method: 'POST', signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { Authorization: 'Bearer ' + access, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: {
      token: device.token, data: { kind: 'parent_check', eventId: id, body },
      android: { priority: 'high', ttl: '3600s' }
    } })
  });
  if (result.ok) return 'accepted';
  if (result.status === 401) google = null;
  const payload = await result.json().catch(() => ({}));
  return payload.error?.details?.some((d) => d.errorCode === 'UNREGISTERED') ? 'invalid' : 'failed';
}

function ios(device, id, body) {
  if (!apple || apple.until <= Date.now()) {
    const value = jwt.sign({ iss: process.env.APNS_TEAM_ID }, process.env.APNS_PRIVATE_KEY.replace(/\\n/g, '\n'),
      { algorithm: 'ES256', keyid: process.env.APNS_KEY_ID });
    apple = { value, until: Date.now() + 45 * 60000 };
  }
  const host = process.env.APNS_ENVIRONMENT === 'production' ? 'api.push.apple.com' : 'api.sandbox.push.apple.com';
  return new Promise((resolve) => {
    const client = http2.connect('https://' + host);
    const timer = setTimeout(() => finish('failed'), TIMEOUT_MS);
    function finish(state) {
      clearTimeout(timer);
      client.destroy();
      resolve(state);
    }
    client.on('error', () => finish('failed'));
    const request = client.request({
      ':method': 'POST', ':path': '/3/device/' + device.token,
      authorization: 'bearer ' + apple.value, 'apns-topic': process.env.APNS_BUNDLE_ID,
      'apns-push-type': 'alert', 'apns-collapse-id': id,
      'apns-expiration': String(Math.floor(Date.now() / 1000) + 3600)
    });
    request.on('error', () => finish('failed'));
    request.on('response', (headers) => {
      const status = headers[':status'];
      finish(status === 200 ? 'accepted' : status === 410 ? 'invalid' : 'failed');
    });
    request.end(JSON.stringify({ aps: { alert: { title: 'Silent Screen', body } }, eventId: id }));
  });
}

async function sendCheckIn(device, id) {
  if (!configured(device.platform)) return 'in_app';
  const send = device.platform === 'android' ? android : ios;
  return send(device, id, messages[device.language] || messages.en);
}

module.exports = { configured, sendCheckIn };
