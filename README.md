# Videogame Store Microservices

Este proyecto contiene una estructura de microservicios en Node.js para un almacén de videojuegos físico y virtual.

## Servicios

1. **api-gateway** (Puerto 3000): Enruta peticiones a los otros servicios.
2. **catalog-service** (Puerto 3001): Catálogo de videojuegos, utiliza SQLite.
3. **inventory-service** (Puerto 3002): Inventario físico por sede, utiliza SQLite.
4. **order-service** (Puerto 3003): Órdenes y reservas, se comunica con catalog e inventory vía HTTP, utiliza SQLite.

## Prerrequisitos

- Docker y Docker Compose instalados.

## Configuración Inicial

1. Clona este repositorio:
   ```bash
   git clone <url-del-repositorio>
   cd videogame-store-microservices
   ```
2. Crea tu archivo `.env` basándote en el archivo `.env.example`:
   ```bash
   cp .env.example .env
   ```

## Ejecución

Para levantar todos los servicios, ejecuta el siguiente comando en la raíz del proyecto:

```bash
docker compose up --build
```

Esto descargará las dependencias, construirá las imágenes y levantará los contenedores en la red `videogame-net`.

## Probar

Puedes probar el API Gateway que enrutará a los microservicios:

- Catálogo: `http://localhost:3000/api/catalog`
- Inventario: `http://localhost:3000/api/inventory`
- Órdenes: `POST http://localhost:3000/api/orders`

## Detener

Para detener los servicios y eliminar los contenedores, ejecuta:

```bash
docker compose down
```
