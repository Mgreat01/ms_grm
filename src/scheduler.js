// src/scheduler.js
const { v4: uuidv4 } = require('uuid');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

/**
 * Analyse les symptômes et planifie automatiquement un rendez-vous
 */
const analyzeAndSchedule = async (req, res) => {
  try {
    const { nom_patient, email_patient, numero_patient, symptomeIds } = req.body;

    if (!symptomeIds || !Array.isArray(symptomeIds) || symptomeIds.length === 0) {
      return res.status(400).json({ error: "Un tableau de symptomeIds est requis." });
    }

    // 1. Récupérer les symptômes et leurs spécialités associées
    const symptomesDb = await prisma.symptome.findMany({
      where: { id: { in: symptomeIds.map(id => parseInt(id)) } },
      include: { specialites: true }
    });

    if (symptomesDb.length === 0) {
      return res.status(404).json({ error: "Aucun symptôme valide trouvé." });
    }

    // 2. Calculer les scores des spécialités
    const scores = {};
    symptomesDb.forEach(s => {
      s.specialites.forEach(spec => {
        scores[spec.id] = (scores[spec.id] || 0) + 1;
      });
    });

    const sortedSpecs = Object.entries(scores)
      .sort((a, b) => b[1] - a[1])
      .map(entry => parseInt(entry[0]));

    let bestSlot = null;
    let selectedMedecin = null;
    let finalSpecialiteId = null;

    // 3. Boucle sur les spécialités
    for (const specId of sortedSpecs) {
      const medecins = await prisma.utilisateur.findMany({
        where: { specialiteId: specId, type: 'medecin', estActif: true },
        include: {
          disponibilites: {
            where: { date: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } },
            orderBy: { date: 'asc' }
          }
        }
      });

      let possibleSlots = [];
      medecins.forEach(m => {
        m.disponibilites.forEach(d => {
          possibleSlots.push({ medecin: m, slot: d });
        });
      });

      possibleSlots.sort((a, b) => {
        const dateA = new Date(a.slot.date).getTime();
        const dateB = new Date(b.slot.date).getTime();
        return dateA - dateB || a.slot.heure_debut.localeCompare(b.slot.heure_debut);
      });

      for (const item of possibleSlots) {
        const isTaken = await prisma.rendezVous.findFirst({
          where: {
            medecinId: item.medecin.id,
            date_rdv: item.slot.date,
            statut: { not: "annule" }
          }
        });

        if (!isTaken) {
          bestSlot = item.slot;
          selectedMedecin = item.medecin;
          finalSpecialiteId = specId;
          break;
        }
      }

      if (bestSlot) break;
    }

    if (!bestSlot) {
      return res.status(400).json({
        error: "Désolé, aucun créneau libre n'est disponible pour vos symptômes actuellement."
      });
    }

    // 4. Création du rendez-vous
    const finalRdv = await prisma.rendezVous.create({
      data: {
        uuid: uuidv4(),
        nom_patient,
        email_patient,
        numero_patient,
        statut: "confirme",
        date_rdv: bestSlot.date,
        heure_rdv: bestSlot.date,
        specialiteId: finalSpecialiteId,
        medecinId: selectedMedecin.id,
    
        symptomes: {
          connect: symptomesDb.map((s) => ({ id: s.id })),
        },
      },
    
      include: {
        medecin: {
          select: {
            id: true,
            noms_complet: true,
          },
        },
    
        specialite: {
          select: {
            id: true,
            nom: true,
          },
        },
      },
    });

    res.status(201).json({
      success: true,
      data: finalRdv,
    });

  } catch (err) {
    console.error("Erreur Scheduler:", err);
    res.status(500).json({ error: "Erreur interne de planification." });
  }
};

module.exports = { analyzeAndSchedule };
