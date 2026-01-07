const express = require('express');
const router = express.Router();
const { analyzeAndSchedule } = require('./scheduler');

// Cette route sera accessible via http://localhost:3001/api/ai/process
router.post('/process', analyzeAndSchedule);

// Optionnel : une route de santé pour vérifier si le micro-service tourne
router.get('/health', (req, res) => {
    res.json({ status: "L'IA de planification est opérationnelle" });
});

module.exports = router;