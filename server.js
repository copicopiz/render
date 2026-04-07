// server.js - Servidor para recibir telemetría del sistema
// LABORATORIO ACADÉMICO - No usar en producción

const express = require('express');
const { MongoClient } = require('mongodb');

const app = express();
app.use(express.json({ limit: '10mb' }));

// ============================================================
// CONFIGURACIÓN - REEMPLAZA CON TU CADENA DE ATLAS
// ============================================================
// La cadena que te dio Atlas es:
// mongodb+srv://lab_user:3EA788B0@cluster0.dvfwssp.mongodb.net/?appName=Cluster0
// ============================================================

// server.js - CONEXIÓN ESTÁNDAR (no SRV)
const MONGODB_URI = "mongodb://lab_user:3EA788B0@ac-ynm9ldc-shard-00-00.dvfwssp.mongodb.net:27017,ac-ynm9ldc-shard-00-01.dvfwssp.mongodb.net:27017,ac-ynm9ldc-shard-00-02.dvfwssp.mongodb.net:27017/?ssl=true&replicaSet=atlas-1407qv-shard-0&authSource=admin&appName=Cluster0";
const DB_NAME = "telemetry_lab";
const COLLECTION_NAME = "system_logs";

let collection;

// Conexión a MongoDB Atlas
async function connectDB() {
    try {
        const client = new MongoClient(MONGODB_URI);
        await client.connect();
        console.log("✅ Conectado a MongoDB Atlas");
        
        const db = client.db(DB_NAME);
        collection = db.collection(COLLECTION_NAME);
        
        // Crear índice para búsquedas rápidas por timestamp
        await collection.createIndex({ receivedAt: -1 });
        
        return client;
    } catch (error) {
        console.error("❌ Error conectando a MongoDB:", error.message);
        process.exit(1);
    }
}

// ============================================================
// ENDPOINTS DEL SERVIDOR
// ============================================================

// Endpoint principal - recibe JSON de tu C++
app.post('/collect', async (req, res) => {
    try {
        const telemetryData = req.body;
        
        // Añadir metadata automática
        const enrichedData = {
            ...telemetryData,
            receivedAt: new Date(),
            sourceIP: req.ip,
            userAgent: req.headers['user-agent'] || "unknown"
        };
        
        // Insertar en MongoDB
        const result = await collection.insertOne(enrichedData);
        
        console.log(`📥 Dato recibido - ID: ${result.insertedId}`);
        
        res.json({ 
            status: "ok", 
            id: result.insertedId,
            message: "Dato almacenado correctamente"
        });
        
    } catch (error) {
        console.error("Error:", error.message);
        res.status(400).json({ 
            status: "error", 
            message: error.message 
        });
    }
});

// Endpoint para ver los últimos logs (debug)
app.get('/logs', async (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 20;
        const logs = await collection
            .find({})
            .sort({ receivedAt: -1 })
            .limit(limit)
            .toArray();
        
        res.json({ 
            total: logs.length, 
            logs: logs 
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Endpoint para estadísticas
app.get('/stats', async (req, res) => {
    try {
        const total = await collection.countDocuments();
        const last24h = await collection.countDocuments({
            receivedAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
        });
        
        res.json({
            total_records: total,
            last_24h: last24h,
            database: DB_NAME,
            collection: COLLECTION_NAME
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Health check
app.get('/health', (req, res) => {
    res.json({ 
        status: "alive", 
        timestamp: new Date(),
        mongodb: collection ? "connected" : "disconnected"
    });
});

// ============================================================
// INICIAR SERVIDOR
// ============================================================

const PORT = process.env.PORT || 3000;

async function startServer() {
    await connectDB();
    
    app.listen(PORT, () => {
        console.log(`
╔════════════════════════════════════════════════════╗
║     SERVIDOR DE TELEMETRÍA - LABORATORIO          ║
╠════════════════════════════════════════════════════╣
║  Puerto: ${PORT}                                          ║
║  Endpoints:                                         ║
║    POST /collect  - Enviar datos                   ║
║    GET  /logs      - Ver datos                     ║
║    GET  /stats     - Estadísticas                  ║
║    GET  /health    - Health check                  ║
╚════════════════════════════════════════════════════╝
        `);
    });
}

startServer();