const express = require('express');
const Database = require('better-sqlite3');
const app = express();
const port = process.env.PORT || 3002;

app.use(express.json());

// Logging Middleware con timestamp
app.use((req, res, next) => {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${req.method} ${req.url}`);
  next();
});

// Base de datos (SQLite)
const db = new Database('inventory.db');

// Crear tabla
db.exec(`
  CREATE TABLE IF NOT EXISTS inventory (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    sede TEXT NOT NULL CHECK(sede IN ('online', 'tienda-norte', 'tienda-sur')),
    stock INTEGER NOT NULL DEFAULT 0,
    reserved INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    UNIQUE(product_id, sede)
  );
`);

// Insertar datos iniciales
const stmtCount = db.prepare('SELECT COUNT(*) AS count FROM inventory');
const count = stmtCount.get().count;

if (count === 0) {
  const insert = db.prepare(`
    INSERT INTO inventory (product_id, sede, stock, reserved, updated_at)
    VALUES (@product_id, @sede, @stock, @reserved, @updated_at)
  `);

  const initialInventory = [];
  const sedes = ['online', 'tienda-norte', 'tienda-sur'];
  
  for (let productId = 1; productId <= 6; productId++) {
    for (const sede of sedes) {
      initialInventory.push({
        product_id: productId,
        sede: sede,
        stock: Math.floor(Math.random() * 20) + 1, // Stock aleatorio entre 1 y 20
        reserved: 0,
        updated_at: new Date().toISOString()
      });
    }
  }

  const insertMany = db.transaction((items) => {
    for (const item of items) insert.run(item);
  });

  insertMany(initialInventory);
  console.log(`[${new Date().toISOString()}] Seeded initial inventory data.`);
}

// ---------------------------------------------------------
// Endpoints
// ---------------------------------------------------------

// GET /health - Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'inventory' });
});

// GET /inventory/low-stock - Productos con stock < 3 en cualquier sede
app.get('/inventory/low-stock', (req, res) => {
  try {
    const stmt = db.prepare('SELECT * FROM inventory WHERE (stock - reserved) < 3');
    const lowStockItems = stmt.all();
    res.json(lowStockItems);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch low stock items', details: error.message });
  }
});

// GET /inventory/sede/:sede - Todo el inventario de una sede
app.get('/inventory/sede/:sede', (req, res) => {
  try {
    const { sede } = req.params;
    const stmt = db.prepare('SELECT * FROM inventory WHERE sede = ?');
    const items = stmt.all(sede);
    res.json(items);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch inventory for sede', details: error.message });
  }
});

// GET /inventory/:productId - Stock total de un producto en todas las sedes
app.get('/inventory/:productId', (req, res) => {
  try {
    const { productId } = req.params;
    const stmt = db.prepare('SELECT * FROM inventory WHERE product_id = ?');
    const items = stmt.all(productId);
    
    if (items.length === 0) {
      return res.status(404).json({ error: 'Product not found in inventory' });
    }

    const totalStock = items.reduce((acc, item) => acc + item.stock, 0);
    const totalReserved = items.reduce((acc, item) => acc + item.reserved, 0);
    const totalAvailable = totalStock - totalReserved;

    res.json({
      product_id: parseInt(productId),
      total_stock: totalStock,
      total_reserved: totalReserved,
      total_available: totalAvailable,
      details: items
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch product inventory', details: error.message });
  }
});

// PUT /inventory/:productId/stock - Actualizar stock
app.put('/inventory/:productId/stock', (req, res) => {
  try {
    const { productId } = req.params;
    const { sede, quantity, operation } = req.body;

    if (!sede || quantity === undefined || !operation) {
      return res.status(400).json({ error: 'Missing required fields (sede, quantity, operation)' });
    }

    if (operation !== 'add' && operation !== 'subtract') {
      return res.status(400).json({ error: 'Operation must be add or subtract' });
    }

    if (quantity <= 0) {
      return res.status(400).json({ error: 'Quantity must be greater than 0' });
    }

    const itemStmt = db.prepare('SELECT * FROM inventory WHERE product_id = ? AND sede = ?');
    const item = itemStmt.get(productId, sede);

    if (!item) {
      return res.status(404).json({ error: 'Inventory record not found for this product and sede' });
    }

    let newStock = item.stock;
    if (operation === 'add') {
      newStock += quantity;
    } else {
      newStock -= quantity;
      if (newStock < item.reserved) {
        return res.status(400).json({ error: 'Cannot subtract stock below reserved amount' });
      }
    }

    const updateStmt = db.prepare(`
      UPDATE inventory 
      SET stock = ?, updated_at = ? 
      WHERE product_id = ? AND sede = ?
    `);
    
    updateStmt.run(newStock, new Date().toISOString(), productId, sede);
    
    res.json({ message: 'Stock updated successfully', product_id: productId, sede, stock: newStock });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update stock', details: error.message });
  }
});

// POST /inventory/reserve - Reservar unidades
app.post('/inventory/reserve', (req, res) => {
  try {
    const { productId, sede, quantity } = req.body;

    if (!productId || !sede || quantity === undefined) {
      return res.status(400).json({ error: 'Missing required fields (productId, sede, quantity)' });
    }

    if (quantity <= 0) {
      return res.status(400).json({ error: 'Quantity must be greater than 0' });
    }

    const itemStmt = db.prepare('SELECT * FROM inventory WHERE product_id = ? AND sede = ?');
    const item = itemStmt.get(productId, sede);

    if (!item) {
      return res.status(404).json({ error: 'Inventory record not found for this product and sede' });
    }

    const available = item.stock - item.reserved;

    if (quantity > available) {
      return res.status(400).json({ 
        error: 'Insufficient stock available for reservation',
        available: available,
        requested: quantity
      });
    }

    const newReserved = item.reserved + quantity;
    const updateStmt = db.prepare(`
      UPDATE inventory 
      SET reserved = ?, updated_at = ? 
      WHERE product_id = ? AND sede = ?
    `);
    
    updateStmt.run(newReserved, new Date().toISOString(), productId, sede);
    
    res.json({ 
      message: 'Reservation successful', 
      product_id: productId, 
      sede, 
      reserved: newReserved,
      available_now: item.stock - newReserved
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to reserve stock', details: error.message });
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
  console.log(`[${new Date().toISOString()}] Inventory service listening on port ${port}`);
});
