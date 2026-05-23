const express = require('express');
const { createProxyMiddleware } = require('http-proxy-middleware');
const axios = require('axios');
const app = express();
const port = process.env.PORT || 3000;

const CATALOG_URL = process.env.CATALOG_URL || 'http://catalog-service:3001';
const INVENTORY_URL = process.env.INVENTORY_URL || 'http://inventory-service:3002';
const ORDER_URL = process.env.ORDER_URL || 'http://order-service:3003';

// Auth Middleware para POST y PUT
const authMiddleware = (req, res, next) => {
  if (req.method === 'POST' || req.method === 'PUT') {
    const apiKey = req.headers['x-api-key'];
    if (apiKey !== 'videogame2025') {
      return res.status(401).json({ error: 'Unauthorized' });
    }
  }
  next();
};

// Endpoint GET /health del Gateway (Se define antes del middleware proxy)
app.get('/health', async (req, res) => {
  const checkService = async (url) => {
    try {
      await axios.get(`${url}/health`, { timeout: 2000 });
      return 'ok';
    } catch (error) {
      return 'down';
    }
  };

  const [catalogStatus, inventoryStatus, orderStatus] = await Promise.all([
    checkService(CATALOG_URL),
    checkService(INVENTORY_URL),
    checkService(ORDER_URL)
  ]);

  res.json({
    gateway: 'ok',
    services: {
      catalog: catalogStatus,
      inventory: inventoryStatus,
      order: orderStatus
    }
  });
});

// Aplicar middleware de auth para el proxy
app.use(authMiddleware);

// Configuración genérica para proxy
const createProxyOptions = (target, serviceName) => {
  return {
    target,
    changeOrigin: true,
    onProxyReq: (proxyReq, req, res) => {
      const timestamp = new Date().toISOString();
      console.log(`[${timestamp}] ${req.method} ${req.originalUrl} -> ${serviceName} (${target})`);
    },
    onError: (err, req, res) => {
      console.error(`[Proxy Error] ${serviceName}: ${err.message}`);
      res.status(503).json({ error: 'Service unavailable', service: serviceName });
    }
  };
};

// Enrutamiento mediante Proxy
app.use('/catalog', createProxyMiddleware(createProxyOptions(CATALOG_URL, 'catalog')));
app.use('/inventory', createProxyMiddleware(createProxyOptions(INVENTORY_URL, 'inventory')));
app.use('/orders', createProxyMiddleware(createProxyOptions(ORDER_URL, 'order')));

// Manejo de errores global
app.use((err, req, res, next) => {
  console.error(`[${new Date().toISOString()}] Gateway Error: ${err.message}`);
  res.status(500).json({ error: 'Internal Gateway Error' });
});

app.listen(port, () => {
  console.log(`[${new Date().toISOString()}] API Gateway listening on port ${port}`);
});
