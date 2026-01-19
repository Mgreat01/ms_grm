// src/routes.js
const express = require('express');
const router = express.Router();
const { analyzeAndSchedule } = require('./scheduler');

// Route principale pour le scheduling
router.post('/process', analyzeAndSchedule);

// Route de santé (health check)
router.get('/health', (req, res) => {
  res.json({ status: "L'IA de planification est opérationnelle" });
});

module.exports = router;
