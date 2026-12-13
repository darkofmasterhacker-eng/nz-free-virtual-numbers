// Visitor & User activity tracking - stores to Firebase via server if needed
// Primary tracking is client-side Firebase. This endpoint is optional backup.

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    const { type, userId, email, ip, number, service, country, action } = req.body || {};

    // IP from headers (Vercel / proxies)
    const clientIp =
      req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
      req.headers['x-real-ip'] ||
      req.socket?.remoteAddress ||
      'unknown';

    return res.status(200).json({
      success: true,
      ip: clientIp,
      received: { type, userId, email, number, service, country, action }
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}
