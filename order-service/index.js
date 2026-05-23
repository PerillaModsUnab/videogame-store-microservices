const express = require('express');
const Database = require('better-sqlite3');
const axios = require('axios');
const app = express();
const port = process.env.PORT || 3003;

const CATALOG_URL = process.env.CATALOG_URL || 'http://catalog-service:3001';
const INVENTORY_URL = process.env.INVENTORY_URL || 'http://inventory-service:3002';

app.use(express.json());

// Logging Middleware con timestamp
app.use((req, res, next) => {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${req.method} ${req.url}`);
  next();
});

// Base de datos (SQLite)
const db = new Database('orders.db');

// Crear tabla
db.exec(`
  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    product_id INTEGER NOT NULL,
    sede TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    total_price REAL NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('pending', 'confirmed', 'failed', 'cancelled')),
    payment_simulated BOOLEAN NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
`);

// ---------------------------------------------------------
// Endpoints
// ---------------------------------------------------------

// GET /health - Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'order' });
});

// POST /orders - Crear una orden
app.post('/orders', async (req, res) => {
  const { user_id, product_id, sede, quantity } = req.body;

  if (!user_id || !product_id || !sede || !quantity) {
    return res.status(400).json({ error: 'Missing required fields: user_id, product_id, sede, quantity' });
  }

  try {
    // 1. Obtener producto del catalog-service
    console.log(`[External Call] GET ${CATALOG_URL}/catalog/products/${product_id}`);
    const catalogRes = await axios.get(`${CATALOG_URL}/catalog/products/${product_id}`);
    const product = catalogRes.data;

    const totalPrice = product.price * quantity;

    // 2. Verificar inventario en la sede solicitada
    console.log(`[External Call] GET ${INVENTORY_URL}/inventory/${product_id}`);
    const inventoryRes = await axios.get(`${INVENTORY_URL}/inventory/${product_id}`);
    const inventoryData = inventoryRes.data;

    const sedeInventory = inventoryData.details.find(i => i.sede === sede);
    
    if (!sedeInventory) {
      // Registrar orden fallida
      const stmt = db.prepare('INSERT INTO orders (user_id, product_id, sede, quantity, total_price, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
      const info = stmt.run(user_id, product_id, sede, quantity, totalPrice, 'failed', new Date().toISOString());
      return res.status(400).json({ error: 'Sede not found for this product in inventory', order_id: info.lastInsertRowid, status: 'failed' });
    }

    const available = sedeInventory.stock - sedeInventory.reserved;

    if (quantity > available) {
      // Registrar orden fallida por falta de stock
      const stmt = db.prepare('INSERT INTO orders (user_id, product_id, sede, quantity, total_price, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
      const info = stmt.run(user_id, product_id, sede, quantity, totalPrice, 'failed', new Date().toISOString());
      return res.status(400).json({ error: 'Insufficient stock available in this sede', order_id: info.lastInsertRowid, status: 'failed' });
    }

    // 3. Crear orden confirmada
    const stmt = db.prepare('INSERT INTO orders (user_id, product_id, sede, quantity, total_price, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
    const info = stmt.run(user_id, product_id, sede, quantity, totalPrice, 'confirmed', new Date().toISOString());
    const orderId = info.lastInsertRowid;

    // Reservar inventario
    console.log(`[External Call] POST ${INVENTORY_URL}/inventory/reserve`);
    await axios.post(`${INVENTORY_URL}/inventory/reserve`, {
      productId: product_id,
      sede: sede,
      quantity: quantity
    });

    res.status(201).json({
      id: orderId,
      user_id,
      product_id,
      sede,
      quantity,
      total_price: totalPrice,
      status: 'confirmed',
      created_at: new Date().toISOString()
    });

  } catch (error) {
    if (error.response && error.response.status === 404) {
       return res.status(404).json({ error: 'Product not found in remote service' });
    }
    console.error(`[External Call Error] ${error.message}`);
    // Simular Circuit Breaker retornando un 503
    res.status(503).json({ error: 'Service Unavailable: Unable to communicate with downstream services', details: error.message });
  }
});

// GET /orders/:id - Detalle de orden
app.get('/orders/:id', (req, res) => {
  try {
    const stmt = db.prepare('SELECT * FROM orders WHERE id = ?');
    const order = stmt.get(req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    res.json(order);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch order', details: error.message });
  }
});

// GET /orders/user/:userId - Órdenes de un usuario
app.get('/orders/user/:userId', (req, res) => {
  try {
    const stmt = db.prepare('SELECT * FROM orders WHERE user_id = ?');
    const orders = stmt.all(req.params.userId);
    res.json(orders);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch user orders', details: error.message });
  }
});

// PUT /orders/:id/cancel - Cancelar orden
app.put('/orders/:id/cancel', (req, res) => {
  try {
    const stmt = db.prepare('SELECT * FROM orders WHERE id = ?');
    const order = stmt.get(req.params.id);
    
    if (!order) return res.status(404).json({ error: 'Order not found' });
    
    if (order.status !== 'pending' && order.status !== 'confirmed') {
      return res.status(400).json({ error: `Cannot cancel order with status ${order.status}` });
    }

    const updateStmt = db.prepare("UPDATE orders SET status = 'cancelled' WHERE id = ?");
    updateStmt.run(req.params.id);
    
    res.json({ message: 'Order cancelled successfully', id: order.id });
  } catch (error) {
    res.status(500).json({ error: 'Failed to cancel order', details: error.message });
  }
});

// POST /orders/:id/pay - Simular pago
app.post('/orders/:id/pay', (req, res) => {
  try {
    const { card_number } = req.body;

    if (!card_number) {
      return res.status(400).json({ error: 'card_number is required' });
    }

    const stmt = db.prepare('SELECT * FROM orders WHERE id = ?');
    const order = stmt.get(req.params.id);

    if (!order) return res.status(404).json({ error: 'Order not found' });

    const cardNumberStr = card_number.toString();
    const lastDigit = parseInt(cardNumberStr.slice(-1));
    const isEven = lastDigit % 2 === 0;

    let newStatus = isEven ? order.status : 'failed'; // Conserva el status si es par, falla si es impar
    let message = isEven ? 'Payment successful' : 'Payment failed: Circuit Breaker triggered or Card rejected';

    const updateStmt = db.prepare('UPDATE orders SET payment_simulated = 1, status = ? WHERE id = ?');
    updateStmt.run(newStatus, req.params.id);

    res.json({ message, order_id: req.params.id, success: isEven, status: newStatus });
  } catch (error) {
    res.status(500).json({ error: 'Failed to simulate payment', details: error.message });
  }
});

// 404 Handler
app.use((req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error(`[${new Date().toISOString()}] Unhandled Error: ${err.message}`);
  res.status(500).json({ error: 'Internal Server Error' });
});

app.listen(port, () => {
  console.log(`[${new Date().toISOString()}] Order service listening on port ${port}`);
});
