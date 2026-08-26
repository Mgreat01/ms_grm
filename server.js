require('dotenv').config(); // Charger les variables d'environnement en premier
const express = require('express');
const aiRoutes = require('./src/routes');

const app = express();

// Middleware pour parser le JSON
app.use(express.json());

// Routes
app.use('/api/ai', aiRoutes);

// Gestion d'erreur globale si le micro-service ne trouve pas de route
app.use((req, res) => {
    res.status(404).json({ message: "Route non trouvée sur le micro-service IA" });
});

const PORT = process.env.PORT_AI_SERVICE || process.env.PORT || 3001;

app.listen(PORT, () => {
    console.log(` Micro-service IA actif sur http://localhost:${PORT}`);
    console.log(` Point d'entrée : http://localhost:${PORT}/api/ai/process`);
});
