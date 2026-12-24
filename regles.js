/* Règles de calcul de l'app Habitudes. Aucune dépendance, aucun accès à la page.
   La description en français est dans docs/SPEC.md : les deux changent ensemble. */
(function (racine) {
  const p2 = (n) => String(n).padStart(2, '0');
  const iso = (d) => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  const local = (s, h = 12) => { const [a, m, j] = s.split('-').map(Number); return new Date(a, m - 1, j, h); };
  const plus = (s, n) => { const d = local(s); d.setDate(d.getDate() + n); return iso(d); };

  // La journée va de 5 h à 4 h 59 le lendemain.
  const jourLogique = (maintenant) => { const d = new Date(maintenant); d.setHours(d.getHours() - 5); return iso(d); };
  const numJour = (s) => ((local(s).getDay() + 6) % 7) + 1; // lundi = 1, dimanche = 7
  const lundi = (s) => plus(s, 1 - numJour(s));

  // Un engagement garde toutes ses versions : modifier aujourd'hui ne change pas hier.
  function version(e, date) {
    let v = null;
    for (const x of e.versions || []) if (x.depuis <= date && (!v || x.depuis >= v.depuis)) v = x;
    return !v || v.supprime || v.actif === false ? null : v;
  }
  function premierJour(e) { return (e.versions || []).reduce((m, v) => (!m || v.depuis < m ? v.depuis : m), null); }

  const copie = (e, v) => ({ id: e.id, type: e.type, nom: v.nom, montant: v.montant || 0, objectif: v.objectif || 0, minutes: v.minutes || 0 });
  const trier = (es) => [...es].sort((a, b) => (a.ordre || 0) - (b.ordre || 0));

  // Ce qui est prévu un jour donné. Une journée validée garde sa propre liste.
  function prevus(ctx, date) {
    const doc = ctx.jours[date];
    if (doc && doc.liste) return doc.liste;
    const n = numJour(date);
    return trier(ctx.engagements).filter((e) => e.type !== 'hebdo').map((e) => [e, version(e, date)])
      .filter(([, v]) => v && (v.jours || [1, 2, 3, 4, 5, 6, 7]).includes(n)).map(([e, v]) => copie(e, v));
  }

  // Validée à la main, ou d'office 48 h après la fin de la journée.
  function clos(ctx, date) {
    const doc = ctx.jours[date];
    if (doc && doc.valideLe) return true;
    return ctx.maintenant >= local(plus(date, 3), 5);
  }

  // 'oui', 'non' ou null (pas encore de réponse).
  function etat(ctx, date, item) {
    const doc = ctx.jours[date] || {};
    if (item.type === 'compteur') {
      const n = (doc.comptes || {})[item.id] || 0;
      return n >= item.objectif ? 'oui' : clos(ctx, date) ? 'non' : null;
    }
    return (doc.rep || {})[item.id] || (clos(ctx, date) ? 'non' : null);
  }

  const off = (ctx, date) => (ctx.jours[date] || {}).off || null;
  const compteDepuis = (ctx, date) => date >= ctx.config.debut;

  // Nombre de réponses payantes qui manquent avant de pouvoir valider.
  function manquantes(ctx, date) {
    const rep = (ctx.jours[date] || {}).rep || {};
    return prevus(ctx, date).filter((i) => i.type === 'habitude' && i.montant > 0 && !rep[i.id]).length;
  }

  // Après 20 h, ou pour un jour passé, seule la maladie reste possible.
  function motifs(ctx, date) {
    const tous = ['Malade', 'Voyage', 'Autre'];
    return ctx.maintenant < local(date, 20) ? tous : ['Malade'];
  }

  // Les objectifs à la semaine, pour la semaine qui commence le lundi donné.
  function hebdos(ctx, lun) {
    const dim = plus(lun, 6);
    const joursOff = [0, 1, 2, 3, 4, 5, 6].filter((n) => off(ctx, plus(lun, n))).length;
    const fini = ctx.maintenant >= local(plus(lun, 7), 5);
    return trier(ctx.engagements).filter((e) => e.type === 'hebdo').map((e) => [e, version(e, dim)]).filter(([, v]) => v).map(([e, v]) => {
      const seances = [...new Set(((ctx.semaines[lun] || {}).seances || {})[e.id] || [])].sort();
      const annule = joursOff >= 4;
      const entiere = premierJour(e) <= lun && lun >= ctx.config.debut;
      const manque = fini && entiere && !annule ? Math.max(0, v.objectif - seances.length) : 0;
      return { ...copie(e, v), seances, annule, entiere, fini, manque };
    });
  }

  function plafond(ctx, mois) {
    let p = null;
    for (const x of ctx.config.plafonds || []) if (x.depuis <= mois && (!p || x.depuis >= p.depuis)) p = x;
    return p && p.montant > 0 ? p.montant : Infinity;
  }

  // Tous les ratés qui coûtent, dans l'ordre, avec le plafond du mois appliqué.
  function rates(ctx) {
    const fin = jourLogique(ctx.maintenant), liste = [];
    for (let d = ctx.config.debut; d <= fin; d = plus(d, 1)) {
      if (clos(ctx, d) && !off(ctx, d)) {
        for (const i of prevus(ctx, d)) if (i.montant > 0 && etat(ctx, d, i) === 'non') liste.push({ date: d, id: i.id, nom: i.nom, montant: i.montant });
      }
      if (numJour(d) === 7) {
        for (const h of hebdos(ctx, lundi(d))) for (let k = 0; k < h.manque; k++) if (h.montant > 0) liste.push({ date: d, id: h.id, nom: h.nom, montant: h.montant });
      }
    }
    const cumul = {};
    for (const r of liste) {
      const mois = r.date.slice(0, 7), deja = cumul[mois] || 0;
      r.compte = Math.max(0, Math.min(r.montant, plafond(ctx, mois) - deja));
      cumul[mois] = deja + r.compte;
    }
    return liste;
  }

  const somme = (rs) => rs.reduce((t, r) => t + r.compte, 0);
  const api = { iso, local, plus, jourLogique, numJour, lundi, version, prevus, clos, etat, off, compteDepuis, manquantes, motifs, hebdos, plafond, rates, somme };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else racine.Regles = api;
})(typeof self !== 'undefined' ? self : this);
