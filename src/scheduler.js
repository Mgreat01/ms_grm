const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { v4: uuidv4 } = require('uuid');

const analyzeAndSchedule = async (req, res) => {
    try {
        const { nom_patient, email_patient, numero_patient, symptomeIds } = req.body;

        // 1. Récupérer les symptômes et leurs spécialités
        const symptomes = await prisma.symptome.findMany({
            where: { id: { in: symptomeIds.map(id => parseInt(id)) } },
            include: { specialites: true }
        });

        // 2. LOGIQUE DE SCORING (Calcul de la spécialité dominante)
        const scores = {};
        symptomes.forEach(s => {
            s.specialites.forEach(spec => {
                scores[spec.id] = (scores[spec.id] || 0) + 1;
            });
        });

        // Trier par score (le plus de correspondances en premier)
        const sortedSpecs = Object.entries(scores).sort((a, b) => b[1] - a[1]);
        
        if (sortedSpecs.length === 0) {
            return res.status(404).json({ error: "Aucune spécialité ne correspond." });
        }

        const topSpecialiteId = parseInt(sortedSpecs[0][0]);

        // 3. Trouver le médecin le plus tôt libre pour cette spécialité
        const medecins = await prisma.utilisateur.findMany({
            where: { specialiteId: topSpecialiteId, type: 'medecin', estActif: true },
            include: { 
                disponibilites: { 
                    where: { date: { gte: new Date() } },
                    orderBy: { date: 'asc' }
                } 
            }
        });

        let bestSlot = null;
        let selectedMedecin = null;

        // Aplatir et trier tous les créneaux disponibles
        let allSlots = [];
        medecins.forEach(m => {
            m.disponibilites.forEach(d => allSlots.push({ medecin: m, slot: d }));
        });
        allSlots.sort((a, b) => new Date(a.slot.date) - new Date(b.slot.date));

        for (const item of allSlots) {
            const isTaken = await prisma.rendezVous.findFirst({
                where: { medecinId: item.medecin.id, date_rdv: item.slot.date }
            });

            if (!isTaken) {
                bestSlot = item.slot;
                selectedMedecin = item.medecin;
                break;
            }
        }

        if (!bestSlot) return res.status(400).json({ error: "Aucun créneau libre." });

        // 4. Enregistrement du RDV avec relation multi-symptômes
        const finalRdv = await prisma.rendezVous.create({
            data: {
                uuid: uuidv4(),
                nom_patient,
                email_patient,
                numero_patient,
                statut: "confirme",
                date_rdv: bestSlot.date,
                heure_rdv: bestSlot.date,
                specialiteId: topSpecialiteId,
                medecinId: selectedMedecin.id,
                symptomes: { connect: symptomeIds.map(id => ({ id: parseInt(id) })) }
            },
            include: { symptomes: true, medecin: true }
        });

        res.status(201).json(finalRdv);

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Erreur lors de l'analyse." });
    }
};

module.exports = { analyzeAndSchedule };