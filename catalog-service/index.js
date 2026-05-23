const express = require('express');
const Database = require('better-sqlite3');
const app = express();
const port = process.env.PORT || 3001;

app.use(express.json());

// Logging Middleware con timestamp
app.use((req, res, next) => {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${req.method} ${req.url}`);
  next();
});

// Base de datos (SQLite)
const db = new Database('catalog.db');

// Crear tabla
db.exec(`
  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    console TEXT NOT NULL,
    genre TEXT NOT NULL,
    price REAL NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('physical', 'digital')),
    stock INTEGER NOT NULL DEFAULT 0
  );
`);

// Insertar datos iniciales
const stmtCount = db.prepare('SELECT COUNT(*) AS count FROM products');
const count = stmtCount.get().count;

if (count === 0) {
  const insert = db.prepare(`
    INSERT INTO products (title, console, genre, price, type, stock)
    VALUES (@title, @console, @genre, @price, @type, @stock)
  `);

  const dummyGames = [
    { title: 'The Legend of Zelda: Tears of the Kingdom', console: 'Nintendo Switch', genre: 'Action-Adventure', price: 69.99, type: 'physical', stock: 50 },
    { title: 'God of War Ragnarök', console: 'PlayStation 5', genre: 'Action-Adventure', price: 69.99, type: 'physical', stock: 30 },
    { title: 'Elden Ring', console: 'PC', genre: 'RPG', price: 59.99, type: 'digital', stock: 999 },
    { title: 'Super Mario Bros. Wonder', console: 'Nintendo Switch', genre: 'Platformer', price: 59.99, type: 'physical', stock: 45 },
    { title: 'Spider-Man 2', console: 'PlayStation 5', genre: 'Action-Adventure', price: 69.99, type: 'physical', stock: 25 },
    { title: 'Cyberpunk 2077', console: 'PC', genre: 'RPG', price: 29.99, type: 'digital', stock: 999 }
  ];

  const insertMany = db.transaction((games) => {
    for (const game of games) insert.run(game);
  });

  insertMany(dummyGames);
  console.log(`[${new Date().toISOString()}] Seeded 6 dummy games into database.`);
}

// ---------------------------------------------------------
// Endpoints
// ---------------------------------------------------------

// GET /health - Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'catalog' });
});

// GET /catalog/search?q=&console= - Búsqueda
app.get('/catalog/search', (req, res) => {
  try {
    const { q, console: consoleQuery } = req.query;
    let queryStr = 'SELECT * FROM products WHERE 1=1';
    const params = [];

    if (q) {
      queryStr += ' AND title LIKE ?';
      params.push(`%${q}%`);
    }

    if (consoleQuery) {
      queryStr += ' AND console = ?';
      params.push(consoleQuery);
    }

    const stmt = db.prepare(queryStr);
    const results = stmt.all(...params);
    res.json(results);
  } catch (error) {
    res.status(500).json({ error: 'Failed to search products', details: error.message });
  }
});

// GET /catalog/products - Lista todos los productos
app.get('/catalog/products', (req, res) => {
  try {
    const stmt = db.prepare('SELECT * FROM products');
    const products = stmt.all();
    res.json(products);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch products', details: error.message });
  }
});

// GET /catalog/products/:id - Detalle de un producto
app.get('/catalog/products/:id', (req, res) => {
  try {
    const stmt = db.prepare('SELECT * FROM products WHERE id = ?');
    const product = stmt.get(req.params.id);
    
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }
    
    res.json(product);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch product', details: error.message });
  }
});

// POST /catalog/products - Crear producto (Admin)
app.post('/catalog/products', (req, res) => {
  try {
    const isAdmin = req.headers['x-admin'];
    if (isAdmin !== 'true') {
      return res.status(403).json({ error: 'Forbidden: x-admin header is required' });
    }

    const { title, console, genre, price, type, stock } = req.body;

    if (!title || !console || !genre || price === undefined || !type || stock === undefined) {
      return res.status(400).json({ error: 'Bad Request: Missing required fields' });
    }

    if (type !== 'physical' && type !== 'digital') {
      return res.status(400).json({ error: 'Bad Request: Type must be physical or digital' });
    }

    const stmt = db.prepare(`
      INSERT INTO products (title, console, genre, price, type, stock)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    
    const info = stmt.run(title, console, genre, price, type, stock);
    
    res.status(201).json({ 
      id: info.lastInsertRowid, 
      title, console, genre, price, type, stock 
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create product', details: error.message });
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
  console.log(`[${new Date().toISOString()}] Catalog service listening on port ${port}`);
});
