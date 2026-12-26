/* Woolib — l'appli du quotidien, en univers : Food (food.js), Move (move.js), GPS (gps.js)… un seul compte.
   Ce fichier : APP, registre des univers, accueil, espace pro, compte, administration. Base commune : commun/base.js.
   Ajouter un univers : sa ligne dans univers.sql, son fichier .sql (règles, statuts, droits), son fichier .js qui appelle
   declarerUnivers(), ses tests. Voir docs/ARCHITECTURE.md. */
'use strict';

// univers déclarés par leur fichier .js : code → { routes, zone, accueil, pro }
const MODULES = {};
function declarerUnivers(code, m) { MODULES[code] = m; }
// routes et zone des univers, connues avant le chargement de leur fichier (chargement différé : la zone et l'accueil restent justes dès le premier écran)
const UNIVERS = [
  ['food', /^#\/(manger|commerce|resto|suivi|commandes|pro|candidature)\b/, 'food', '#/manger'],
  ['move', /^#\/(bouger|move|woulib|course|courses|chauffeur|livreur|covoiturage|livraison|partage|admin\/woulib|gps)\b/, 'move', '#/bouger'],
  ['express', /^#\/(livrer|express|colis|transport|transporteur)\b/, 'move', '#/livrer']
];
const universDe = h => UNIVERS.find(([, r]) => r.test(h));
// registre lu dans la base (statut, ouverture par territoire) ; repli si la base ne répond pas.
// BASE_V2 : la base a reçu univers.sql, move.sql et food.sql à jour (sinon les fonctions qui en dépendent restent masquées)
let REGISTRE = null, BASE_V2 = false, BOUTIQUES = false, PROD_V1 = false, PAY2 = false, MAISON24 = false, PROCHE = false, AMIS = false, TRANSPORT = 0, CATALOGUE = false;   // CATALOGUE : catalogue.sql installé (un seul catalogue Woolib, partenaires sur candidature)
     // PROD_V1 : production.sql installé (paiements, conditions acceptées, espace livreur, carte live) ; PAY2 : paiement2.sql (carte réservée puis débitée à l'acceptation) ; MAISON24 : maison_h24.sql (plats maison 24 h/24)
// minuteries partagées entre les univers, déclarées ici pour rester accessibles avant le chargement différé de food.js et move.js (quitter() les arrête)
let suivi = null, minuterie = null, suiviGps = null;
// LANC : mode lancement (lancement.sql, woulib_lancement()) : { maison, restaurants, courses, commerce, colis, mobility, maison_id }.
// undefined = pas encore su ; null = lancement.sql pas installé (tout reste ouvert, comme avant). Gardé sur l'appareil pour que la barre du bas soit juste dès le premier écran.
let LANC = (() => { try { const v = localStorage.getItem('wl-lanc'); return v === null ? undefined : JSON.parse(v); } catch (e) { return undefined; } })();
const modOn = m => !LANC || LANC[m] !== false;   // un module éteint n'est pas supprimé : sa page montre « Bientôt sur Woolib »
const lancementPret = async () => { await chargerRegistre(); return LANC; };   // le cache sert à la barre du bas ; une page attend toujours le réglage à jour (une fois par ouverture de l'appli)
let _unused_prod = null;   // BOUTIQUES : boutique.sql installé
// « market » et « daily » (doublons de la rubrique Commerce) sont masqués dans la base (univers.sql) et absents d'ici
const REPLI = [['food', '🍛', 'Woolib Food', 'actif'], ['move', '🚗', 'Woolib Move', 'actif'], ['express', '📦', 'Woolib Express', 'actif'],
  ['services', '🔧', 'Woolib Services', 'externe', 'https://immo.ilo-tech.com/#/services'], ['experiences', '🌴', 'Woolib Experiences', 'externe', 'https://ilo-tech.com/pass/#/?genre=experience'], ['events', '🎟️', 'Woolib Events', 'externe', 'https://ilo-tech.com/pass/'],
  ['rental', '🚙', 'Woolib Rental', 'bientot'], ['living', '🏡', 'Woolib Living', 'externe', 'https://immo.ilo-tech.com/'], ['ai', '🤖', 'Woolib AI', 'bientot']]
  .map(([code, icone, nom, statut, lien], i) => ({ code, icone, nom, statut, lien, description: '', ordre: i, fermes: [], reglages: {} }));
async function chargerRegistre() {
  if (REGISTRE) return REGISTRE;
  try {
    // les trois requêtes partent ensemble (pas de chaîne au démarrage) ; la dernière dit si boutique.sql est installé
    const [u, t, bq, pv, lanc, p2, m24, pr, am, tr, cat] = await Promise.all([q(sb.from('univers').select('*').order('ordre')), q(sb.from('univers_territoires').select('univers, territoire, actif, parametres')),
      q(sb.from('restaurants').select('genre').limit(1)).then(() => true, () => false), q(sb.rpc('woulib_production_version')).then(() => true, () => false),
      q(sb.rpc('woulib_lancement')).then(r => r || null, () => null), q(sb.rpc('woulib_paiement2_version')).then(() => true, () => false), q(sb.rpc('woulib_maison_h24_version')).then(() => true, () => false), q(sb.rpc('woulib_proche_version')).then(v => Number(v) >= 1, () => false), q(sb.rpc('amis_version')).then(v => Number(v) >= 1, () => false), q(sb.rpc('transport_version')).then(v => Number(v) || 0, () => 0), q(sb.rpc('woulib_catalogue_version')).then(v => Number(v) >= 1, () => false)]);
    const avant = JSON.stringify(LANC); LANC = lanc; try { localStorage.setItem('wl-lanc', JSON.stringify(lanc)); } catch (e) { /* stockage plein ou bloqué */ }
    if (avant !== JSON.stringify(lanc) && typeof nav === 'function') nav();   // la barre du bas suit le réglage
    REGISTRE = u.filter(x => x.statut !== 'masque').map(x => ({ ...x, fermes: t.filter(y => y.univers === x.code && !y.actif).map(y => y.territoire),
      reglages: Object.fromEntries(t.filter(y => y.univers === x.code && y.parametres).map(y => [y.territoire, y.parametres])) })); BASE_V2 = true;
    BOUTIQUES = bq; PROD_V1 = pv; PAY2 = pv && p2; MAISON24 = m24; PROCHE = pr; AMIS = am; TRANSPORT = tr; CATALOGUE = cat;   // PROCHE : proche.sql installé (« Pour un proche »), sinon tout reste caché
  } catch (e) { REGISTRE = REPLI; }
  return REGISTRE;
}
const univers = code => (REGISTRE || REPLI).find(u => u.code === code);
// réglage d'un univers pour un territoire (comme parametre_univers() dans la base : celui du territoire, sinon celui de l'univers)
const reglage = (code, terr, cle) => { const u = univers(code); return u?.reglages?.[terr]?.[cle] ?? u?.parametres?.[cle]; };
// ouvert pour ce territoire ? (sans territoire choisi : ouvert s'il est actif quelque part)
const universOuvert = (code, terr) => { const u = univers(code); return !!u && u.statut === 'actif' && !(terr && u.fermes.includes(terr)); };
// page d'un univers fermé (pas encore lancé, ou pas sur ce territoire)
function universFerme(code, terr) {
  const u = univers(code);
  vue(`<div class="wrap vide-etat" style="margin-top:30px"><div class="ico">${u?.icone || '✨'}</div><h3>${esc(u?.nom || 'Cet univers')} n’est pas encore ouvert${terr ? ' en ' + esc(terr) : ''}</h3>
    <p class="muted">Demandez à être prévenu depuis l’accueil : vous recevrez une alerte à l’ouverture.</p><a class="btn btn-p" href="#/">Retour à l’accueil</a></div>`);
}

// icônes de l'interface : un seul dessin au trait (24 px, épaisseur 2), la couleur suit le texte. Mêmes tracés que les maquettes ;
// les emoji restent réservés au contenu (cuisines, rayons, lieux enregistrés).
const svg = d => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const ICO = Object.fromEntries(Object.entries({
  accueil: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z', manger: 'M7 3v8M4 3v5a3 3 0 0 0 6 0V3M7 11v10M17 3c-2 1.5-3 4-3 7h3v11',
  bouger: 'M3 11 21 3l-8 18-2-8z', activite: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', compte: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  cloche: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 21h4', retour: 'M15 6l-6 6 6 6', droite: 'M9 6l6 6-6 6', bas: 'M6 9l6 6 6-6', croix: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14',
  recherche: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4', commerce: 'M4 9h16l-1-5H5zM5 9v11h14V9M9 20v-6h6v6', colis: 'M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10',
  camion: 'M2 6h12v11H2zM14 10h4l4 4v3h-8M6.500 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17.500 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', canape: 'M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3M3 11a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v6H3zM6 17v2M18 17v2',
  outils: 'M14.700 6.300a4 4 0 0 0-5.400 5.400L3 18l3 3 6.300-6.300a4 4 0 0 0 5.400-5.400l-2.700 2.700-2.500-.500-.500-2.500z',
  sac: 'M5 8h14l1 13H4zM9 11V6a3 3 0 0 1 6 0v5', materiel: 'M3 20h18M5 20v-6h6v6M13 20v-6h6v6M9 14V8h6v6',
  horloge: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2', pin: 'M12 21s-7-6-7-11a7 7 0 1 1 14 0c0 5-7 11-7 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  coeur: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z', carte: 'M3 6h18v12H3zM3 10h18', bouclier: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4',
  donnees: 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3', aide: 'M4 5h16v11H8l-4 4z',
  pro: 'M4 8h16v12H4zM9 8V5h6v3', gens: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M21 20a6 6 0 0 0-4-5.6', taxi: 'M5 17h14v-5l-2-5H7l-2 5zM5 17v2M19 17v2M5 12h14',
  gps: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.5 8.5l-2 5-5 2 2-5z', calendrier: 'M4 5h16v16H4zM4 10h16M9 3v4M15 3v4', billet: 'M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4zM14 6v12',
  cadeau: 'M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7c-1.5-4-6-4.500-6-2s3.500 2 6 2c2.500 0 6 .500 6-2s-4.500-2-6 2',
  maison: 'M3 10.5 12 3l9 7.5M5 9v12h14V9M10 21v-6h4v6', drapeau: 'M5 21V4h11l-2 4 2 4H5', etoile: 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z',
  coche: 'M5 12l4 4 10-10', document: 'M6 3h9l4 4v14H6zM14 3v5h5', sortie: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10', telephone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z',
  localiser: 'M12 2v3M12 19v3M2 12h3M19 12h3M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', avion: 'M3 13l7-2 4-7h2l-1 7 6 2v2l-6-1-2 5h-2l1-5-7 1z', poubelle: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14',
  partage: 'M12 3v12M7 8l5-5 5 5M5 14v6h14v-6', info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7.5v.5',
  bientot: 'M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2-2.2-.8 2.2-.8z'
}).map(([k, d]) => [k, svg(d)]));
ICO.trajets = ICO.bouger;
// territoire que l'appli montre : celui choisi sur cet appareil, sinon celui du profil, sinon la Martinique
// rafraîchissement automatique (suivi, courses, livraisons) : attendre quand quelqu'un tape, pour ne pas effacer un code ou un message en cours
const enSaisie = () => document.activeElement?.matches?.('#app input:not([type=checkbox]):not([type=radio]), #app textarea, #app select')
  || [...document.querySelectorAll('#app input:not([type=checkbox]):not([type=radio]):not([type=hidden]), #app textarea')].some(i => i.value !== i.defaultValue);
const territoireActif = () => { const t = terrPrefere() || profil?.territoire || 'Martinique'; return TERRITOIRES[t] && t !== 'Autre pays' ? t : 'Martinique'; };
// 03/12 : les services de Woolib, dans l'ordre d'importance (Manger et Se déplacer d'abord), partagés par l'Accueil (accueil.js) et la barre de raccourcis des pages de service.
// [clé, modules du mode lancement (ouvert si l'un l'est), univers de la base, icône (clé de ICO, ou « panier »), titre, détail, route, module de la page « Bientôt », vient de boutique.sql ?]
// « Course » (taxi) s'appelle « Se déplacer » et « Courses » (épicerie) « Épicerie » : un mot, un seul sens.
const SERVICES_WL = [
  ['manger', ['maison', 'restaurants'], 'food', 'manger', 'Manger', 'Repas livrés ou à emporter', '#/manger', 'restaurants', false],
  ['course', ['mobility'], 'move', 'taxi', 'Se déplacer', 'Un taxi ou un VTC', '#/bouger', 'mobility', false],
  ['colis', ['colis'], 'express', 'colis', 'Transporter', 'Colis, meubles, déménagement', '#/livrer', 'colis', false],
  ['courses', ['courses'], 'food', 'panier', 'Épicerie', 'Produits du quotidien', '#/manger?rub=courses', 'courses', true],
  ['commerce', ['commerce'], 'food', 'commerce', 'Commerce', 'Les boutiques du coin', '#/commerce', 'commerce', true]
];
const icoService = k => k === 'panier' ? svg('M3 4h2.5l2 11h10.5l2-8H6.5M9 20h.01M17 20h.01') : ICO[k];
// catalogue unique : Épicerie et Commerce n'existent plus à part, et « Manger » suit l'interrupteur « maison »
// 'ouvert' | 'eteint' (mode lancement : « Bientôt ») | 'ferme' (pas encore sur ce territoire) | 'absent' (base pas à jour)
const etatService = (s, terr) => (s[8] && REGISTRE && (!BOUTIQUES || CATALOGUE)) ? 'absent' : !(CATALOGUE && s[0] === 'manger' ? modOn('maison') : s[1].some(modOn)) ? 'eteint' : !universOuvert(s[2], terr) ? 'ferme' : 'ouvert';
// 23/12 : l'onglet « Colis » devient « Livrer » (colis, achat en magasin, meuble, matériel, déménagement : transport.js).
// 22/12 : Manger, Se déplacer et Colis sont des onglets du bas ; la barre de raccourcis des pages de service (barreServices) les répétait, elle est retirée.
// « Se déplacer » réunit trois choses : réserver un trajet, le GPS et les amis sur la carte. Ce sélecteur est en tête de la feuille Trajets et de la page Amis.
const barreDeplacer = actif => { const l = [['trajet', '#/bouger', ICO.taxi, 'Trajet'], ['gps', '#/gps', ICO.gps, 'GPS'], ...AMIS ? [['amis', '#/amis', ICO.gens, 'Amis']] : []];
  return `<nav class="seg depl" aria-label="Se déplacer">${l.map(([k, h, i, t]) => `<a href="${h}" ${k === actif ? 'aria-current="page"' : ''}>${i}<span>${t}</span></a>`).join('')}</nav>`; };
// onglet éclairé en bas (22/12 : cinq onglets, demandés par Erwan : Accueil, Manger, Se déplacer, Colis, Compte). Les suivis éclairent leur service ;
// la recherche est sur l'Accueil, l'activité (commandes, trajets, colis) aussi, et dans Compte.
function ongletWoolib(h) {
  const p = h.split('?')[0];
  if (/^#\/(manger|resto|suivi|commandes)\b/.test(p)) return '#/manger';
  if (/^#\/(bouger|move|woulib|course|courses|covoiturage|gps|amis)\b/.test(p)) return '#/bouger';
  if (/^#\/(livrer|express|colis|transport|transporteur)\b/.test(p)) return '#/livrer';
  if (/^#\/(activite|compte|connexion|inscription|assistance|notifs|espace-pro|pros|pro|projets|projet|bienvenue|admin|lancement|telephone|chauffeur|livreur|livraison)\b/.test(p)) return moi ? '#/compte' : '#/connexion';
  return '#/';
}
// fichiers chargés à la première ouverture (différés) : chaque univers charge d'abord ses dépendances communes (lancement, production, preuves), puis son code, dans l'ordre.
const DF_CAT = 'catalogue.js?v=1', DF_LAN = 'lancement.js?v=4', DF_PROD = 'production.js?v=8', DF_PREU = 'preuves.js?v=2', DF_FOOD = 'food.js?v=32', DF_MOVE = 'move.js?v=33', DF_EXPRESS = 'express.js?v=22', DF_TRANSPORT = 'transport.js?v=2', DF_AMIS = 'amis.js?v=1';
// statuts d'une boutique : ici car Food, l'espace pro ET l'espace chauffeur les affichent (22/12 : « ST_RESTO is not defined » sur #/chauffeur)
const ST_RESTO = { brouillon: ['gris', 'Brouillon'], en_attente: ['att', 'En validation'], publie: ['ok', 'En ligne'], refuse: ['ko', 'Refusé'], pause: ['gris', 'En pause'] };
const MOD_FOOD = [DF_LAN, DF_PROD, DF_PREU, DF_FOOD, DF_CAT];
const MOD_MOVE = [DF_LAN, DF_PROD, DF_PREU, DF_MOVE];
const MOD_EXPRESS = [DF_LAN, DF_PROD, DF_PREU, DF_MOVE, DF_EXPRESS];   // Express réutilise roles() et lienGps() de Move
const MOD_TOUT = [DF_LAN, DF_PROD, DF_PREU, DF_FOOD, DF_MOVE, DF_EXPRESS];   // Activité : les statuts des trois univers
const APP = {
  nom: 'Woolib', titre: 'Woolib — repas livrés, VTC, taxis et GPS', accueilConnecte: '#/', apresInscription: '#/bienvenue', pourTel: 'que le restaurant, le chauffeur ou le livreur puisse vous joindre',
  menu: () => [],
  // cinq onglets (22/12) : les trois services au centre, sous le pouce. Un module éteint (mode lancement) garde son onglet : sa page dit « Bientôt ».
  menuBas: () => [['#/', ICO.accueil, 'Accueil'], ['#/manger', ICO.manger, 'Manger'], ['#/bouger', ICO.taxi, 'Se déplacer'], ['#/livrer', ICO.colis, 'Transporter'], [moi ? '#/compte' : '#/connexion', ICO.compte, 'Compte']],
  ongletDe: h => ongletWoolib(h),
  racines: ['#/commerce'],   // en plus des onglets : page sans flèche de retour
  // 03/12 : panier visible partout (hors fiche restaurant, paiement, suivi, connexion et Manger qui a déjà sa barre) : un toucher ramène au panier. Le prix n'est jamais calculé ici : seul le nombre d'articles s'affiche.
  panierPartout: () => {
    const h = location.hash || '#/'; let n = 0, id = null;
    try { id = localStorage.getItem('kvPanierDernier'); if (id) n = Object.values(JSON.parse(localStorage.getItem('kvPanier-' + id)) || {}).reduce((t, x) => t + (typeof x === 'number' ? x : x?.n > 0 ? x.n : 0), 0); } catch (e) { n = 0; }
    let b = document.getElementById('barrePanierG');
    if (!n || /^#\/(resto|suivi|connexion|inscription|manger|commerce|telephone|bienvenue)/.test(h)) return b?.remove();
    if (!b) { b = document.createElement('a'); b.id = 'barrePanierG'; b.className = 'barre-vite barre-g'; document.body.append(b); }
    b.href = `#/resto/${id}?panier=1`; b.innerHTML = `<span>${n} article${n > 1 ? 's' : ''} dans votre panier</span><b>Voir mon panier</b>`;
  },
  apresNav: () => {
    APP.panierPartout();
    if (moi && !APP.amisRepris) { APP.amisRepris = true; let f = 0; try { f = Number(localStorage.getItem('wl-amis-partage')) || 0; } catch (e) { /* stockage indisponible */ } if (f > Date.now()) chargerScript(DF_AMIS).then(() => AMIS_MODULE.reprendre()).catch(() => {}); }   // position encore partagée avec ses amis : on reprend l'envoi
    APP.apresNav2();
    const b = $('#terrApp'); if (!b) return;
    const t = territoireActif(); b.innerHTML = `${ICO.pin}<span>${esc(t)}</span>${ICO.bas}`; b.setAttribute('aria-label', `Choisir le territoire, actuellement ${t}`);
  },
  // ordinateur : barre du haut (logo, onglets, recherche, territoire, cloche) ; le même menu que la barre du bas du téléphone, qui est alors masquée par le CSS
  apresNav2: () => {
    const n = $('#nav'); if (!n) return;
    const actif = moi && /^#\/activite\b/.test(location.hash) ? '#/activite' : ongletWoolib(location.hash || '#/');
    const l = APP.menuBas(); if (moi) l.splice(4, 0, ['#/activite', ICO.activite, 'Activité']);   // la place ne manque pas sur ordinateur
    n.innerHTML = l.map(([h, i, t]) => `<a href="${h}" class="${h === actif ? 'on' : ''}" ${h === actif ? 'aria-current="page"' : ''}>${i}<span>${t}</span></a>`).join('');
  },
  icones: () => ICO,
  differes: {
    // univers chargés à la première ouverture de leurs pages (dépendances communes déjà dans la liste)
    manger: MOD_FOOD, commerce: MOD_FOOD, resto: MOD_FOOD, suivi: MOD_FOOD, commandes: MOD_FOOD, candidature: MOD_FOOD,
    bouger: MOD_MOVE, move: MOD_MOVE, woulib: MOD_MOVE, course: MOD_MOVE, courses: MOD_MOVE, chauffeur: MOD_EXPRESS, livraison: MOD_MOVE, partage: MOD_MOVE,
    livreur: MOD_MOVE, covoiturage: MOD_MOVE,
    express: MOD_EXPRESS, colis: MOD_EXPRESS, livrer: [...MOD_MOVE, DF_TRANSPORT], transport: [...MOD_MOVE, DF_TRANSPORT], transporteur: [...MOD_MOVE, DF_TRANSPORT],
    bientot: [DF_LAN], lancement: [DF_LAN],
    pro: [...MOD_FOOD, 'pro.js?v=8'], recherche: [...MOD_FOOD, 'recherche.js?v=6'],
    gps: 'gps.js?v=8', amis: DF_AMIS, telephone: 'telephone.js?v=2', projets: 'projets.js?v=5', projet: 'projets.js?v=5', assistance: 'compte.js?v=10', proche: 'proche.js?v=2'
  },   // chargés à la première ouverture (l'activité, page d'app.js, charge elle-même les trois univers)
  // bouton retour d'une page ouverte directement (lien partagé) : l'accueil de son univers
  parent: h => { const p = h.split('?')[0], u = universDe(p)?.[3]; return u && u !== p ? u : '#/'; },
  // à chaque changement de page : arrêter les rafraîchissements, couper le GPS hors des pages qui guident, couleurs de l'univers visité
  quitter: h => {
    clearInterval(suivi); suivi = null; clearInterval(minuterie); minuterie = null;
    document.body.classList.remove('sans-defil');
    const a = document.getElementById('app'); if (a) a.oninput = a.onsubmit = a.onclick = a.onchange = null;   // réactions propres à une page
    if (h !== '#/chauffeur' && !h.startsWith('#/livraison/') && suiviGps !== null) { navigator.geolocation.clearWatch(suiviGps); suiviGps = null; }
    if (typeof AMIS_MODULE !== 'undefined') { if (h === '#/deconnexion') AMIS_MODULE.deconnexion(); else AMIS_MODULE.quitter(h); }
    if (!h.startsWith('#/gps') && typeof arreterGuidage === 'function') arreterGuidage();
    const m = universDe(h);
    document.body.dataset.zone = m?.[2] || 'accueil';
    document.body.dataset.page = h.split('?')[0].split('/')[1] || 'accueil';   // téléphone : pied de page seulement sur l'accueil
  },
  pages: {}
};

// commission de la plateforme vue par le pro : ce qu'il doit, ses ventes du mois, le détail (commun/commissions.sql)
const SOURCES_CM = { commande: '🍛 Repas', course: '🚗 Course', livraison: '🛵 Livraison', colis: '📦 Colis', transport: '🚚 Transport', reservation: '🏡 Séjour', prestation: '🔧 Prestation', billet: '🎟️ Billet' };
async function blocCommission() {
  await chargerRegistre();
  if (!BASE_V2) return '';
  const c = await q(sb.rpc('mes_commissions')).catch(() => null);
  if (!c || !c.lignes.length) return '';
  return `<details class="panneau commission"><summary><b>💶 Commission Woolib</b> · à régler : <b>${eur(c.due)}</b> <span class="muted petit">· ventes du mois ${eur(c.ventes_mois)}</span></summary>
    <p class="petit muted">Vos clients vous paient directement ; la commission de la plateforme est réglée une fois par mois (relevé envoyé sur WhatsApp ou par email).</p>
    ${c.lignes.map(x => `<div class="ligne-panier"><span>${SOURCES_CM[x.source] || x.source} · ${esc(jourHeure(x.created_at))}<small>${eur(x.base)} × ${Number(x.taux)} %</small></span><b style="${x.statut === 'annulee' ? 'text-decoration:line-through;opacity:.5' : ''}">${eur(x.montant)}${x.statut === 'payee' ? ' ✓' : ''}</b></div>`).join('')}</details>`;
}

// taux de commission affichés aux pros (réglés dans l'administration ; repli : taux de départ). Commerces : taux à part (commissions.sql)
const tauxPro = (code, cle = 'commission_pct') => Number(univers(code)?.parametres?.[cle] ?? ({ commission_commerces_pct: { food: 5 } }[cle] || { food: 10, move: 10, living: 8, events: 5 })[code] ?? 0);

// territoire : feuille du bas ouverte depuis la barre du haut ; le choix est gardé sur l'appareil
function choisirTerritoire() {
  const d = document.createElement('dialog'), t = territoireActif(); d.className = 'feuille'; d.setAttribute('aria-labelledby', 'tTerr');
  d.innerHTML = `<h2 id="tTerr">Où êtes-vous ?</h2><p class="muted petit">Woolib vous montre ce qui est disponible sur ce territoire.</p>
    <div class="choix-l">${NOMS_TERRITOIRES.filter(x => x !== 'Autre pays').map(x => `<button type="button" data-terr="${esc(x)}" aria-pressed="${x === t}">${ICO.pin}<span>${esc(x)}</span>${x === t ? ICO.coche : ''}</button>`).join('')}</div>
    <button type="button" class="btn btn-plein" data-fermer style="margin-top:14px">Fermer</button>`;
  document.body.append(d); d.showModal();
  d.addEventListener('click', e => {
    const b = e.target.closest('[data-terr]');
    if (b) { terrPrefere(b.dataset.terr); oublier(''); d.close(); toast(`Territoire : ${b.dataset.terr}`); rendre(); }
    else if (e.target.closest('[data-fermer]') || e.target === d) d.close();
  });
  d.addEventListener('close', () => d.remove());
}
document.addEventListener('click', e => { if (e.target.closest('#terrApp')) choisirTerritoire(); });

// accessibilité et réseau (Woolib seul) : titre d'onglet par page, focus ramené sur le contenu après un changement de page,
// bandeau « hors ligne », page d'erreur avec « Réessayer »
(() => {
  const t = document.getElementById('titreApp'), a = document.getElementById('app');
  if (t && a) {
    a.tabIndex = -1;
    new MutationObserver(() => {
      const n = t.textContent.trim(); document.title = n ? `${n} — Woolib` : APP.titre;
      const f = document.activeElement;
      if (f && f !== document.body && (!f.isConnected || f.closest('.bas, .nav, .haut, .rail'))) a.focus({ preventScroll: true });
    }).observe(t, { childList: true, characterData: true, subtree: true });
  }
  document.getElementById('evite')?.addEventListener('click', () => a?.focus());   // lien d'évitement : le hash sert au routeur, d'où un bouton
  const b = document.createElement('div'); b.className = 'hors-ligne'; b.setAttribute('role', 'status'); b.hidden = true;
  b.textContent = 'Vous êtes hors ligne : certaines actions sont impossibles pour le moment.'; document.body.append(b);
  const maj = () => { b.hidden = navigator.onLine; };
  addEventListener('offline', maj); addEventListener('online', () => { maj(); toast('Connexion rétablie'); });
  maj();
  APP.pageErreur = e => `<div class="wrap"><div class="vide-etat" style="margin-top:30px"><h1>Oups</h1><p>${esc(erreur(e))}</p>
    <button type="button" class="btn btn-p" data-reessayer>Réessayer</button><a href="#/">Accueil</a></div></div>`;
  document.addEventListener('click', e => { if (e.target.closest('[data-reessayer]')) rendre(); });
})();

// une petite carte de restaurant ou de commerce pour les rangées qui défilent (accueil)
const carteRangee = (x, n) => { const e = etatOuverture(x); return `<a class="carte-r" href="#/resto/${x.id}"><span class="cr-img ph-w ${estBoutique(x) ? 't-com' : 't-food'}" data-ic="${estBoutique(x) ? 'sac' : UIF.cuisine(x.cuisine)}">${UIF.img(x.photo, estBoutique(x) ? 'sac' : UIF.cuisine(x.cuisine), 400, 192)}</span>
  <span class="cr-corps"><b>${esc(x.nom)}</b><small>${esc(CUISINES[x.cuisine]?.[1] || '')} · ${x.delai_min} min${n ? ` · ★ ${String(n.moyenne).replace('.', ',')}` : ''}</small>${e.ouvert ? '' : `<small class="att">${esc(e.texte ? e.texte[0].toUpperCase() + e.texte.slice(1) : 'Fermé')}</small>`}</span></a>`; };

// accueil : bonjour, une recherche, quatre raccourcis, ce qui est en cours, puis des rangées faites de vraies données
// l'Accueil super-appli (#/) est dans accueil.js (refonte du 02/12) ; avant : l'appli s'ouvrait directement sur Food
// ce qui est en cours (commande, achat ou course), avec une barre d'avancement : en tête de Trajets (courses), Food et Commerce (commandes)
async function afficherEnCours(quoi) {
  if (!moi || !$('#enCours')) return;
  const [cmd, crs] = await Promise.all([
    quoi === 'courses' ? [] : q(sb.from('commandes').select('id, statut, restaurants(nom, genre)').eq('client_id', moi.id).in('statut', ['envoyee', 'acceptee', 'en_preparation', 'prete', 'en_livraison']).order('created_at', { ascending: false }).limit(2)).catch(() => []),
    quoi === 'commandes' ? [] : q(sb.from('courses').select('id, statut, arrivee_txt').eq('client_id', moi.id).in('statut', ['demande', 'acceptee', 'en_route', 'arrivee', 'a_bord']).order('created_at', { ascending: false }).limit(1)).catch(() => [])]);
  const pas = (l, st) => Math.max(1, l.findIndex(e => e[0] === st) + 1) / l.length * 100;
  const ec = (h, ico, c, t, s, p) => `<a class="en-cours" href="${h}"><span class="ico-t ${c}">${ico}</span><span class="ec-t"><b>${esc(t)}</b><small>${esc(s)}</small><i class="prog"><i style="width:${p}%"></i></i></span><em>Suivre</em></a>`;
  if ($('#enCours')) $('#enCours').innerHTML = [...cmd.map(c => ec('#/suivi/' + c.id, estBoutique(c.restaurants) ? ICO.commerce : ICO.manger, estBoutique(c.restaurants) ? 't-com' : 't-food', CATALOGUE ? 'Votre commande Woolib' : c.restaurants?.nom || 'Votre commande', `${estBoutique(c.restaurants) ? 'Achat' : 'Repas'} · ${ST_CMD[c.statut]?.[1] || ''}`, pas(ETAPES, c.statut))),
    ...crs.map(c => ec('#/course/' + c.id, ICO.taxi, 't-move', 'Vers ' + c.arrivee_txt, 'Taxi/VTC · ' + (ST_COURSE[c.statut]?.[1] || ''), pas(ETAPES_C, c.statut)))].join('');
}

// « Espace pro » du rail (ordinateur) : l'espace du compte, ou la page pour le devenir
APP.pages['espace-pro'] = async () => {
  if (!moi) return rediriger('#/pros');
  const [r, ch] = await Promise.all([q(sb.from('restaurants').select('id').eq('owner', moi.id).limit(1)).catch(() => []), q(sb.from('chauffeurs').select('id').eq('id', moi.id)).catch(() => [])]);
  rediriger(r.length ? '#/pro' : ch.length ? '#/chauffeur' : '#/pros');
};

// juste après l'inscription : choisir ce qu'on vient faire (chacun peut proposer ses services, vérifié avant publication)
const PROFILS = () => [[ICO.accueil, 'Commander et me déplacer', 'Repas, courses, VTC, taxis, GPS. C’est gratuit.', '#/', null],
  ...CATALOGUE ? [[ICO.manger, 'Je cuisine ou je vends des produits', 'Vos articles entrent dans le catalogue Woolib, nos livreurs s’occupent du reste.', '#/candidature', `Commission ${tauxPro('food')} % sur les repas`]] : [[ICO.manger, 'J’ai un restaurant, un snack, un traiteur', 'Votre carte en ligne, des livreurs sans en embaucher.', '#/pro/resto/nouveau', `Commission ${tauxPro('food')} % sur les repas`]],
  ...!BOUTIQUES || CATALOGUE ? [] : [[ICO.commerce, 'J’ai un commerce : boissons, épicerie, dépannage', 'Votre boutique en ligne : les clients remplissent leur panier, vous livrez ou ils passent prendre.', '#/pro/boutique/nouveau', `Commission ${tauxPro('food', 'commission_commerces_pct')} % sur les ventes`]],
  [ICO.taxi, 'Je suis chauffeur VTC ou taxi', CATALOGUE ? 'Indépendant, payé à la course : vous voyez le montant avant d’accepter.' : 'Des courses près de chez vous, payées directement par le client.', '#/chauffeur', `Commission ${tauxPro('move')} % sur les courses`],
  [ICO.colis, 'Je veux livrer (scooter, vélo, voiture)', CATALOGUE ? 'Indépendant, payé à la livraison, plus 100 % des pourboires.' : LANC?.maison ? 'Une commission sur chaque repas livré, plus 100 % des frais de livraison et des pourboires. Statut indépendant.' : 'Les frais de livraison et 100 % des pourboires pour vous.', '#/chauffeur?livreur=1', LANC?.maison ? 'Commission sur les repas livrés, payée chaque semaine' : 'Commission 10 % sur les frais de livraison, 0 % sur les pourboires'],
  ...TRANSPORT ? [[ICO.camion, TRANSPORT >= 2 ? 'Transport, déménagement, montage, convoyage' : 'Je suis transporteur ou déménageur', 'Des demandes près de chez vous, vous fixez votre prix par devis.', '#/transporteur', `Commission ${reglage('express', territoireActif(), 'transport_commission_pct') ?? 10} % sur les missions terminées`]] : [],
  [ICO.pro, 'Je propose mes services', 'Ménage, jardin, bricolage, informatique, conciergerie…', 'https://immo.ilo-tech.com/#/compte/partenaire', `Commission ${tauxPro('living')} % sur les prestations`],
  [ICO.maison, 'Je loue un logement', 'Villa, gîte, appartement : vos réservations, vos règles.', 'https://immo.ilo-tech.com/#/compte/logements', `Commission ${tauxPro('living')} % sur les séjours`],
  [ICO.billet, 'J’organise des événements', 'Billets QR code, contrôle à l’entrée, liste des participants.', 'https://ilo-tech.com/pass/#/orga', `Commission ${tauxPro('events')} % sur les billets payants, 0 % sur les gratuits`]];
const cartesProfils = l => `<div class="profils liste-g">${l.map(([i, t, d, h, c]) => `<a class="profil-c" href="${h}"><span class="ico-t">${i}</span><div><b>${t}</b><small>${d}</small>${c ? `<em>${c} · ${CATALOGUE && h.startsWith('#') ? 'candidature' : 'inscription'} gratuite</em>` : ''}</div>${ICO.droite}</a>`).join('')}</div>`;
APP.pages.bienvenue = async () => {
  await chargerRegistre();
  vue(`<div class="wrap bienvenue"><h1>Bienvenue${profil?.prenom ? ' ' + esc(profil.prenom) : ''} !</h1><p class="muted">Que voulez-vous faire avec Woolib ? Tout se fait avec le même compte, et vous pourrez en faire plusieurs.</p>${cartesProfils(PROFILS())}</div>`);
};
APP.pages.pros = async () => {
  await chargerRegistre();
  vue(`<div class="wrap bienvenue"><h1>Gagnez avec Woolib</h1><p class="muted">${CATALOGUE ? 'Vous candidatez, nous choisissons et nous vérifions. Vous restez indépendant et vous êtes payé à la course, à la livraison ou à la vente : pas de salaire, pas d’abonnement.' : 'Inscription gratuite. Vos clients vous paient directement ; Woolib prend seulement une petite commission sur ce que vous vendez, réglée une fois par mois. Chaque pro est vérifié avant sa mise en ligne.'}</p>
    ${cartesProfils(PROFILS().slice(1))}
    <section class="section"><h2>Pourquoi les pros choisissent Woolib</h2><div class="pourquoi">${[['Une commission juste', 'De 5 à 10 % selon l’activité, contre souvent 25 à 30 % sur les grandes plateformes. Pas d’abonnement, pas de frais d’inscription.'],
      ['Votre argent tout de suite', 'Le client vous paie directement. Vous réglez la commission une fois par mois.'],
      ['Tout depuis le téléphone', 'Commandes et courses en direct, carte, horaires, codes promo, chiffres du mois.'],
      ['Local et proche', 'Une équipe en Martinique, joignable sur WhatsApp.']].map(([t, d]) => `<div><b>${t}</b><small>${d}</small></div>`).join('')}</div></section></div>`);
};

// vérification du numéro (commun/telephone.sql, fiche docs/VERIF-TELEPHONE.md) : l'écran #/telephone est dans telephone.js ; l'obligation vient du réglage tel_obligatoire
// (OFF = seulement un bandeau dans le Profil ; ON = toute page hors compte/aide est détournée vers #/telephone tant que le numéro n'est pas vérifié, donc avant commande, course et colis)
const TEL_LIBRES = ['proche', 'telephone', 'compte', 'assistance', 'notifs', 'bienvenue', 'pros', 'espace-pro', 'admin', 'lancement', 'bientot'];
const telVerifie = () => !!contact?.telephone_verifie_le;
APP.garde = async parts => {
  if (!moi || telVerifie() || TEL_LIBRES.includes(parts[0] || '')) return null;
  const st = await memo('tel-statut:' + moi.id, () => q(sb.rpc('tel_statut'))).catch(() => null);   // base sans telephone.sql : aucune obligation
  return st?.obligatoire && !st.verifie ? '#/telephone?retour=' + encodeURIComponent(location.hash) : null;
};

// profil, sécurité, confidentialité, assistance, signaler : compte.js, chargé à la première ouverture
const chargerCompte = () => chargerScript(APP.differes.assistance);
// compte : qui je suis, puis des groupes courts (maquette « Compte ») ; l'espace pro n'apparaît que si le compte en a un
const emailMasque = e => String(e || '').replace(/^(.)[^@]*(@.*)$/, '$1•••$2');
APP.pages.compte = async sous => {
  if (!exigeCompte()) return;
  if (sous) { await chargerCompte(); await chargerScript({ favoris: MOD_FOOD, paiement: [DF_PROD] }[sous] || []); return APP.sousCompte(sous); }   // favoris : cartes de Food ; paiement : carte bancaire de production.js
  const [mods, resto, ch] = await Promise.all([profil?.role === 'admin' ? [] : q(sb.from('moderateurs_univers').select('univers').eq('user_id', moi.id)).catch(() => []),
    memo('mon-resto:' + moi.id, () => q(sb.from('restaurants').select('id, genre').eq('owner', moi.id).limit(1))).catch(() => []),
    memo('mon-chauffeur:' + moi.id, () => q(sb.from('chauffeurs').select('id, type').eq('id', moi.id))).catch(() => [])]);
  await chargerRegistre();   // ouverte directement, la page doit savoir si « Amis » et « Lancement » sont installés
  mesModerations = mods.map(x => x.univers);
  const ligne = ([h, i, t, d, c]) => `<a class="menu-l ${c || ''}" href="${esc(h)}"><span class="ico-l">${i}</span><div><b>${t}</b>${d ? `<small>${d}</small>` : ''}</div>${ICO.droite}</a>`;
  const groupe = (t, l) => `<section class="groupe-c" aria-label="${t}"><h2>${t}</h2><div class="menu-g">${l.map(ligne).join('')}</div></section>`;
  const bq = resto[0]?.genre === 'boutique';
  const depuis = moi.created_at ? new Date(moi.created_at).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }) : '';
  const rac = ([h, i, t]) => `<a class="rac-c" href="${h}"><span class="ico-l">${i}</span><b>${t}</b></a>`;
  vue(`<div class="wrap compte-app">
    <div class="moi-c"><span class="avatar" aria-hidden="true">${esc((profil?.prenom || moi.email || '?')[0].toUpperCase())}</span><div><h1>${esc(profil?.prenom || '')} ${esc(profil?.nom || '')}</h1><span class="muted petit">${depuis ? 'Membre depuis ' + esc(depuis) + ' · ' : ''}${esc(territoireActif())}</span><span class="muted petit">${esc(emailMasque(moi.email))}</span></div>
      <a class="btn btn-s" href="#/compte/profil" aria-label="Modifier mon profil : nom, téléphone, territoire">Modifier</a></div>
    ${contact && 'telephone_verifie_le' in contact && !telVerifie() ? `<a class="bandeau att tel-bandeau" href="#/telephone">${ICO.telephone}<span><b>Vérifiez votre numéro</b><br>Une minute, par un message WhatsApp : le livreur ou le chauffeur pourra vous joindre.</span></a>` : ''}
    <nav class="raccourcis-c" aria-label="Raccourcis">${[['#/activite', ICO.activite, 'Mes commandes'], ['#/compte/adresses', ICO.pin, 'Adresses'], ['#/compte/paiement', ICO.carte, 'Paiement']].map(rac).join('')}</nav>
    <section class="groupe-c" aria-label="Apparence"><h2>Apparence</h2><div class="seg seg-theme" role="group" aria-label="Thème de l’appli">${[['auto', 'Auto'], ['clair', 'Clair'], ['sombre', 'Sombre']].map(([k, t]) => `<button type="button" data-theme-choix="${k}" aria-pressed="${(window.WLTHEME?.lire() || 'auto') === k}">${t}</button>`).join('')}</div>
      <p class="muted petit" style="margin:6px 0 0">Auto suit le réglage de votre téléphone ou de votre ordinateur.</p></section>
    ${groupe('Réglages', [['#/notifs', ICO.cloche, 'Notifications', 'Commandes, trajets, réponses de l’équipe'], ['#/compte/confidentialite', ICO.donnees, 'Confidentialité et mes données', 'Télécharger mes données, supprimer mon compte'],
      ['#/compte/securite', ICO.bouclier, 'Sécurité', 'Mot de passe, appareils connectés']])}
    ${blocInstallation()}
    ${groupe('Espace pro', [...resto.length ? [['#/pro', bq ? ICO.commerce : ICO.manger, CATALOGUE ? 'Mon espace partenaire' : bq ? 'Ma boutique' : 'Mon restaurant', 'Carte, articles, stock, commandes en direct']] : [],
      ...ch.length ? [['#/chauffeur', ch[0].type === 'livreur' ? ICO.colis : ICO.taxi, 'Espace chauffeur et livreur', 'Courses, livraisons, colis, gains']] : [], ['#/pros', ICO.pro, 'Travailler avec Woolib', 'Chauffeur, livreur, transporteur, cuisine']])}
    ${groupe('Aide et sécurité', [['#/assistance', ICO.aide, 'Assistance', 'Une question, un problème, mes signalements'], [wa(WA, 'Bonjour, j’ai une question sur Woolib.'), ICO.telephone, 'Aide sur WhatsApp', '0696 48 26 78'],
      ['cgu.html', ICO.document, 'Conditions d’utilisation', ''], ['cgv.html', ICO.document, 'Conditions de vente', 'Repas, courses, colis'], ['confidentialite.html', ICO.document, 'Politique de confidentialité', ''],
      ['mentions-legales.html', ICO.document, 'Mentions légales', ''], ['conditions-livreurs.html', ICO.document, 'Conditions livreurs et chauffeurs', ''], ['conditions-commercants.html', ICO.document, 'Conditions commerçants et restaurants', '']])}
    ${groupe('Plus', [...CATALOGUE ? [] : [['#/compte/favoris', ICO.coeur, 'Favoris', 'Restaurants et commerces']], ['#/projets', ICO.calendrier, 'Mes projets', 'Anniversaire, mariage, séjour…'], ['#/gps', ICO.gps, 'GPS et alertes route', 'Itinéraire, guidage à la voix, accidents et routes coupées'], ...AMIS ? [['#/amis', ICO.gens, 'Amis sur la carte', 'Voir vos proches et leur parler, comme avec un talkie-walkie']] : [],
      ['https://ilo-tech.com/pass/', ICO.billet, 'Événements et billets', 'Sur EventPass, même compte'], ['https://immo.ilo-tech.com/', ICO.maison, 'Logements et séjours', 'Sur Kaz An Nou, même compte'],
      ...profil?.role === 'admin' || mesModerations.length ? [['https://central.ilo-tech.com/', ICO.bouclier, 'Administration (ILO Central)', 'Validations, modération, assistance, chiffres']] : [],
      ...profil?.role === 'admin' && LANC ? [['#/lancement', ICO.bientot, 'Lancement et livreurs', 'Modules ouverts, Woolib Maison, commission, relevé']] : []])}
    <div class="menu-g" style="margin-top:14px">${ligne(['#/deconnexion', ICO.sortie, 'Se déconnecter', '', 'ko'])}</div></div>`);
  $('#app').onclick = e => {   // thème clair / sombre / auto (theme-choix.js) : appliqué tout de suite, gardé sur l'appareil
    const b = e.target.closest('[data-theme-choix]'); if (!b || !window.WLTHEME) return;
    window.WLTHEME.ecrire(b.dataset.themeChoix);
    document.querySelectorAll('[data-theme-choix]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  };
};
// bouton « Signaler » d'un restaurant, d'une commande, d'une course… (data-signaler = type, data-id, data-univers, data-nom)
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-signaler]'); if (!b) return;
  e.preventDefault(); if (!exigeCompte()) return;
  try { await chargerCompte(); APP.signaler(b.dataset); } catch (err) { toast(erreur(err), true); }
});

// activité : tout ce qui est en cours puis l'historique, toutes les applis de Woolib mélangées (comme l'onglet « Activité » d'une appli)
APP.pages.activite = async () => {
  if (!exigeCompte()) return;
  attente(); await chargerRegistre(); await chargerScript(MOD_TOUT);   // les statuts des trois univers (commandes, trajets, colis), chargés ici car la page vit dans app.js
  const [cmd, crs, cls, trs] = await Promise.all([
    q(sb.from('commandes').select('id, statut, total, created_at, mode, restaurant_id, restaurants(*)').eq('client_id', moi.id).order('created_at', { ascending: false }).limit(30)).catch(() => []),
    q(sb.from('courses').select('id, statut, prix_estime, created_at, depart_txt, arrivee_txt').eq('client_id', moi.id).order('created_at', { ascending: false }).limit(30)).catch(() => []),
    BASE_V2 ? q(sb.rpc('mes_colis')).catch(() => []) : [], TRANSPORT ? chargerScript(DF_TRANSPORT).then(() => q(sb.rpc('mes_transports'))).catch(() => []) : []]);
  const ACT_CMD = ['envoyee', 'acceptee', 'en_preparation', 'prete', 'en_livraison'], ACT_CRS = ['demande', 'acceptee', 'en_route', 'arrivee', 'a_bord'], ACT_COLIS = ['recherche', 'acceptee', 'recupere'];
  const f = param().f || '';
  // chaque domaine garde son icône, sa couleur et ses propres statuts (Activité, maquette)
  const TYPES = { repas: [ICO.manger, 't-food', 'Repas'], achats: [ICO.commerce, 't-com', 'Achat'], colis: [ICO.colis, 't-colis', 'Colis'], trajets: [ICO.taxi, 't-move', 'Taxi/VTC'], transports: [ICO.camion, 't-colis', 'Transport'] };
  const jour = d => fmt(d, { weekday: 'short', day: 'numeric', month: 'short' });
  const l = [...cmd.map(c => { const t = estBoutique(c.restaurants) && !CATALOGUE ? 'achats' : 'repas'; return { type: t, titre: CATALOGUE ? 'Commande Woolib' : c.restaurants?.nom || 'Commande', sous: `${TYPES[t][2]} · ${jour(c.created_at)} · ${eur(c.total)}${c.mode === 'livraison' ? ' · livraison' : ' · à retirer'}`,
      st: ST_CMD[c.statut], quand: c.created_at, lien: '#/suivi/' + c.id, actif: ACT_CMD.includes(c.statut), encore: ['livree', 'retiree'].includes(c.statut) ? [c.id, c.restaurant_id] : null }; }),
    ...crs.map(c => ({ type: 'trajets', titre: `${c.depart_txt} → ${c.arrivee_txt}`, sous: `Taxi/VTC · ${jour(c.created_at)} · ${eur(c.prix_estime)}`, st: ST_COURSE[c.statut], quand: c.created_at, lien: '#/course/' + c.id, actif: ACT_CRS.includes(c.statut) })),
    ...cls.map(c => ({ type: 'colis', titre: c.role === 'livreur' ? `Colis à livrer · ${c.depot_txt}` : `Colis pour ${c.depot_nom}`, sous: `Colis · ${jour(c.created_at)} · ${eur(c.prix)}`, st: ST_COLIS[c.statut], quand: c.created_at, lien: '#/colis/' + c.id, actif: ACT_COLIS.includes(c.statut) })),
    ...trs.map(t => ({ type: 'transports', titre: TRAJET_TRANSPORT(t.type, t.depart, t.arrivee), sous: `${NOM_TRANSPORT(t.type)} · ${jour(t.created_at)}${t.prix ? ' · ' + eur(t.prix) : t.statut === 'ouverte' ? ` · ${t.nb_devis || 'aucun'} devis` : ''}`, st: ST_TRANSPORT[t.statut], quand: t.created_at, lien: '#/transport/' + t.id, actif: ['ouverte', 'acceptee', 'en_cours'].includes(t.statut) }))]
    .filter(x => !f || x.type === f).sort((a, b) => b.quand.localeCompare(a.quand));
  const ico = x => `<span class="ico-t ${TYPES[x.type][1]}">${TYPES[x.type][0]}</span>`;
  const carte = x => `<div class="act-l"><a class="act actif" href="${x.lien}">${ico(x)}<span class="act-t"><b>${esc(x.titre)}</b><small>${esc(x.sous)}</small>${x.st ? tag(x.st) : ''}</span><em class="act-b">Suivre</em></a></div>`;
  const ligne = x => `<div class="act-l"><a class="act" href="${x.lien}">${ico(x)}<span class="act-t"><b>${esc(x.titre)}</b><small>${esc(x.sous)}</small></span>${x.st ? `<span class="act-st ${x.st[0]}">${esc(x.st[1])}</span>` : ''}</a>
    ${x.encore ? `<button type="button" class="btn btn-s" data-encore="${x.encore[0]}" data-resto="${x.encore[1]}">Recommander</button>` : ''}</div>`;
  const enCours = l.filter(x => x.actif), passe = l.filter(x => !x.actif);
  const FILTRES = [['', 'Tout'], ['repas', 'Repas'], ...BOUTIQUES && !CATALOGUE ? [['achats', 'Achats']] : [], ['colis', 'Colis'], ...TRANSPORT ? [['transports', 'Transports']] : [], ['trajets', 'Taxi/VTC']];
  vue(`<div class="wrap activite"><h1>Activité</h1><div class="puces" role="group" aria-label="Filtrer">${FILTRES.map(([k, t]) => `<a href="#/activite${k ? '?f=' + k : ''}" class="${f === k ? 'on' : ''}" ${f === k ? 'aria-current="true"' : ''}>${t}</a>`).join('')}</div>
    ${enCours.length ? `<h2>En cours</h2><div class="acts">${enCours.map(carte).join('')}</div>` : ''}
    ${passe.length ? `<h2>Historique</h2><div class="acts histo">${passe.map(ligne).join('')}</div>` : ''}
    ${l.length ? '' : `<div class="vide-etat"><span class="ico">${ICO.activite}</span><h3>Rien ici pour l’instant</h3><p class="muted">${f ? 'Ce que vous ferez dans cette rubrique apparaîtra ici.' : 'Vos commandes, vos achats, vos trajets et vos colis apparaîtront ici.'}</p>
      <a class="btn btn-p" href="${{ trajets: '#/bouger', colis: '#/express', transports: '#/livrer', achats: '#/commerce' }[f] || '#/manger'}">${{ trajets: 'Réserver un trajet', colis: 'Envoyer un colis', transports: 'Faire transporter', achats: 'Voir les commerces' }[f] || 'Commander à manger'}</a></div>`}
    <p class="muted petit" style="margin-top:18px"><a href="#/projets">Mes projets</a> · <a href="#/notifs">Notifications</a></p></div>`);
  $('#app').onclick = e => { const b = e.target.closest('[data-encore]'); if (b) recommander(b.dataset.encore, b.dataset.resto); };
};

// ---------------------------------------------------------------- administration : dans ILO Central (central.ilo-tech.com), l'administration centrale de l'écosystème
// les anciennes adresses #/admin/... y mènent, sur le bon module
let mesModerations = [];
const ADMIN_VERS = { '': '', tableau: '', food: 'partenaires?type=restaurant', woulib: 'partenaires?type=chauffeur', univers: 'applications', commissions: 'commissions',
  signalements: 'moderation', assistance: 'assistance', suppressions: 'securite' };
APP.pages.admin = sous => { location.replace('https://central.ilo-tech.com/#/' + (ADMIN_VERS[sous || ''] ?? '')); };

// les pages des univers sont déclarées par food.js, move.js et gps.js, chargés après ce fichier
document.addEventListener('DOMContentLoaded', demarrer);
// appli installable (écran d'accueil) et utilisable hors connexion pour l'affichage
/* service worker : enregistré par pwa.js (commun/pwa.js) */
