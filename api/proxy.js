// IVASMS API v1 proxy — key ONLY from Vercel env (never in browser)
// Base: https://www.ivasms.com/api/v1
// Auth: Authorization: Bearer <IVASMS_API_KEY>

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-User-Id');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method === 'OPTIONS') return res.status(200).end();

  const API_KEY = process.env.IVASMS_API_KEY;
  const BASE = (process.env.IVASMS_API_URL || 'https://www.ivasms.com/api/v1').replace(/\/$/, '');

  if (!API_KEY) {
    return res.status(500).json({ success: false, error: 'API not configured on server', data: [] });
  }

  try {
    const body = req.method === 'POST' ? (req.body || {}) : {};
    const q = req.query || {};
    const action = body.action || q.action;
    const service = (body.service || q.service || '').toString();
    const country = (body.country || q.country || '').toString();
    const number = (body.number || q.number || '').toString();
    const page = body.page || q.page || '1';
    const perPage = body.per_page || q.per_page || '50';

    if (!action) {
      return res.status(400).json({ success: false, error: 'Missing action', data: [] });
    }

    const headers = {
      'Authorization': `Bearer ${API_KEY}`,
      'Accept': 'application/json',
      'User-Agent': 'NZ-Virtual-Numbers/1.0'
    };

    let path = '';
    const params = new URLSearchParams();

    switch (action) {
      case 'getNumbers':
      case 'getAllNumbers': {
        // GET /numbers — all assigned numbers
        path = '/numbers';
        params.set('per_page', String(Math.min(100, parseInt(perPage, 10) || 100)));
        params.set('page', String(page));
        // range_name filter if country/range text provided
        const rangeFilter = country || service;
        if (rangeFilter) params.set('range_name', rangeFilter);
        break;
      }
      case 'getServices': {
        // derive unique "services" from message sources later; for list we expose ranges as groups
        path = '/numbers';
        params.set('per_page', '100');
        params.set('page', '1');
        break;
      }
      case 'getCountries': {
        // unique range_name from numbers = "countries/ranges"
        path = '/numbers';
        params.set('per_page', '100');
        params.set('page', '1');
        break;
      }
      case 'getOtps': {
        // GET /messages?number=...
        path = '/messages';
        params.set('per_page', String(Math.min(200, parseInt(perPage, 10) || 50)));
        if (number) params.set('number', number);
        // default today UTC; also pull yesterday so midnight gap is covered
        const today = utcDate(0);
        const yday = utcDate(-1);
        params.set('start_date', yday);
        params.set('end_date', today);
        break;
      }
      case 'getLiveOtps': {
        path = '/messages';
        params.set('per_page', '50');
        params.set('start_date', utcDate(0));
        params.set('end_date', utcDate(0));
        break;
      }
      case 'getBalance':
      case 'getStatistics': {
        path = '/statistics';
        params.set('start_date', utcDate(-29));
        params.set('end_date', utcDate(0));
        params.set('group_by', 'day');
        break;
      }
      default:
        return res.status(400).json({ success: false, error: 'Invalid action', data: [] });
    }

    const url = `${BASE}${path}?${params.toString()}`;
    const response = await fetch(url, { method: 'GET', headers });

    if (response.status === 401) {
      return res.status(200).json({ success: false, error: 'Unauthorized — check API key', data: [] });
    }
    if (response.status === 429) {
      const retry = response.headers.get('Retry-After') || '60';
      return res.status(200).json({ success: false, error: `Rate limited. Retry after ${retry}s`, data: [] });
    }

    const json = await response.json().catch(() => null);
    if (!json) {
      return res.status(200).json({ success: false, error: 'Invalid upstream response', data: [] });
    }

    if (json.success === false) {
      const msg = json.error?.message || json.error?.code || 'API error';
      return res.status(200).json({ success: false, error: msg, data: [] });
    }

    // Normalize for frontend
    let data = [];

    if (action === 'getNumbers' || action === 'getAllNumbers') {
      let rows = Array.isArray(json.data) ? json.data : [];
      // optional client-side filter by range/country text
      const filter = (country || service || '').toLowerCase();
      if (filter) {
        rows = rows.filter((r) =>
          (r.range_name || '').toLowerCase().includes(filter) ||
          (r.number || '').includes(filter)
        );
      }
      data = rows.map((r) => ({
        number: r.number,
        range_name: r.range_name || '',
        country: r.range_name || '',
        a2p_rate: r.a2p_rate,
        currency: r.currency,
        assigned_at: r.assigned_at
      }));
    } else if (action === 'getServices') {
      // unique sources aren't on numbers endpoint — expose range groups as selectable "services"
      // plus common app names for UI filter on messages
      const rows = Array.isArray(json.data) ? json.data : [];
      const ranges = [...new Set(rows.map((r) => (r.range_name || '').split(/\s+\d+$/)[0].trim() || r.range_name).filter(Boolean))];
      const apps = ['All', 'WhatsApp', 'Telegram', 'Google', 'Facebook', 'Instagram', 'Twitter', 'TikTok', 'Microsoft', 'Apple', 'Amazon', 'Discord', 'Uber', 'PayPal', 'LinkedIn', 'Snapchat'];
      data = [
        ...apps.map((n) => ({ id: n.toLowerCase(), name: n })),
        ...ranges.map((n) => ({ id: n, name: n }))
      ];
    } else if (action === 'getCountries') {
      // unique range_name values as "countries"
      const rows = Array.isArray(json.data) ? json.data : [];
      const map = new Map();
      rows.forEach((r) => {
        const name = r.range_name || 'Unknown';
        if (!map.has(name)) map.set(name, { id: name, name, count: 0 });
        map.get(name).count += 1;
      });
      data = [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
    } else if (action === 'getOtps' || action === 'getLiveOtps') {
      let rows = Array.isArray(json.data) ? json.data : [];
      // optional filter by service/source name
      if (service && service.toLowerCase() !== 'all') {
        const s = service.toLowerCase();
        rows = rows.filter((m) => (m.source || '').toLowerCase().includes(s));
      }
      data = rows.map((m) => ({
        number: m.number,
        text: m.message,
        message: m.message,
        source: m.source,
        service: m.source,
        range_name: m.range_name,
        received_at: m.received_at,
        time: m.received_at,
        status: m.status,
        type: m.type
      }));
    } else if (action === 'getBalance' || action === 'getStatistics') {
      data = {
        summary: json.summary || {},
        period: json.period || {},
        breakdown: json.breakdown || [],
        top_numbers: json.top_numbers || []
      };
    }

    return res.status(200).json({
      success: true,
      data,
      action,
      pagination: json.pagination || null
    });
  } catch (err) {
    console.error('proxy error');
    return res.status(500).json({ success: false, error: 'Proxy error', data: [] });
  }
}

function utcDate(offsetDays) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}
