/* Woolib « Livrer » (23/12) : tout ce qui se transporte, au même endroit.
   #/livrer : que faut-il transporter ? (colis, achat en magasin : prix immédiat, express.js ; meuble, matériel, déménagement : devis) ;
   #/transport/nouveau?type= : la demande en quatre étapes ; #/transport/ID : devis reçus, suivi, code, avis (client) ou mission (transporteur) ; #/transporteur : l'espace du transporteur.
   25/12 (transport.sql version 2) : monter ou installer (une seule adresse), véhicule à déplacer (plateau ou conduit), photos de la demande, « Refaire cette demande ».
   Prix, volumes, étapes et confidentialité : transport.sql. Tant qu'il n'est pas installé (TRANSPORT faux), les services sur devis sont annoncés « Bientôt ».
   Code dans une IIFE (portée globale partagée) ; aucun JS en ligne (CSP). */
(() => {
'use strict';
// mêmes clés et volumes que transport_volumes() (transport.sql) : ici pour l'affichage seulement, la base recalcule
const OBJETS = { canape: ['Canapé', 2], fauteuil: ['Fauteuil', .8], lit: ['Lit et sommier', 1.5], matelas: ['Matelas', .6], armoire: ['Armoire', 2], commode: ['Commode', .7], table: ['Table', .8], chaise: ['Chaise', .2], bureau: ['Bureau', .8],
  etagere: ['Étagère', .5], tv: ['Télévision', .2], refrigerateur: ['Réfrigérateur', 1], lave_linge: ['Lave-linge', .5], cuisiniere: ['Cuisinière', .5], velo: ['Vélo', .6], carton: ['Carton', .1], sac: ['Sac', .05],
  palette: ['Palette', 1.5], planches: ['Lot de planches ou tubes', .4], outillage: ['Outillage, machine', .3], autre: ['Autre objet', .5],
  voiture: ['Voiture', 12], utilitaire: ['Utilitaire, fourgon', 25], moto: ['Moto', 2.5], scooter: ['Scooter', 1.5], quad: ['Quad', 4], bateau: ['Bateau, jet-ski', 25], remorque: ['Remorque', 10], engin: ['Engin de chantier', 20],
  montage_meuble: ['Monter un meuble', .1], montage_cuisine: ['Monter une cuisine', .1], demontage: ['Démonter un meuble', .1], fixation: ['Fixer au mur (TV, étagère, rideau)', .1], electromenager: ['Mettre en place un appareil', .1], porter: ['Porter ou déplacer des choses lourdes', .1], tache_autre: ['Autre coup de main', .1] };
const TYPES_T = {
  meuble: { ico: 'canape', nom: 'Meuble ou gros objet', court: 'Meuble', ex: 'Canapé, frigo, matelas, vélo', objets: ['canape', 'fauteuil', 'lit', 'matelas', 'armoire', 'commode', 'table', 'chaise', 'refrigerateur', 'lave_linge', 'cuisiniere', 'tv', 'velo', 'autre'] },
  demenagement: { ico: 'camion', nom: 'Déménagement', court: 'Déménagement', ex: 'Studio, appartement, maison', objets: ['carton', 'sac', 'canape', 'fauteuil', 'lit', 'matelas', 'armoire', 'commode', 'table', 'chaise', 'bureau', 'etagere', 'tv', 'refrigerateur', 'lave_linge', 'cuisiniere', 'velo', 'autre'] },
  materiel: { ico: 'materiel', nom: 'Matériel ou matériaux', court: 'Matériel', ex: 'Palette, planches, outillage', objets: ['palette', 'planches', 'outillage', 'carton', 'autre'] },
  vehicule: { v: 2, ico: 'taxi', nom: 'Véhicule à déplacer', court: 'Véhicule', ex: 'Voiture, moto, bateau, engin', objets: ['voiture', 'moto', 'scooter', 'utilitaire', 'quad', 'bateau', 'remorque', 'engin'] },
  amenagement: { v: 2, ico: 'outils', nom: 'Monter ou installer', court: 'Monter', ex: 'Meuble, cuisine, TV au mur', objets: ['montage_meuble', 'montage_cuisine', 'demontage', 'fixation', 'electromenager', 'porter', 'tache_autre'] } };
const typesOuverts = () => Object.entries(TYPES_T).filter(([, x]) => !x.v || TRANSPORT >= x.v);   // version 2 pas encore installée : ces deux services restent cachés
const sansVolume = ty => ty === 'vehicule' || ty === 'amenagement';
// points de départ d'un déménagement : une base à corriger, pour ne pas partir d'une liste vide
const DEPARTS = { Studio: { carton: 15, lit: 1, table: 1, chaise: 2, refrigerateur: 1 }, 'Deux pièces': { carton: 25, canape: 1, lit: 1, armoire: 1, table: 1, chaise: 4, tv: 1, refrigerateur: 1, lave_linge: 1 },
  'Maison': { carton: 50, canape: 1, fauteuil: 1, lit: 3, armoire: 3, commode: 2, table: 2, chaise: 6, tv: 1, refrigerateur: 1, lave_linge: 1, cuisiniere: 1 } };
const AIDES = { transport: ['Transport seul', 'Vous chargez et déchargez'], chargement: ['Avec aide au chargement', 'Le transporteur porte avec vous'], complet: ['Tout compris', 'Le transporteur porte, démonte et remonte'],
  plateau: ['Sur un plateau ou une remorque', 'Le véhicule ne roule pas : panne, moto, bateau'], conduit: ['Conduit par un professionnel', 'Le véhicule roule et il est assuré'],
  outils_pro: ['Le professionnel vient avec ses outils', 'Vous n’avez rien à prévoir'], outils_client: ['J’ai les outils sur place', 'Le professionnel vient les mains libres'] };
const aidesDe = ty => ty === 'vehicule' ? ['plateau', 'conduit'] : ty === 'amenagement' ? ['outils_pro', 'outils_client'] : ['transport', 'chargement', 'complet'];
const aideDepart = ty => ty === 'vehicule' ? 'plateau' : ty === 'amenagement' ? 'outils_pro' : 'chargement';
const LISTE_T = { vehicule: 'le véhicule', amenagement: 'le travail à faire' };
const CRENEAUX = { matin: 'Le matin', apresmidi: 'L’après-midi', journee: 'Dans la journée', flexible: 'Peu importe' };
const ST_T = { ouverte: ['att', 'En attente de devis'], acceptee: ['ok', 'Transporteur choisi'], en_cours: ['ok', 'En route'], terminee: ['gris', 'Terminé'], annulee: ['ko', 'Annulé'], expiree: ['gris', 'Date passée'] };
const ST_P = { demande: ['att', 'En vérification'], valide: ['ok', 'Vérifié'], refuse: ['ko', 'Refusé'], suspendu: ['ko', 'Suspendu'] };
const CLE = 'wl-transport';
const m3 = v => String(Math.round(v * 10) / 10).replace('.', ',') + ' m³';
const volume = inv => Object.entries(inv).reduce((t, [k, n]) => t + (OBJETS[k]?.[1] || 0) * n, 0);
const jourLong = j => j ? new Date(j + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) : 'Date à convenir';
const quand = t => t.jour ? `${jourLong(t.jour)}${t.creneau === 'flexible' ? '' : ', ' + CRENEAUX[t.creneau].toLowerCase()}` : 'Date à convenir';
const etage = (n, a) => (n ? `${n}${n === 1 ? 'er' : 'e'} étage` : 'Rez-de-chaussée') + (n ? a ? ', ascenseur' : ', sans ascenseur' : '');
const inventaire = inv => Object.entries(inv).map(([k, n]) => `<li>${esc(OBJETS[k]?.[0] || k)} <b>× ${n}</b></li>`).join('');
const etoiles = (n, nb) => n ? `<span class="tr-note">${ICO.etoile}<b>${String(n).replace('.', ',')}</b> (${nb} avis)</span>` : '<span class="tr-note muted">Pas encore d’avis</span>';
window.ST_TRANSPORT = ST_T; window.NOM_TRANSPORT = t => TYPES_T[t]?.court || 'Transport'; const trajet = (ty, d, a) => ty === 'amenagement' ? d : `${d} → ${a}`; window.TRAJET_TRANSPORT = trajet;

// ============================================================================================ #/livrer
APP.pages.livrer = async () => {
  await chargerRegistre(); if (!modOn('colis')) return pageBientot('colis'); if (!universOuvert('express')) return universFerme('express');
  const terr = territoireActif();
  const carte = (href, ico, t, d, quoi, cls = '') => `<a class="tp-c ${cls}" href="${href}"><span class="tp-i" aria-hidden="true">${ICO[ico]}</span><span class="tp-t"><b>${t}</b><small>${d}</small></span><em class="tp-q">${quoi}</em></a>`;
  const futur = (ico, t) => `<div class="tp-c tp-futur"><span class="tp-i" aria-hidden="true">${ICO[ico]}</span><span class="tp-t"><b>${t}</b><small>Bientôt sur Woolib</small></span></div>`;
  const devis = k => { const x = TYPES_T[k]; return TRANSPORT ? carte('#/transport/nouveau?type=' + k, x.ico, x.nom, x.ex, 'Devis gratuit') : futur(x.ico, x.nom); };
  vue(`<div class="wrap tp"><header class="tp-tete"><h1>Que faut-il transporter ?</h1><p>Une personne vérifiée vient chercher et livre à l’adresse que vous donnez.</p></header>
    <div id="lvCours"></div>
    <section class="tp-g" aria-labelledby="lvT1"><h2 id="lvT1">Petit : un livreur vient, prix affiché tout de suite</h2><div class="tp-l">
      ${carte('#/express', 'colis', 'Un colis', 'Clés, documents, carton jusqu’à 25 kg', 'Voir le prix', 'tp-fort')}
      ${carte('#/express?mode=achat', 'sac', 'Un achat à récupérer', 'Déjà payé en magasin, livré chez vous', 'Voir le prix')}</div></section>
    <section class="tp-g" aria-labelledby="lvT2"><h2 id="lvT2">Gros : des professionnels vous envoient leur prix</h2><div class="tp-l tp-l3">
      ${['meuble', 'demenagement', 'materiel', ...TRANSPORT >= 2 ? ['vehicule'] : []].map(devis).join('')}</div></section>
    ${TRANSPORT >= 2 ? `<section class="tp-g" aria-labelledby="lvT5"><h2 id="lvT5">Un coup de main chez vous</h2><div class="tp-l">${devis('amenagement')}</div></section>` : ''}
    <section class="tp-com" aria-labelledby="lvT3"><h2 id="lvT3">Comment ça marche</h2><ol>
      <li><b>Vous décrivez</b><span>Quoi, d’où, vers où. Deux minutes suffisent.</span></li>
      <li><b>Vous connaissez le prix avant</b><span>Affiché tout de suite pour un colis${TRANSPORT ? ', par devis pour le reste. Vous comparez et vous choisissez.' : '.'}</span></li>
      <li><b>Vous gardez le contrôle</b><span>Un code à 4 chiffres prouve la remise. Sans le code, la livraison n’est pas validée.</span></li></ol></section>
    <section class="tp-pro" aria-labelledby="lvT4"><h2 id="lvT4">C’est votre métier ?</h2><p>Livreur, transporteur, déménageur, monteur, convoyeur : recevez des demandes près de chez vous.</p>
      <div class="actions"><a class="btn btn-sec" href="#/chauffeur?livreur=1">Livrer des colis</a>${TRANSPORT ? '<a class="btn btn-sec" href="#/transporteur">Répondre aux devis</a>' : ''}</div></section></div>`);
  if (!moi) return;
  const [cl, tr] = await Promise.all([q(sb.rpc('mes_colis')).catch(() => []), TRANSPORT ? q(sb.rpc('mes_transports')).catch(() => []) : []]);
  const l = [...cl.filter(c => c.role !== 'livreur' && ['recherche', 'acceptee', 'recupere'].includes(c.statut)).map(c => ['#/colis/' + c.id, 'colis', `Colis pour ${c.depot_nom}`, { recherche: 'Recherche d’un livreur', acceptee: 'Le livreur va le chercher', recupere: 'En livraison' }[c.statut]]),
    ...tr.filter(t => ['ouverte', 'acceptee', 'en_cours'].includes(t.statut)).map(t => ['#/transport/' + t.id, TYPES_T[t.type].ico, trajet(t.type, t.depart, t.arrivee), t.statut === 'ouverte' ? (t.nb_devis ? `${t.nb_devis} devis reçu${t.nb_devis > 1 ? 's' : ''}` : 'En attente de devis') : ST_T[t.statut][1]])];
  const z = $('#lvCours'); if (z && l.length) z.innerHTML = `<section class="tp-cours" aria-label="En cours">${l.slice(0, 4).map(([h, i, t, s]) => `<a href="${h}"><span aria-hidden="true">${ICO[i]}</span><span><b>${esc(t)}</b><small>${esc(s)}</small></span>${ICO.droite}</a>`).join('')}</section>`;
};

// ============================================================================================ la demande, en quatre étapes
const ETAPES = ['Quoi', 'Où', 'Quand', 'Vérifier'];
const INTERDIT = { defaut: '<b>Rien d’interdit n’est transporté</b><small>Ni gaz, ni carburant, ni arme, ni produit dangereux, ni animal. Pas de déchets ni d’encombrants à jeter.</small>',
  vehicule: '<b>J’ai le droit de faire déplacer ce véhicule</b><small>Il est à moi, ou j’ai l’accord du propriétaire. Les papiers seront montrés au professionnel. S’il est conduit sur la route, il est assuré et son contrôle technique est à jour.</small>',
  amenagement: '<b>Pas de travaux sur l’électricité, le gaz ou la plomberie</b><small>Ces travaux demandent un artisan qualifié. Ici : montage, fixation, mise en place et manutention.</small>' };
const brouillon = () => { try { return JSON.parse(sessionStorage.getItem(CLE)); } catch (e) { return null; } };
async function nouvelle() {
  await chargerRegistre(); if (!modOn('colis')) return pageBientot('colis'); if (!TRANSPORT) return aller('#/livrer');
  const p = param(), b0 = brouillon();
  // la demande commencée garde son territoire (l'inscription peut en choisir un autre) ; sauf si la personne en change elle-même en haut de l'écran
  const terr = b0 && b0.etape > 0 && [b0.terr, ''].includes(terrPrefere()) ? b0.terr : territoireActif(), vide = () => ({ terr, etape: 0, type: 'meuble', inventaire: {}, details: '', depart: null, arrivee: null, jour: '', creneau: 'flexible', aide: aideDepart(p.type), telephone: contact?.telephone || '' });
  let d = b0; if (!d || d.terr !== terr) d = vide();
  if (TYPES_T[p.type] && p.type !== d.type) d = { ...vide(), type: p.type };
  if (!TYPES_T[p.type] && !b0) return rediriger('#/livrer');
  if (!typesOuverts().some(([k]) => k === d.type)) d = { ...vide(), aide: 'chargement' };
  if (!d.telephone) d.telephone = contact?.telephone || '';
  const garder = () => { try { sessionStorage.setItem(CLE, JSON.stringify(d)); } catch (e) { /* stockage indisponible */ } };
  let lieux = [], dispo = null, resultats = {};
  vue(`<div class="wrap tr"><a class="tr-retour" href="#/livrer">${ICO.retour}Transporter</a><h1 id="trTitre" tabindex="-1"></h1><ol class="tr-etapes" id="trEtapes" aria-label="Étapes de la demande"></ol><form class="f tr-f" id="trF" novalidate></form></div>`);
  const villes = TERRITOIRES[terr]?.villes || [];
  const adresse = (k, titre) => { const a = d[k];
    return `<fieldset class="tr-lieu"><legend>${titre}</legend>
      ${a ? `<div class="tr-choisi"><span aria-hidden="true">${ICO.pin}</span><b>${esc(a.texte)}</b><button type="button" class="btn btn-s" data-changer="${k}">Changer</button></div>
        <label>Commune<select name="${k}_commune" required><option value="">Choisir</option>${[...new Set([...a.commune && !villes.includes(a.commune) ? [a.commune] : [], ...villes])].map(v => `<option ${v === a.commune ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
        <div class="ligne2" ${d.type === 'vehicule' ? 'hidden' : ''}><label>Étage<select name="${k}_etage">${[...Array(16)].map((_, i) => `<option value="${i}" ${i === a.etage ? 'selected' : ''}>${i ? i : 'Rez-de-chaussée'}</option>`).join('')}</select></label>
          <label class="coche tr-asc" ${a.etage ? '' : 'hidden'}><input type="checkbox" name="${k}_ascenseur" ${a.ascenseur ? 'checked' : ''}> <span>Il y a un ascenseur</span></label></div>`
      : `<div class="tr-rch"><label for="rch-${k}" class="sr-seul">${titre} : adresse</label><input id="rch-${k}" data-rch="${k}" placeholder="Rue, quartier, commune" maxlength="200" autocomplete="off" enterkeyhint="search"><button type="button" class="btn btn-p" data-chercher="${k}">Chercher</button></div>
        <div class="puces">${k === 'depart' ? `<button type="button" data-pos="${k}">${ICO.localiser}Ma position</button>` : ''}${lieux.map((x, i) => `<button type="button" data-lieu="${i}" data-pour="${k}">${ICO.pin}${esc(x.titre)}</button>`).join('')}</div>
        <div class="tr-res" id="res-${k}" aria-live="polite"></div>`}</fieldset>`; };
  const ecrans = [
    () => `<div class="tr-quoi"><span class="tp-i" aria-hidden="true">${ICO[TYPES_T[d.type].ico]}</span><b>${TYPES_T[d.type].nom}</b><a href="#/livrer">Changer</a></div>
      ${d.type === 'demenagement' ? `<div class="tr-base"><span>Partir d’une liste type :</span><div class="puces">${Object.keys(DEPARTS).map(k => `<button type="button" data-base="${k}">${k}</button>`).join('')}</div></div>` : ''}
      <div class="tr-objets">${TYPES_T[d.type].objets.map(k => { const n = d.inventaire[k] || 0; return `<div class="tr-o${n ? ' on' : ''}" data-o="${k}"><span>${OBJETS[k][0]}</span><div class="tr-qte"><button type="button" data-q="-1" aria-label="Retirer : ${OBJETS[k][0]}" ${n ? '' : 'disabled'}>−</button><output aria-live="polite">${n}</output><button type="button" data-q="1" aria-label="Ajouter : ${OBJETS[k][0]}">+</button></div></div>`; }).join('')}</div>
      <label>Précisions <span class="aide">(facultatif)</span><textarea name="details" maxlength="600" placeholder="${{ vehicule: 'Marque, modèle, roule ou en panne, clés disponibles…', amenagement: 'Marque du meuble, dimensions, type de mur…' }[d.type] || 'Dimensions, objet fragile, escalier étroit, piano…'}">${esc(d.details)}</textarea></label>
      <p class="petit muted tr-conseil">N’écrivez pas votre adresse ni votre téléphone ici : les professionnels lisent ces précisions avant votre accord.</p>`,
    () => (d.type === 'amenagement' ? adresse('depart', 'Votre adresse') : adresse('depart', 'Départ') + adresse('arrivee', 'Arrivée')) + `<p class="petit muted tr-conseil">${ICO.bouclier} Avant votre accord, les professionnels voient seulement la commune. L’adresse exacte est donnée à celui que vous choisissez.</p>`,
    () => { const auj = new Date().toLocaleDateString('en-CA'); return `<div class="ligne2"><label>Date souhaitée <span class="aide">(vide : à convenir)</span><input type="date" name="jour" min="${auj}" value="${esc(d.jour)}"></label>
      <label>Moment<select name="creneau">${Object.entries(CRENEAUX).map(([k, t]) => `<option value="${k}" ${k === d.creneau ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
      <fieldset class="tr-aide"><legend>${d.type === 'vehicule' ? 'Comment le déplacer ?' : d.type === 'amenagement' ? 'Et les outils ?' : 'Quelle aide vous faut-il ?'}</legend>${aidesDe(d.type).map(k => [k, AIDES[k]]).map(([k, [t, s]]) => `<label><input type="radio" name="aide" value="${k}" ${k === d.aide ? 'checked' : ''}><span><b>${t}</b><small>${s}</small></span></label>`).join('')}</fieldset>
      <label>Votre téléphone<input name="telephone" type="tel" required pattern="[0-9 +().\\-]{6,20}" autocomplete="tel" value="${esc(d.telephone)}"></label><p class="petit muted tr-conseil">Donné seulement au professionnel que vous choisissez.</p>`; },
    () => `<dl class="tr-recap">${[[0, 'Quoi', `${esc(TYPES_T[d.type].nom)}${sansVolume(d.type) ? '' : `, environ ${m3(volume(d.inventaire))}`}<ul>${inventaire(d.inventaire)}</ul>${d.details ? `<p>${esc(d.details)}</p>` : ''}`],
        ...(d.type === 'amenagement' ? [['depart', 'Où']] : [['depart', 'Départ'], ['arrivee', 'Arrivée']]).map(([k, n]) => [1, n, `${esc(d[k].texte)}<br><small>${esc(d[k].commune)}${d.type === 'vehicule' ? '' : ', ' + etage(d[k].etage, d[k].ascenseur)}</small>`]),
        [2, 'Quand', `${esc(quand(d))}<br><small>${AIDES[d.aide][0]}</small>`]].map(([i, t, v]) => `<div><dt>${t}</dt><dd>${v}</dd><button type="button" class="lien" data-vers="${i}" aria-label="Modifier : ${t}">Modifier</button></div>`).join('')}</dl>
      ${dispo && !dispo[d.type] ? `<div class="bandeau att"><span>Aucun professionnel vérifié n’est encore inscrit en ${esc(terr)} pour ce service. Vous pouvez envoyer votre demande : notre équipe en est prévenue et vous recevrez une alerte dès qu’un devis arrive.</span></div>` : ''}
      <label class="majeur-ok"><input type="checkbox" name="sans_interdit" required> <span>${INTERDIT[d.type] || INTERDIT.defaut}</span></label>
      <p class="petit muted tr-conseil">La demande est gratuite et ne vous engage pas. Vous payez directement le professionnel que vous choisissez, au prix de son devis. Vous pourrez ajouter des photos juste après.</p>`];
  const titres = () => [{ vehicule: 'Quel véhicule déplacer ?', amenagement: 'Que faut-il faire ?' }[d.type] || 'Qu’est-ce qu’on transporte ?', d.type === 'amenagement' ? 'C’est où ?' : 'D’où et vers où ?', 'Pour quand ?', 'Tout est bon ?'];
  const etatListe = () => { const v = volume(d.inventaire), n = Object.values(d.inventaire).reduce((a, b) => a + b, 0); return !v ? `Ajoutez ${LISTE_T[d.type] || 'vos objets'}` : sansVolume(d.type) ? `<b>${n}</b> choisi${n > 1 ? 's' : ''}` : 'Environ <b>' + m3(v) + '</b>'; };
  const dessiner = focus => {
    if (d.etape === 3 && !(d.depart && (d.arrivee || d.type === 'amenagement'))) d.etape = 1;
    const titre = titres()[d.etape]; $('#trTitre').textContent = titre; const ht = $('#titreApp'); if (ht) ht.textContent = titre;
    $('#trEtapes').innerHTML = ETAPES.map((t, i) => `<li class="${i < d.etape ? 'faite' : i === d.etape ? 'on' : ''}" ${i === d.etape ? 'aria-current="step"' : ''}><span>${t}</span></li>`).join('');
    $('#trF').innerHTML = ecrans[d.etape]() + `<p class="tr-err" id="trErr" role="alert"></p><div class="tr-bas">${d.etape ? '<button type="button" class="btn" data-precedent>Retour</button>' : `<span class="tr-vol" id="trVol" aria-live="polite">${etatListe()}</span>`}<button class="btn btn-p btn-g" id="trSuite">${d.etape === 3 ? 'Envoyer ma demande' : 'Continuer'}</button></div>`;
    garder(); if (focus) { window.scrollTo(0, 0); $('#trTitre').focus({ preventScroll: true }); }
  };
  const lire = () => { const f = $('#trF').elements;   // champs de l'étape affichée → d
    if (f.details) d.details = f.details.value.trim();
    ['depart', 'arrivee'].forEach(k => { if (d[k] && f[k + '_commune']) { d[k].commune = f[k + '_commune'].value; d[k].etage = Number(f[k + '_etage'].value); d[k].ascenseur = f[k + '_ascenseur'].checked; } });
    if (f.jour) { d.jour = f.jour.value; d.creneau = f.creneau.value; d.aide = f.aide.value; d.telephone = f.telephone.value.trim(); } garder(); };
  const manque = () => d.etape === 0 ? (volume(d.inventaire) ? '' : `Ajoutez au moins ${{ vehicule: 'un véhicule', amenagement: 'un travail' }[d.type] || 'un objet'} avec le bouton +.`)
    : d.etape === 1 ? (!d.depart ? `Choisissez l’adresse${d.type === 'amenagement' ? '' : ' de départ'} dans la liste.` : d.type === 'amenagement' ? (d.depart.commune ? '' : 'Choisissez la commune.') : !d.arrivee ? 'Choisissez l’adresse d’arrivée dans la liste.' : !d.depart.commune || !d.arrivee.commune ? 'Choisissez la commune de chaque adresse.' : '')
    : d.etape === 2 ? (d.jour && d.jour < new Date().toLocaleDateString('en-CA') ? 'Choisissez une date à venir.' : /^[0-9 +().-]{6,20}$/.test(d.telephone) ? '' : 'Écrivez un numéro de téléphone valide.') : '';
  const poser = (k, x) => { const min = s => s.toLowerCase(); d[k] = { texte: x.nom.split(',').slice(0, 3).join(',').trim().slice(0, 200), lat: x.lat, lng: x.lng, etage: 0, ascenseur: false, commune: villes.find(v => min(x.nom).includes(min(v))) || '' }; lire(); dessiner(); };
  const chercher = async k => {
    const t = $('#rch-' + k).value.trim(), z = $('#res-' + k); if (t.length < 3) { z.textContent = 'Écrivez au moins 3 lettres.'; return; }
    z.textContent = 'Recherche…';
    try { resultats[k] = await geocoder(t, terr); if (!z.isConnected) return;
      z.innerHTML = resultats[k].length ? `<div class="liste-g">${resultats[k].map((x, i) => `<button type="button" class="sugg-l" data-res="${i}" data-pour="${k}">${ICO.pin}<span>${esc(x.nom)}</span></button>`).join('')}</div>` : 'Aucun lieu trouvé : ajoutez la commune.';
    } catch (e) { z.textContent = 'Recherche indisponible : réessayez dans un instant.'; }
  };
  dessiner();
  const f = $('#trF');
  f.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const s = b.dataset;
    if (s.q) { const o = b.closest('[data-o]'), k = o.dataset.o, n = Math.max(0, Math.min(200, (d.inventaire[k] || 0) + Number(s.q))); if (n) d.inventaire[k] = n; else delete d.inventaire[k];
      o.classList.toggle('on', !!n); o.querySelector('output').textContent = n; o.querySelector('[data-q="-1"]').disabled = !n; $('#trVol').innerHTML = etatListe(); $('#trErr').textContent = ''; return garder(); }
    if (s.base) { lire(); d.inventaire = { ...DEPARTS[s.base] }; return dessiner(); }
    if (s.chercher) return chercher(s.chercher);
    if (s.res) return poser(s.pour, resultats[s.pour][s.res]);
    if (s.lieu) return poser(s.pour, lieux[s.lieu]);
    if (s.changer) { lire(); d[s.changer] = null; dessiner(); return $('#rch-' + s.changer)?.focus(); }
    if (s.pos) { b.disabled = true; return navigator.geolocation?.getCurrentPosition(async g => { const n = await adresseDe(g.coords.latitude, g.coords.longitude); if (f.isConnected) poser(s.pos, { nom: n || 'Ma position', lat: g.coords.latitude, lng: g.coords.longitude }); }, () => { b.disabled = false; toast('Autorisez la localisation ou écrivez l’adresse.', true); }, { enableHighAccuracy: true, timeout: 12000 }); }
    if ('precedent' in s) { lire(); d.etape--; return dessiner(true); }
    if (s.vers) { d.etape = Number(s.vers); return dessiner(true); }
  });
  f.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.rch) { e.preventDefault(); chercher(e.target.dataset.rch); } });
  f.addEventListener('change', e => { if (/_etage$/.test(e.target.name)) e.target.closest('.ligne2').querySelector('.tr-asc').hidden = e.target.value === '0'; lire(); });
  f.addEventListener('submit', async e => {
    e.preventDefault(); lire(); const m = manque(); if (m) { $('#trErr').textContent = m; return; }
    if (d.etape < 3) { d.etape++; return dessiner(true); }
    if (!f.elements.sans_interdit.checked) { $('#trErr').textContent = 'Cochez la case juste au-dessus pour envoyer.'; return; }
    if (!exigeCompte()) return;   // la demande est gardée : on la retrouve après la connexion
    const b = $('#trSuite'); b.disabled = true;
    const bout = k => ({ [k + '_txt']: d[k].texte, [k + '_commune']: d[k].commune, [k + '_lat']: d[k].lat, [k + '_lng']: d[k].lng, [k + '_etage']: d[k].etage, [k + '_ascenseur']: d[k].ascenseur });
    try {
      const id = await q(sb.rpc('demander_transport', { p: { territoire: terr, type: d.type, inventaire: d.inventaire, details: d.details, aide: d.aide, jour: d.jour || null, creneau: d.creneau, telephone: d.telephone, sans_interdit: true, ...bout('depart'), ...d.type === 'amenagement' ? {} : bout('arrivee') } }));
      try { sessionStorage.removeItem(CLE); } catch (x) { /* stockage indisponible */ }
      toast('Demande envoyée.'); aller('#/transport/' + id);
    } catch (err) { b.disabled = false; $('#trErr').textContent = erreur(err); }
  });
  q(sb.rpc('transporteurs_nombre', { terr })).then(n => { dispo = n; if (d.etape === 3) dessiner(); }).catch(() => {});
  if (moi) lieuxDuCompte().then(l => { lieux = (l || []).filter(x => x.lat != null && (!x.terr || x.terr === terr)).slice(0, 4); if (d.etape === 1 && !enSaisie()) { lire(); dessiner(); } });
}

// ============================================================================================ une demande : devis, suivi, avis (client) ou mission (transporteur)
APP.pages.transport = async id => {
  if (!id || id === 'nouveau') return nouvelle();
  if (!exigeCompte()) return; await chargerRegistre(); if (!TRANSPORT) return aller('#/livrer');
  let dernier = '', sansV = false, urls = {};
  const carteDevis = (v, choisi) => `<article class="tr-devis${choisi ? ' on' : ''}"><div class="tr-d-h"><b>${esc(v.entreprise)}</b><strong>${eur(v.prix)}</strong></div>
      <p class="petit">${etoiles(v.note, v.avis)}${v.faits ? ` · ${v.faits} mission${v.faits > 1 ? 's' : ''} terminée${v.faits > 1 ? 's' : ''}` : ''}</p><p class="petit">${esc(v.vehicule)}${sansV ? '' : `, jusqu’à ${m3(v.volume_max)}`}</p>
      ${v.message ? `<p class="tr-msg">${esc(v.message)}</p>` : ''}${choisi ? '' : `<button type="button" class="btn btn-p btn-plein" data-accepter="${v.id}" data-prix="${v.prix}" data-nom="${esc(v.entreprise)}">Choisir ce devis</button>`}</article>`;
  // photos : bucket privé, adresse signée d'une heure ; le client en ajoute ou en retire tant que la demande est ouverte
  let courant = null;
  const blocPhotos = t => { if (!t.photos) return ''; const peut = t.client && t.statut === 'ouverte'; if (!t.photos.length && !peut) return '';
    return `<div class="tr-ph"><dt>Photos</dt><dd>${t.photos.length ? `<div class="tr-photos">${t.photos.map((c, i) => `<figure><a data-ph="${esc(c)}" target="_blank" rel="noopener" aria-label="Voir la photo ${i + 1} en grand"><img alt="Photo ${i + 1} de la demande" width="96" height="96"></a>${peut ? `<button type="button" data-ph-retirer="${esc(c)}" aria-label="Retirer la photo ${i + 1}">×</button>` : ''}</figure>`).join('')}</div>` : ''}
      ${peut && t.photos.length < 4 ? `<label class="btn btn-s tr-ph-plus">${t.photos.length ? 'Ajouter une photo' : 'Ajouter des photos'}<input type="file" id="phT" accept="image/*" multiple class="sr-seul"></label><small>Une photo aide à recevoir un prix juste. Évitez les visages et l’adresse.</small>` : ''}</dd></div>`; };
  const montrerPhotos = async t => { const l = (t.photos || []).filter(c => !urls[c]);
    if (l.length) { const s = await qBrut(sb.storage.from('transports').createSignedUrls(l, 3600)).catch(() => []); (s || []).forEach(x => { if (x.signedUrl) urls[x.path] = x.signedUrl; }); }
    document.querySelectorAll('[data-ph]').forEach(a => { const u = urls[a.dataset.ph]; if (u) { a.href = u; a.firstElementChild.src = u; } }); };
  const dessiner = async force => {
    const t = await q(sb.rpc('detail_transport', { tid: id })), s = JSON.stringify(t); if (s === dernier && !force) return; dernier = s; sansV = sansVolume(t.type);
    const T = TYPES_T[t.type], monter = t.type === 'amenagement', ou = trajet(t.type, t.depart_commune, t.arrivee_commune), pos = ['ouverte', 'acceptee', 'en_cours', 'terminee'].indexOf(t.statut), dv = (t.devis || []).filter(v => v.statut === 'envoye');
    const lieu = (k, nom) => `<div><dt>${nom}</dt><dd>${esc(t[k + '_txt'] || t[k + '_commune'])}<br><small>${t[k + '_txt'] ? esc(t[k + '_commune']) + ', ' : ''}${t.type === 'vehicule' ? '' : etage(t[k + '_etage'], t[k + '_ascenseur'])}</small></dd></div>`;
    const appel = (tel, qui) => tel ? `<div class="actions"><a class="btn${t.client ? ' btn-p' : ''}" href="tel:${esc(tel)}">${ICO.telephone}Appeler ${qui}</a><a class="btn btn-wa" target="_blank" rel="noopener" href="${wa(tel, `Bonjour, au sujet de la demande Woolib : ${T.nom.toLowerCase()}, ${ou}.`)}">WhatsApp</a></div>` : '';
    const client = () => t.statut === 'ouverte' ? `<section><h2>${dv.length ? `${dv.length} devis reçu${dv.length > 1 ? 's' : ''}` : 'En attente de devis'}</h2>${dv.length ? `<p class="muted petit">Comparez, puis choisissez. Rien n’est engagé avant votre accord.</p><div class="tr-dl">${dv.map(v => carteDevis(v)).join('')}</div>` : '<p class="muted">Votre demande est en ligne. Vous recevez une notification à chaque devis. Vous pouvez fermer cette page.</p>'}</section>`
      : `${t.transporteur ? `<section class="tr-pro"><h2>Votre professionnel</h2><p><b>${esc(t.transporteur.entreprise)}</b><br><span class="petit muted">${esc(t.transporteur.vehicule)} · SIRET ${esc(t.transporteur.siret)}</span></p><p class="tr-prix">${eur(t.prix)} <small>à lui régler directement</small></p>${appel(t.transporteur.telephone, 'le professionnel')}</section>` : ''}
        ${t.code ? `<section class="tr-code"><span>${monter ? 'Code à donner quand le travail est fini' : 'Code à donner quand tout est arrivé'}</span><b class="code-remise">${esc(t.code)}</b><small>Vérifiez bien avant de le donner : il valide la fin de la mission.</small></section>` : ''}
        ${t.statut === 'terminee' ? t.note ? `<section><h2>Votre avis</h2><p>${etoiles(t.note, 1).replace(' (1 avis)', ' sur 5')}</p>${t.avis ? `<p>${esc(t.avis)}</p>` : ''}</section>` : `<section><h2>Comment ça s’est passé ?</h2><form class="f" id="fAvis"><fieldset class="tr-notes"><legend class="sr-seul">Note de 1 à 5</legend>${[1, 2, 3, 4, 5].map(n => `<label><input type="radio" name="n" value="${n}" required><span>${n}</span></label>`).join('')}</fieldset><label>Commentaire <span class="aide">(facultatif)</span><textarea name="texte" maxlength="600"></textarea></label><button class="btn btn-p">Envoyer mon avis</button></form></section>` : ''}`;
    const pro = () => t.pris ? `<section class="tr-pro"><h2>Votre mission</h2><p class="tr-prix">${eur(t.prix)} <small>réglés directement par le client</small></p>${t.contact ? `<p>Client : <b>${esc(t.contact.prenom || '')}</b></p>${appel(t.contact.telephone, 'le client')}` : ''}
        ${t.statut === 'acceptee' ? `<div class="actions"><a class="btn" href="${lienGps(t.depart_lat, t.depart_lng, 'Départ')}">${ICO.gps}GPS vers ${monter ? 'l’adresse' : 'le départ'}</a><button type="button" class="btn btn-p" data-avancer="en_cours">${monter ? 'Je commence' : t.type === 'vehicule' ? 'Véhicule pris en charge' : 'Tout est chargé'}</button><button type="button" class="btn btn-ko" data-avancer="ouverte">Me désister</button></div>` : ''}
        ${t.statut === 'en_cours' ? `${monter ? '' : `<div class="actions"><a class="btn" href="${lienGps(t.arrivee_lat, t.arrivee_lng, 'Arrivée')}">${ICO.gps}GPS vers l’arrivée</a></div>`}<form class="f" id="fCodeT"><label>Code donné par le client<input name="code" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required autocomplete="off" class="tr-saisie"></label><button class="btn btn-p">Terminer la mission</button></form>` : ''}</section>`
      : t.statut === 'ouverte' ? `<section class="tr-pro"><h2>${t.mon_devis?.statut === 'envoye' ? 'Votre devis est envoyé' : 'Envoyer votre devis'}</h2><form class="f" id="fDevis"><label>Votre prix, tout compris (€)<input name="prix" type="number" inputmode="decimal" min="10" max="20000" step="0.01" required value="${t.mon_devis?.statut === 'envoye' ? Number(t.mon_devis.prix) : ''}"></label>
        <label>Message au client <span class="aide">(facultatif)</span><textarea name="message" maxlength="400" placeholder="Nombre de personnes, protection des meubles, horaires…">${esc(t.mon_devis?.message || '')}</textarea></label>
        <div class="actions"><button class="btn btn-p">${t.mon_devis?.statut === 'envoye' ? 'Modifier mon devis' : 'Envoyer mon devis'}</button>${t.mon_devis?.statut === 'envoye' ? '<button type="button" class="btn btn-ko" id="retirerDevis">Retirer</button>' : ''}</div></form></section>` : '<section><p class="muted">Le client a choisi un autre devis.</p></section>';
    vue(`<div class="wrap tr"><a class="tr-retour" href="${t.client ? '#/livrer' : '#/transporteur'}">${ICO.retour}${t.client ? 'Transporter' : 'Mon espace pro'}</a>
      <header class="tr-h"><span class="tp-i" aria-hidden="true">${ICO[T.ico]}</span><div><h1>${esc(ou)}</h1><p>${T.nom} · ${tag(t.client && t.statut === 'ouverte' && dv.length ? ['ok', `${dv.length} devis reçu${dv.length > 1 ? 's' : ''}`] : ST_T[t.statut])}</p></div></header>
      ${pos >= 0 ? `<ol class="tr-etapes">${['Devis', 'Choisi', monter ? 'En cours' : 'En route', monter ? 'Terminé' : 'Arrivé'].map((x, i) => `<li class="${i < pos || pos === 3 ? 'faite' : i === pos ? 'on' : ''}" ${i === pos ? 'aria-current="step"' : ''}><span>${x}</span></li>`).join('')}</ol>` : ''}
      <div class="tr-2"><div>${t.client ? client() : pro()}</div>
      <section class="tr-res-d"><h2>La demande</h2><dl class="tr-recap"><div><dt>Quoi</dt><dd>${sansV ? '' : `Environ ${m3(t.volume_m3)}`}<ul>${inventaire(t.inventaire)}</ul>${t.details ? `<p>${esc(t.details)}</p>` : ''}</dd></div>${blocPhotos(t)}${monter ? lieu('depart', 'Où') : `${lieu('depart', 'Départ')}${lieu('arrivee', 'Arrivée')}
        <div><dt>Trajet</dt><dd>${String(t.distance_km).replace('.', ',')} km environ</dd></div>`}<div><dt>Quand</dt><dd>${esc(quand(t))}</dd></div><div><dt>${{ vehicule: 'Comment', amenagement: 'Outils' }[t.type] || 'Aide'}</dt><dd>${AIDES[t.aide][0]}</dd></div></dl>
        ${t.client ? `<div class="actions">${['ouverte', 'acceptee'].includes(t.statut) ? '<button type="button" class="btn btn-s btn-ko" id="annulerT">Annuler la demande</button>' : ''}${['terminee', 'annulee', 'expiree'].includes(t.statut) ? `<button type="button" class="btn btn-s" id="refaireT">${ICO.recommencer || ''}Refaire cette demande</button>` : ''}<a class="btn btn-s" href="#/assistance">Un problème ?</a></div>` : ''}</section></div></div>`);
    courant = t; montrerPhotos(t);
    if (['terminee', 'annulee', 'expiree'].includes(t.statut)) { clearInterval(minuterie); minuterie = null; }
  };
  try { await dessiner(); } catch (err) { return vue(`<div class="wrap vide-etat" style="margin-top:30px"><h1>${esc(erreur(err))}</h1><a class="btn" href="#/livrer">Retour</a></div>`); }
  const faire = async (b, f, ok) => { if (b) b.disabled = true; try { const r = await f(); if (ok) toast(ok); await dessiner(true); return r; } catch (err) { toast(erreur(err), true); if (b) b.disabled = false; } };
  $('#app').onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.accepter && confirm(`Choisir ${b.dataset.nom} pour ${eur(b.dataset.prix)} ? Votre adresse et votre téléphone lui seront donnés.`)) return faire(b, () => q(sb.rpc('accepter_devis', { did: b.dataset.accepter })), 'Devis accepté : le professionnel est prévenu.');
    if (b.dataset.phRetirer) return faire(b, async () => { const c = b.dataset.phRetirer; await q(sb.rpc('photos_transport', { tid: id, chemins: courant.photos.filter(x => x !== c) })); sb.storage.from('transports').remove([c]).catch(() => {}); }, 'Photo retirée.');
    if (b.id === 'refaireT') { const t = courant, l = k => ({ texte: t[k + '_txt'], lat: t[k + '_lat'], lng: t[k + '_lng'], commune: t[k + '_commune'], etage: t[k + '_etage'], ascenseur: t[k + '_ascenseur'] });
      try { sessionStorage.setItem(CLE, JSON.stringify({ terr: t.territoire, etape: 2, type: t.type, inventaire: t.inventaire, details: t.details, depart: l('depart'), arrivee: l('arrivee'), jour: '', creneau: t.creneau, aide: t.aide, telephone: '' })); } catch (x) { /* stockage indisponible */ }
      return aller('#/transport/nouveau'); }
    if (b.id === 'annulerT' && confirm('Annuler cette demande ?')) return faire(b, () => q(sb.rpc('annuler_transport', { tid: id })), 'Demande annulée.');
    if (b.id === 'retirerDevis' && confirm('Retirer votre devis ?')) return faire(b, () => q(sb.rpc('retirer_devis', { tid: id })), 'Devis retiré.');
    if (b.dataset.avancer) { const x = b.dataset.avancer; if (x === 'ouverte' && !confirm('Vous désister ? Le client sera prévenu et sa demande rouverte.')) return; return faire(b, () => q(sb.rpc('avancer_transport', { tid: id, nouveau: x })), x === 'ouverte' ? 'Vous vous êtes désisté.' : 'C’est noté : le client est prévenu.'); }
  };
  $('#app').onchange = async e => {
    if (e.target.id !== 'phT') return; const fs = [...e.target.files].slice(0, 4 - courant.photos.length), et = e.target.closest('label'); if (!fs.length) return; et.classList.add('occupe'); toast('Envoi des photos…');
    try { const neuves = []; for (const x of fs) { const c = `${moi.id}/${id}/${crypto.randomUUID()}.jpg`; await qBrut(sb.storage.from('transports').upload(c, await reduire(x), { contentType: 'image/jpeg' })); neuves.push(c); }
      await q(sb.rpc('photos_transport', { tid: id, chemins: [...courant.photos, ...neuves] })); toast('Photos ajoutées.'); await dessiner(true); } catch (err) { et.classList.remove('occupe'); toast(erreur(err), true); }
  };
  $('#app').onsubmit = async e => {
    e.preventDefault(); const f = e.target, b = f.querySelector('button:not([type=button])'), v = Object.fromEntries(new FormData(f));
    if (f.id === 'fDevis') return faire(b, () => q(sb.rpc('proposer_devis', { tid: id, p_prix: Number(v.prix), p_message: v.message })), 'Devis envoyé au client.');
    if (f.id === 'fAvis') return faire(b, () => q(sb.rpc('noter_transport', { tid: id, n: Number(v.n), texte: v.texte })), 'Merci pour votre avis.');
    if (f.id === 'fCodeT') { b.disabled = true; try { const r = await q(sb.rpc('avancer_transport', { tid: id, nouveau: 'terminee', code_saisi: v.code })); if (r === 'code_faux') { b.disabled = false; f.code.select(); return toast('Code incorrect : demandez-le à nouveau au client.', true); } toast('Mission terminée.'); await dessiner(true); } catch (err) { b.disabled = false; toast(erreur(err), true); } }
  };
  clearInterval(minuterie); if (!$('#fAvis')) minuterie = setInterval(() => { if (location.hash.startsWith('#/transport/') && !document.hidden && !enSaisie()) dessiner().catch(() => {}); }, 15000);
};

// ============================================================================================ #/transporteur : inscription, demandes ouvertes, missions
APP.pages.transporteur = async () => {
  await chargerRegistre(); if (!TRANSPORT) return aller('#/livrer');
  const p = moi ? await q(sb.rpc('mon_transporteur')) : null, modifier = param().fiche === '1';
  const presente = `<header class="tp-tete"><h1>Travaillez avec Woolib</h1><p>${TRANSPORT >= 2 ? 'Transport, déménagement, montage de meubles, convoyage' : 'Meubles, matériel, déménagements'} : vous voyez les demandes de votre territoire, vous fixez votre prix, le client vous paie directement.</p></header>
    <ul class="tr-avant"><li>${ICO.coche}<span><b>S’inscrire et envoyer un devis est gratuit.</b> Une commission de ${esc(String(reglage('express', territoireActif(), 'transport_commission_pct') ?? 10))} % s’applique seulement aux missions terminées.</span></li><li>${ICO.coche}<span><b>Vous choisissez</b> les demandes qui vous conviennent.</span></li><li>${ICO.coche}<span><b>Il faut</b> un SIRET et une assurance professionnelle${TRANSPORT >= 2 ? '. Pour transporter des meubles, du matériel, un déménagement ou un véhicule sur plateau : une licence de transport intérieur et une assurance des marchandises, en plus.' : ', une licence de transport intérieur et une assurance pour les marchandises transportées.'}</span></li></ul>`;
  if (!moi) return vue(`<div class="wrap tr">${presente}<div class="actions"><a class="btn btn-p btn-g" href="#/inscription?retour=${encodeURIComponent('#/transporteur' + (param().service ? '?service=' + param().service : ''))}">Créer mon compte</a><a class="btn btn-g" href="#/connexion?retour=%23%2Ftransporteur">J’ai déjà un compte</a></div></div>`);
  if (!p || p.statut === 'refuse' || modifier) {
    const v = p || { territoire: territoireActif(), services: TYPES_T[param().service] ? (param().service === 'demenagement' ? ['demenagement', 'meuble'] : [param().service]) : ['meuble'] };
    vue(`<div class="wrap tr">${p ? `<a class="tr-retour" href="#/transporteur">${ICO.retour}Mon espace pro</a><h1>Ma fiche</h1>` : presente}
      ${p?.statut === 'refuse' ? `<div class="bandeau att"><span><b>Demande refusée :</b> ${esc(p.motif || '')} Corrigez puis renvoyez.</span></div>` : ''}
      <form class="f panneau" id="fTr"><h2>${p ? 'Modifier mes informations' : 'Votre entreprise'}</h2><label>Nom de l’entreprise<input name="entreprise" required minlength="2" maxlength="80" autocomplete="organization" value="${esc(v.entreprise || '')}"></label>
        <div class="ligne2"><label>SIRET <span class="aide">(14 chiffres)</span><input name="siret" inputmode="numeric" required pattern="[0-9 ]{14,18}" value="${esc(v.siret || '')}"></label><label>N° de licence de transport ${TRANSPORT >= 2 ? '<span class="aide">(pas utile pour monter des meubles ou conduire un véhicule)</span>' : ''}<input name="licence" ${TRANSPORT >= 2 ? '' : 'required'} minlength="4" maxlength="40" value="${esc(v.licence || '')}"></label></div>
        <div class="ligne2"><label>Véhicule<input name="vehicule" required minlength="2" maxlength="80" placeholder="Fourgon 12 m³, camion plateau, voiture…" value="${esc(v.vehicule || '')}"></label><label>Volume utile (m³) ${TRANSPORT >= 2 ? '<span class="aide">(si vous transportez)</span>' : ''}<input name="volume_max" type="number" inputmode="decimal" min="1" max="100" step="0.5" ${TRANSPORT >= 2 ? '' : 'required'} value="${v.volume_max ? Number(v.volume_max) : ''}"></label></div>
        <label>Territoire<select name="territoire" required>${Object.keys(TERRITOIRES).filter(t => t !== 'Autre pays').map(t => `<option ${t === v.territoire ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
        <fieldset class="tr-aide"><legend>Ce que vous faites</legend>${typesOuverts().map(([k, t]) => `<label><input type="checkbox" name="services" value="${k}" ${v.services.includes(k) ? 'checked' : ''}><span><b>${t.nom}</b><small>${t.ex}</small></span></label>`).join('')}</fieldset>
        <label>Présentation <span class="aide">(facultatif)</span><textarea name="presentation" maxlength="400" placeholder="Équipe, matériel, expérience…">${esc(v.presentation || '')}</textarea></label>
        <label class="majeur-ok"><input type="checkbox" name="atteste" required> <span><b>J’atteste que mon activité est déclarée et assurée</b><small>Responsabilité civile professionnelle et, si je transporte : registre des transporteurs et assurance des marchandises. Les justificatifs peuvent vous être demandés. J’accepte les <a href="conditions-livreurs.html">conditions des livreurs et transporteurs</a>.</small></span></label>
        ${p?.statut === 'valide' ? '<p class="petit muted">Changer le nom, le SIRET, la licence ou le territoire, ou ajouter un service, relance la vérification.</p>' : ''}<p class="tr-err" id="trErr" role="alert"></p><button class="btn btn-p btn-g">${p ? 'Enregistrer' : 'Envoyer ma demande'}</button></form></div>`);
    $('#fTr').addEventListener('submit', async e => {
      e.preventDefault(); const fd = new FormData(e.target), o = Object.fromEntries(fd), b = e.target.querySelector('button'); b.disabled = true;
      try { const st = await q(sb.rpc('enregistrer_transporteur', { p: { ...o, services: fd.getAll('services'), volume_max: o.volume_max ? Number(o.volume_max) : null, atteste: !!o.atteste } })); toast(st === 'valide' ? 'Fiche enregistrée.' : 'Demande envoyée : nous vérifions votre entreprise.'); aller('#/transporteur'); if (!modifier) APP.pages.transporteur(); }
      catch (err) { b.disabled = false; $('#trErr').textContent = erreur(err); }
    });
    return;
  }
  const [dispo, miens] = p.statut === 'valide' ? await Promise.all([q(sb.rpc('transports_disponibles')), q(sb.rpc('mes_transports'))]) : [[], []];
  const missions = miens.filter(t => t.role === 'transporteur' && ['acceptee', 'en_cours'].includes(t.statut)), faits = miens.filter(t => t.role === 'transporteur' && t.statut === 'terminee');
  const ligne = (t, droite, st) => `<a class="tr-ligne" href="#/transport/${t.id}"><span class="tp-i" aria-hidden="true">${ICO[TYPES_T[t.type].ico]}</span><span><b>${esc(trajet(t.type, t.depart, t.arrivee))}</b><small>${TYPES_T[t.type].court}${sansVolume(t.type) ? '' : ', ' + m3(t.volume_m3)}${t.photos ? `, ${t.photos} photo${t.photos > 1 ? 's' : ''}` : ''}. ${esc(t.jour ? quand({ creneau: 'flexible', ...t }) : 'Date à convenir')}.</small>${st || ''}</span><em>${droite}</em></a>`;
  vue(`<div class="wrap tr"><header class="tr-h"><span class="tp-i" aria-hidden="true">${ICO.camion}</span><div><h1>${esc(p.entreprise)}</h1><p>${esc(p.vehicule)} · ${tag(ST_P[p.statut])}</p></div><a class="btn btn-s" href="#/transporteur?fiche=1">Ma fiche</a></header>
    ${p.statut === 'demande' ? `<div class="vide-etat"><h2>Vérification en cours</h2><p class="muted">Nous contrôlons votre SIRET${p.licence ? ' et votre licence' : ''}. Vous recevrez une notification dès que c’est fait.</p></div>` : p.statut === 'suspendu' ? `<div class="bandeau att"><span><b>Compte suspendu.</b> ${esc(p.motif || '')} <a href="#/assistance">Contacter l’assistance</a></span></div>`
      : `${missions.length ? `<h2>Mes missions</h2><div class="tr-ll">${missions.map(t => ligne(t, eur(t.prix), tag(ST_T[t.statut]))).join('')}</div>` : ''}
        <h2>Demandes ouvertes en ${esc(p.territoire)}</h2>${dispo.length ? `<div class="tr-ll">${dispo.map(t => ligne(t, t.mon_prix ? `Votre devis<br>${eur(t.mon_prix)}` : 'Faire un devis')).join('')}</div>` : '<div class="vide-etat"><h3>Aucune demande pour l’instant</h3><p class="muted">Vous recevez une notification dès qu’un client a besoin de vous.</p></div>'}
        ${faits.length ? `<h2>Terminés</h2><div class="tr-ll">${faits.slice(0, 10).map(t => ligne(t, eur(t.prix))).join('')}</div>` : ''}${await blocCommission()}`}</div>`);
};
})();
