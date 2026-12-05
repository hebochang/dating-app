const http = require('node:http');
const https = require('node:https');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const enhance = config.server.enhanceMiddleware;
const api = new URL(process.env.DATING_DEV_API_URL || 'http://127.0.0.1:18080');
const apiPaths = new Set([
  '/v1/account/password/register',
  '/v1/account/password/login',
  '/v1/account/refresh',
  '/v1/account/gender/get',
  '/v1/account/gender/set',
  '/v1/profile/get',
  '/v1/profile/update',
  '/v1/discovery/candidates',
  '/v1/interaction/like',
  '/v1/interaction/likes',
  '/v1/interaction/matches',
  '/v1/inbox/conversations',
  '/v1/inbox/messages',
  '/v1/inbox/read',
  '/v1/messages/send',
]);

// Expo Web calls these routes on its own origin during local development.
config.server.enhanceMiddleware = (middleware, server) => {
  const next = enhance ? enhance(middleware, server) : middleware;
  return (req, res, done) => {
    if (req.method !== 'POST' || !apiPaths.has(req.url)) return next(req, res, done);

    const headers = { 'content-type': req.headers['content-type'] || 'application/json' };
    if (req.headers['idempotency-key']) headers['idempotency-key'] = req.headers['idempotency-key'];
    if (req.headers.authorization) headers.authorization = req.headers.authorization;
    const transport = api.protocol === 'https:' ? https : http;
    const upstream = transport.request(new URL(req.url, api), { method: 'POST', headers }, (reply) => {
      res.writeHead(reply.statusCode, {
        'content-type': reply.headers['content-type'] || 'application/json',
        'cache-control': 'no-store',
      });
      reply.on('error', () => res.destroy());
      reply.pipe(res);
    });
    upstream.setTimeout(12000, () => upstream.destroy());
    upstream.on('error', () => {
      if (res.destroyed || res.writableEnded || res.headersSent) return;
      res.writeHead(502, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ error: { code: 'UNAVAILABLE' } }));
    });
    res.on('close', () => upstream.destroy());
    req.pipe(upstream);
  };
};

module.exports = config;
