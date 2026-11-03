// src/scheduler.js
const { randomUUID } = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const disconnectDatabase = () => prisma.$disconnect();

const buildSlotDate = (date, heure) => {
  const [hours, minutes] = heure.split(':').map(Number);
  const slotDate = new Date(date);
  slotDate.setHours(hours, minutes, 0, 0);
  return slotDate;
};

/**
 * Analyse les symptômes et planifie automatiquement un rendez-vous
 */
const analyzeAndSchedule = async (req, res) => {
  try {
    const { nom_patient, email_patient, numero_patient, symptomeIds } = req.body;

    if (!nom_patient || !email_patient || !numero_patient || !Array.isArray(symptomeIds) || symptomeIds.length === 0) {
      return res.status(400).json({
        error: "nom_patient, email_patient, numero_patient et symptomeIds sont requis."
      });
    }

    const parsedSymptomeIds = [...new Set(symptomeIds.map(id => Number.parseInt(id, 10)))];
    if (parsedSymptomeIds.some(Number.isNaN)) {
      return res.status(400).json({ error: "symptomeIds contient un identifiant invalide." });
    }

    // 1. Récupérer les symptômes et leurs spécialités associées
    const symptomesDb = await prisma.symptome.findMany({
      where: { id: { in: parsedSymptomeIds } },
      include: { specialites: true }
    });

    if (symptomesDb.length !== parsedSymptomeIds.length) {
      return res.status(404).json({ error: "Un ou plusieurs symptômes sont inconnus." });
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
        const heureRdv = buildSlotDate(item.slot.date, item.slot.heure_debut);
        const isTaken = await prisma.rendezVous.findFirst({
          where: {
            medecinId: item.medecin.id,
            date_rdv: item.slot.date,
            heure_rdv: heureRdv,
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

    // 4. Création atomique du rendez-vous
    const heureRdv = buildSlotDate(bestSlot.date, bestSlot.heure_debut);
    const finalRdv = await prisma.$transaction(async (transaction) => {
      const conflit = await transaction.rendezVous.findFirst({
        where: {
          medecinId: selectedMedecin.id,
          date_rdv: bestSlot.date,
          heure_rdv: heureRdv,
          statut: { not: "annule" },
        },
        select: { id: true },
      });

      if (conflit) {
        const error = new Error("Le créneau vient d'être réservé.");
        error.code = "SLOT_CONFLICT";
        throw error;
      }

      return transaction.rendezVous.create({
        data: {
          uuid: randomUUID(),
          nom_patient,
          email_patient,
          numero_patient,
          statut: "confirme",
          date_rdv: bestSlot.date,
          heure_rdv: heureRdv,
          specialiteId: finalSpecialiteId,
          medecinId: selectedMedecin.id,
          symptomes: {
            connect: symptomesDb.map((s) => ({ id: s.id })),
          },
        },
        include: {
          medecin: {
            select: { id: true, noms_complet: true },
          },
          specialite: {
            select: { id: true, nom: true },
          },
        },
      });
    }, { isolationLevel: "Serializable" });

    res.status(201).json({
      success: true,
      data: finalRdv,
    });

  } catch (err) {
    console.error("Erreur Scheduler:", err);
    if (err.code === "SLOT_CONFLICT" || err.code === "P2034") {
      return res.status(409).json({ error: "Le créneau vient d'être réservé, veuillez réessayer." });
    }
    res.status(500).json({ error: "Erreur interne de planification." });
  }
};

module.exports = { analyzeAndSchedule, buildSlotDate, disconnectDatabase };
