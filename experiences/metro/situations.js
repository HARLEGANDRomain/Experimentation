// Situations de départ : une disposition de stations, parfois une rivière, parfois des lignes déjà tracées.
import { tirerType } from "./simulation.js";

function alea(graine) {
  let s = graine >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Semis de stations sans chevauchement, autour d'un centre (rayon normalisé).
function semis(R, r, n, cx, cy, ray, ecart, filtre = () => true) {
  const ajout = [];
  for (let essai = 0; ajout.length < n && essai < n * 80; essai++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * ray;
    const u = cx + Math.cos(a) * d, v = cy + Math.sin(a) * d * 1.1;
    if (u < 0.03 || u > 0.97 || v < 0.03 || v > 0.97 || !filtre(u, v)) continue;
    if (R.stations.some((s) => Math.hypot(s.u - u, s.v - v) < ecart)) continue;
    ajout.push(R.ajouterStation(u, v, tirerType(r), -1));
  }
  return ajout;
}

export const SITUATIONS = {
  depart: {
    nom: "Premiers pas",
    croissance: true,
    creer(R) {
      R.ajouterStation(0.32, 0.56, "habitat", -1);
      R.ajouterStation(0.6, 0.38, "bureaux", -1);
      R.ajouterStation(0.56, 0.72, "parc", -1);
    },
  },
  dense: {
    nom: "Centre dense",
    croissance: false,
    creer(R) {
      const r = alea(11);
      R.ajouterStation(0.5, 0.5, "monument", -1);
      semis(R, r, 19, 0.5, 0.5, 0.46, 0.13);
    },
  },
  fleuve: {
    nom: "Fleuve",
    croissance: true,
    creer(R) {
      // Rivière en bande ondulée qui traverse la carte en biais
      const haut = [], bas = [];
      for (let i = 0; i <= 24; i++) {
        const u = -0.1 + (i / 24) * 1.2;
        const c = 0.36 + u * 0.22 + Math.sin(u * 7) * 0.05, e = 0.045 + Math.sin(u * 3 + 1) * 0.012;
        haut.push([u, c - e]); bas.unshift([u, c + e]);
      }
      R.eauN = [...haut, ...bas];
      R.cadrer(R.zone.x, R.zone.y, R.zone.l, R.zone.h);
      const r = alea(5);
      const riv = (u) => 0.36 + u * 0.22 + Math.sin(u * 7) * 0.05;
      semis(R, r, 7, 0.32, 0.22, 0.3, 0.15, (u, v) => v < riv(u) - 0.1);
      semis(R, r, 7, 0.66, 0.76, 0.3, 0.15, (u, v) => v > riv(u) + 0.1);
    },
  },
  couronne: {
    nom: "Couronne",
    croissance: false,
    creer(R) {
      R.ajouterStation(0.5, 0.5, "monument", -1);
      const anneau = ["bureaux", "sante", "bureaux", "parc", "bureaux", "sante", "bureaux", "parc"];
      anneau.forEach((t, k) => { const a = (k / 8) * Math.PI * 2 + 0.2; R.ajouterStation(0.5 + Math.cos(a) * 0.2, 0.5 + Math.sin(a) * 0.24, t, -1); });
      for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2 + 0.5; R.ajouterStation(0.5 + Math.cos(a) * 0.44, 0.5 + Math.sin(a) * 0.44, "habitat", -1); }
    },
  },
  reseau: {
    nom: "Réseau en service",
    croissance: false,
    creer(R) {
      const S = {};
      const pose = (k, u, v, t) => { S[k] = R.ajouterStation(u, v, t, -1).id; };
      pose("a", 0.06, 0.2, "habitat"); pose("b", 0.24, 0.3, "habitat"); pose("c", 0.42, 0.42, "bureaux");
      pose("d", 0.6, 0.42, "monument"); pose("e", 0.78, 0.55, "bureaux"); pose("f", 0.94, 0.78, "habitat");
      pose("g", 0.36, 0.08, "parc"); pose("h", 0.48, 0.7, "sante"); pose("i", 0.52, 0.94, "habitat");
      pose("j", 0.82, 0.18, "habitat"); pose("k", 0.2, 0.62, "habitat"); pose("l", 0.08, 0.88, "parc");
      pose("m", 0.7, 0.86, "parc"); pose("n", 0.92, 0.36, "sante");
      const L = (ks, couleur, rames, boucle = false) => { const l = R.creerLigne(ks.map((k) => S[k]), couleur, rames); l.boucle = boucle; };
      L(["a", "b", "c", "d", "e", "f"], "#ff4b5c", 2);
      L(["g", "c", "h", "i"], "#25c4e8", 2);
      L(["j", "d", "h", "k", "l"], "#ffd84a", 2);
      L(["n", "e", "m", "i", "h", "d", "j"], "#a66bff", 2, true);
    },
  },
};

export function chargerSituation(R, cle) {
  const sit = SITUATIONS[cle];
  R.vider();
  R.params.croissance = sit.croissance;
  R.prochaineStation = R.t + 7;
  sit.creer(R);
  R.sale = true;
  R.synchroniser();
  return sit;
}
