/* Woolib — Accueil super-appli (#/), refonte du 02/12 (lot 2, voir docs/REFONTE-UI.md) : « Livrer à », recherche universelle, tuiles de service, ce qui est en cours,
   « Commander à nouveau », « À la une ». Tout ce qui est montré vient de la base (restaurants ouverts avec photo, vraies commandes) : un bloc sans donnée disparaît.
   Les tuiles s'affichent tout de suite (rien à attendre) ; les blocs de données arrivent après, avec leur squelette. Mouvement : CSS seul (theme.css, section « Accueil »).
   Code dans une IIFE (portée globale partagée par tous les fichiers) ; aucun JS en ligne (CSP) ; un seul gestionnaire de clics, sur #app. */
(() => {
'use strict';

const CLE_LIVRER = 'wl-livrer-a';   // « Livrer à » : l'adresse choisie sur cet appareil { terr, titre, texte }
const lireLivrerA = () => { try { const v = JSON.parse(localStorage.getItem(CLE_LIVRER)); return v && v.terr === territoireActif() ? v : null; } catch (e) { return null; } };
const ecrireLivrerA = v => { try { if (v) localStorage.setItem(CLE_LIVRER, JSON.stringify(v)); else localStorage.removeItem(CLE_LIVRER); } catch (e) { /* stockage indisponible */ } };
const courtAdr = a => String(a || '').split(',').slice(0, 2).join(',').trim();
// 03/12 : ordre = ce qui est ouvert d'abord. Deux grandes cartes vedettes (Manger, Se déplacer), puis les autres services ouverts en tuiles moyennes,
// puis, tout en bas, une rangée discrète « Bientôt sur Woolib » (jamais au-dessus d'un service ouvert). Un service n'apparaît qu'une fois. La liste vient d'app.js (SERVICES_WL).
const VEDETTES = ['manger', 'course'];
function tuilesHtml(fixe) {
  const terr = territoireActif(), tous = SERVICES_WL.map(s => [s, etatService(s, terr)]).filter(([, e]) => e !== 'absent');
  const ouverts = tous.filter(([, e]) => e === 'ouvert'), vedettes = ouverts.filter(([s]) => VEDETTES.includes(s[0])), livrer = ouverts.some(([s]) => s[0] === 'colis'), autres = ouverts.filter(([s]) => !VEDETTES.includes(s[0]) && s[0] !== 'colis');
  const fond = k => k === 'manger' ? '<img class="ac-v-img" src="img/food/bokit.webp" alt="" width="640" height="480" decoding="async" fetchpriority="high">' : '<span class="ac-v-route" aria-hidden="true"></span>';
  let i = 0;
  // 23/12 : « Livrer » montre d'un coup tout ce qui se transporte ; les services sur devis n'apparaissent que si transport.sql est installé
  const rac = [['#/express', 'colis', 'Un colis'], ['#/express?mode=achat', 'sac', 'Un achat en magasin'], ...TRANSPORT ? [['#/transport/nouveau?type=meuble', 'canape', 'Un meuble'], ['#/transport/nouveau?type=demenagement', 'camion', 'Déménager']] : [],
    ...TRANSPORT >= 2 ? [['#/transport/nouveau?type=vehicule', 'taxi', 'Un véhicule'], ['#/transport/nouveau?type=amenagement', 'outils', 'Monter un meuble']] : []];
  const carteLivrer = () => `<div class="ac-livrer-c"><a class="ac-livrer-h" href="#/livrer" data-tuile="colis"><span class="tp-i" aria-hidden="true">${ICO.colis}</span><span class="tp-t"><b>Transporter</b><small>${TRANSPORT ? 'D’une clé oubliée à toute une maison' : 'Colis et achats, livrés près de chez vous'}</small></span>${ICO.droite}</a>
    <div class="ac-livrer-l${rac.length < 4 ? ' trois' : rac.length === 6 ? ' six' : ''}">${rac.map(([h, ic, t]) => `<a href="${h}">${ICO[ic]}<span>${t}</span></a>`).join('')}</div></div>`;
  return (vedettes.length ? `<div class="ac-vedettes${vedettes.length === 1 ? ' ac-seule' : ''}">${vedettes.map(([s]) => `<a class="ac-tuile ac-vedette ac-${s[0]}${fixe ? ' ac-fixe' : ''}" style="--i:${i++}" href="${s[6]}" data-tuile="${s[0]}">${fond(s[0])}
      <span class="ac-ti" aria-hidden="true">${icoService(s[3])}</span><span class="ac-tt"><b>${s[4]}</b><small>${s[5]}</small></span><span class="ac-fl" aria-hidden="true">${ICO.droite}</span></a>`).join('')}</div>` : '') + (livrer ? carteLivrer() : '')
    + (autres.length ? `<div class="ac-tuiles-m">${autres.map(([s]) => `<a class="ac-tuile ac-${s[0]}${fixe ? ' ac-fixe' : ''}" style="--i:${i++}" href="${s[6]}" data-tuile="${s[0]}">
      <span class="ac-ti" aria-hidden="true">${icoService(s[3])}</span><span class="ac-tt"><b>${s[4]}</b><small>${s[5]}</small></span><span class="ac-fl" aria-hidden="true">${ICO.droite}</span></a>`).join('')}</div>` : '');
}
// 25/12 : « Bientôt » n'est plus au milieu des services ouverts, mais en bas de page
const bientotHtml = () => { const terr = territoireActif(), bientot = SERVICES_WL.map(s => [s, etatService(s, terr)]).filter(([, e]) => e !== 'absent' && e !== 'ouvert');
  return (bientot.length ? `<div class="ac-bt"><h2>Bientôt sur Woolib</h2><div class="ac-bt-l">${bientot.map(([s, e]) => `<a class="ac-bt-p" href="${e === 'eteint' ? '#/bientot/' + s[7] : s[6]}" data-tuile="${s[0]}">${icoService(s[3])}<span>${s[4]}</span></a>`).join('')}</div></div>` : ''); };
// 25/12 (retours d'utilisateurs : « utile, mais on ne comprend pas tout ») : des situations de tous les jours, chacune ouvre le bon écran. Une situation dont le service est fermé n'apparaît pas.
function situationsHtml() {
  const terr = territoireActif(), ouvert = k => { const s = SERVICES_WL.find(x => x[0] === k); return s && etatService(s, terr) === 'ouvert'; }, col = ouvert('colis');
  const l = [[ouvert('manger'), '#/manger', 'manger', 'J’ai faim et je ne veux pas sortir.', 'Un repas livré'], [ouvert('course'), '#/bouger', 'taxi', 'Je dois aller quelque part sans voiture.', 'Un taxi ou un VTC'],
    [col, '#/express', 'colis', 'J’ai oublié mes clés chez quelqu’un.', 'Un livreur va les chercher'], [col && TRANSPORT >= 1, '#/transport/nouveau?type=meuble', 'canape', 'J’ai acheté un canapé, il ne rentre pas dans ma voiture.', 'Un transporteur'],
    [col && TRANSPORT >= 2, '#/transport/nouveau?type=vehicule', 'camion', 'Ma voiture est en panne, elle doit aller au garage.', 'Un plateau'], [col && TRANSPORT >= 2, '#/transport/nouveau?type=amenagement', 'outils', 'Je n’arrive pas à monter mon armoire.', 'Un monteur']].filter(x => x[0]);
  return l.length < 2 ? '' : `<h2 id="acSitT">C’est votre cas ?</h2><div class="ac-sit-l">${l.map(([, h, i, t, s]) => `<a href="${h}"><span class="ac-sit-i" aria-hidden="true">${ICO[i]}</span><span><b>« ${t} »</b><small>${s}</small></span>${ICO.droite}</a>`).join('')}</div>`;
}
// l'autre public : ceux qui proposent leurs services. Chaque métier dit ce qu'il apporte ; le détail (commission, papiers) est sur l'écran d'inscription.
function metiersHtml() {
  const tous = PROFILS().slice(1).filter(x => x[3].startsWith('#')), tr = tous.find(x => x[3] === '#/transporteur'), ordre = ['#/chauffeur?livreur=1', '#/chauffeur', '#/candidature', '#/pro/resto/nouveau', '#/pro/boutique/nouveau'];
  const l = [...tr ? [[ICO.camion, 'Je transporte ou je déménage', 'Meubles, matériel, déménagements : vous répondez par un devis.', '#/transporteur?service=demenagement', tr[4]],
    ...TRANSPORT >= 2 ? [[ICO.outils, 'Je monte et j’installe', 'Meubles, cuisines, TV au mur. Pas besoin de licence de transport.', '#/transporteur?service=amenagement', tr[4]], [ICO.taxi, 'Je déplace des véhicules', 'Sur plateau, ou comme convoyeur au volant.', '#/transporteur?service=vehicule', tr[4]]] : []] : [],
    ...tous.filter(x => x !== tr).sort((a, b) => ordre.indexOf(a[3]) - ordre.indexOf(b[3]))];
  return `<p class="ac-m-intro">${CATALOGUE ? 'Vous candidatez, nous vous répondons. Vous restez indépendant et vous êtes payé à la course ou à la livraison : vous voyez le montant avant d’accepter.' : 'L’inscription est gratuite, le client vous paie directement, et Woolib prend une commission seulement sur ce qui est fait.'}</p>${cartesProfils(l)}
    <section class="ac-bloc ac-com"><h2>Comment ça marche pour vous</h2><ol><li><b>${CATALOGUE ? 'Vous candidatez' : 'Vous vous inscrivez'}</b><span>Votre activité, votre SIRET, votre zone. Cinq minutes.</span></li><li><b>${CATALOGUE ? 'Nous choisissons et nous vérifions' : 'Nous vérifions'}</b><span>Vous recevez une notification dès que votre compte est ouvert.</span></li>
      <li><b>Les demandes arrivent sur votre téléphone</b><span>Vous acceptez celles qui vous conviennent${CATALOGUE ? '. Chacune est payée' : ', vous êtes payé par le client'}.</span></li></ol></section>
    <p class="ac-m-plus"><a href="#/pros">Voir tous les métiers et les commissions</a></p>`;
}

// feuille « Livrer à » : mes adresses enregistrées, ma position, le territoire
async function feuilleLivrer() {
  const d = document.createElement('dialog'); d.className = 'feuille'; d.setAttribute('aria-labelledby', 'tLivrer');
  let locaux = []; try { locaux = JSON.parse(localStorage.getItem('kvAdresses')) || []; } catch (e) { /* stockage indisponible */ }
  d.innerHTML = `<h2 id="tLivrer">Livrer à</h2><div class="choix-l" id="acAdrs"><span class="sq sq-l" aria-hidden="true"></span></div>
    <p class="petit muted" id="acAdrNote" style="margin:10px 0 0"></p><button type="button" class="btn btn-plein" data-fermer style="margin-top:14px">Fermer</button>`;
  document.body.append(d); d.showModal();
  let liste = [];
  const dessiner = () => {
    const cur = lireLivrerA();
    if ($('#acAdrs')) $('#acAdrs').innerHTML = `<button type="button" data-ma-position>${ICO.localiser}<span><b>Ma position</b><small class="muted">Utiliser l’endroit où je suis</small></span></button>`
      + liste.map((a, i) => `<button type="button" data-adr="${i}" aria-pressed="${!!cur && cur.titre === a.titre && cur.texte === courtAdr(a.adresse || a.nom)}"><span class="adr-i" aria-hidden="true">${esc(a.icone || '⭐')}</span><span><b>${esc(a.titre)}</b><small class="muted">${esc(courtAdr(a.adresse || a.nom))}</small></span></button>`).join('')
      + `<button type="button" data-territoire>${ICO.pin}<span><b>Changer de territoire</b><small class="muted">Actuellement : ${esc(territoireActif())}</small></span></button>`;
    $('#acAdrNote').innerHTML = moi ? '<a href="#/compte/adresses">Gérer mes adresses</a>' : '<a href="#/connexion?retour=%23%2F">Connectez-vous</a> pour retrouver vos adresses sur tous vos appareils.';
  };
  liste = moi ? (await q(sb.from('adresses').select('*').order('created_at')).catch(() => null)) || locaux : locaux;
  if (!d.isConnected) return;
  dessiner();
  d.addEventListener('click', e => {
    if (e.target === d || e.target.closest('[data-fermer]')) return d.close();
    if (e.target.closest('[data-territoire]')) { d.close(); return choisirTerritoire(); }
    const a = e.target.closest('[data-adr]');
    if (a) { const x = liste[+a.dataset.adr]; ecrireLivrerA({ terr: territoireActif(), titre: x.titre, texte: courtAdr(x.adresse || x.nom) }); d.close(); majLivrer(); toast(`Livrer à : ${x.titre}`); return; }
    if (e.target.closest('[data-ma-position]')) {
      if (!navigator.geolocation) return toast('Position indisponible sur cet appareil.', true);
      const b = e.target.closest('[data-ma-position]'); b.disabled = true;
      navigator.geolocation.getCurrentPosition(async p => {
        const t = await adresseDe(p.coords.latitude, p.coords.longitude);
        ecrireLivrerA({ terr: territoireActif(), titre: 'Ma position', texte: t ? courtAdr(t) : 'Ma position' }); d.close(); majLivrer(); toast('Livrer à : ma position');
      }, () => { b.disabled = false; toast('Impossible de vous localiser : autorisez la position ou choisissez une adresse.', true); }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 });
    }
  });
  d.addEventListener('close', () => d.remove());
}
function majLivrer() { const x = lireLivrerA(), b = $('#acLivrer b'); if (b) b.textContent = x ? (x.titre === 'Ma position' ? x.texte : `${x.titre} · ${x.texte}`) : territoireActif(); }

// carrousel « À la une » : de vrais restaurants ouverts, avec leur photo (jamais une offre inventée) ; rien à montrer = le bloc disparaît
async function blocUne(terr, dep) {
  const l = await q(sb.from('restaurants').select('*').in('statut', ['publie', 'pause']).eq('territoire', terr).order('ouvert', { ascending: false }).order('created_at', { ascending: false }).limit(40)).catch(() => []);
  await dep; if (CATALOGUE) return uneCatalogue(l.filter(x => x.statut === 'publie' && etatOuverture(x).ouvert));
  const z = $('#acUne'); if (!z) return;
  const vedettes = l.filter(x => !estBoutique(x) && x.photo && etatOuverture(x).ouvert).slice(0, 6);
  if (!vedettes.length) return z.remove();
  z.removeAttribute('aria-busy');
  z.innerHTML = `<div class="ac-t"><h2>À la une</h2></div>
    <div class="ac-piste" id="acPiste" tabindex="0" role="group" aria-roledescription="carrousel" aria-label="À la une">${vedettes.map((x, i) => { const k = UIF.cuisine(x.cuisine);
      return `<a class="ac-slide carte-photo" href="#/resto/${x.id}" aria-label="${i + 1} sur ${vedettes.length} : ${esc(x.nom)}"><span class="cp-img ph-w t-food" data-ic="${k}">${UIF.img(x.photo, k, 640, 360, i === 0)}</span>
        <span class="cp-txt"><em>Ouvert maintenant</em><b>${esc(x.nom)}</b><small>${esc(CUISINES[x.cuisine]?.[1] || '')} · ${x.delai_min} min${x.livraison ? ` · livraison ${Number(x.frais_livraison) ? eur(x.frais_livraison) : 'offerte'}` : ' · à emporter'}</small></span></a>`; }).join('')}</div>
    <div class="ac-points" id="acPoints">${vedettes.map((x, i) => `<button type="button" data-point="${i}" aria-label="Aller à ${esc(x.nom)}" ${i ? '' : 'aria-current="true"'}></button>`).join('')}</div>`;
  const piste = $('#acPiste'), points = [...z.querySelectorAll('[data-point]')];
  const pas = () => { const s = piste.children[1] || piste.children[0]; return s ? s.getBoundingClientRect().left - piste.children[0].getBoundingClientRect().left || s.offsetWidth : 1; };
  if (piste.scrollWidth <= piste.clientWidth + 4) $('#acPoints').hidden = true;   // tout tient à l'écran (ordinateur) : pas de points
  let t = 0;
  piste.addEventListener('scroll', () => { cancelAnimationFrame(t); t = requestAnimationFrame(() => {
    const i = Math.min(points.length - 1, Math.max(0, Math.round(piste.scrollLeft / pas())));
    points.forEach((p, j) => { if (j === i) p.setAttribute('aria-current', 'true'); else p.removeAttribute('aria-current'); });
  }); }, { passive: true });
}

// catalogue unique : des articles disponibles maintenant, avec leur photo, jamais des établissements
async function uneCatalogue(ouverts) {
  const l = !ouverts.length || !modOn('maison') ? [] : (await q(sb.from('plats').select('*').in('restaurant_id', ouverts.map(r => r.id)).eq('dispo', true).not('photo', 'is', null).order('ordre').limit(60)).catch(() => [])).filter(p => p.stock !== 0 && !p.majeur).slice(0, 8);
  const z = $('#acUne'); if (!z) return; if (!l.length) return z.remove();
  z.removeAttribute('aria-busy'); const r = id => ouverts.find(x => x.id === id);
  z.innerHTML = `<div class="ac-t"><h2>À commander maintenant</h2><a href="#/manger">Tout le catalogue</a></div><div class="defile plats-defile">${l.map(p => { const k = UIF.rayon(p.categorie); return `<a class="plat-c" href="#/resto/${p.restaurant_id}?plat=${p.id}"><div class="art-img t-food" data-ic="${k}">${UIF.img(p.photo, k, 340, 255)}</div><b>${esc(p.nom)}</b><small>Préparé par ${esc(r(p.restaurant_id)?.nom || '')}</small><span class="art-bas"><span class="prix">${eur(p.prix)}</span></span></a>`; }).join('')}</div>`;
}

// « Commander à nouveau » : les dernières commandes réellement livrées, un restaurant par carte
async function blocEncore(dep) {
  const l = await q(sb.from('commandes').select('id, restaurant_id, total, restaurants(nom, genre, photo), commande_lignes(nom, quantite)').eq('client_id', moi.id).in('statut', ['livree', 'retiree']).order('created_at', { ascending: false }).limit(12)).catch(() => []);
  await dep;
  const z = $('#acEncore'); if (!z) return;
  const vus = new Set(), choix = l.filter(c => c.restaurants && !vus.has(c.restaurant_id) && vus.add(c.restaurant_id)).slice(0, 3);
  if (!choix.length) return z.remove();
  z.removeAttribute('aria-busy');
  z.innerHTML = `<div class="ac-t"><h2>Commander à nouveau</h2><a href="#/activite">Tout voir</a></div><div class="ac-encores">${choix.map(c => { const k = UIF.cuisine(c.restaurants.cuisine);
    return `<div class="ac-encore"><span class="ac-e-img ph-w t-food" data-ic="${k}">${UIF.img(c.restaurants.photo, k, 128, 128)}</span>
      <span class="ac-e-t"><b>${CATALOGUE ? 'Votre dernière commande' : esc(c.restaurants.nom)}</b><small>${esc(c.commande_lignes.slice(0, 2).map(x => (x.quantite > 1 ? x.quantite + ' × ' : '') + x.nom).join(', '))} · ${eur(c.total)}</small></span>
      <button type="button" class="btn btn-p btn-s" data-encore="${c.id}" data-resto="${c.restaurant_id}">Recommander</button></div>`; }).join('')}</div>`;
}

APP.pages[''] = async () => {
  const terr = territoireActif(), prenom = profil?.prenom, pro = param().pour === 'pro', signature = tuilesHtml(false);   // signature : si le registre change les tuiles (Bientôt, boutiques), elles sont redessinées sans rejouer l'animation
  vue(`<div class="wrap ac"><h1 class="sr-seul">Accueil</h1>
    <header class="ac-haut"><button type="button" class="ac-livrer" id="acLivrer" data-livrer aria-haspopup="dialog" aria-label="Livrer à, changer l’adresse ou le territoire"><span class="ac-pin" aria-hidden="true">${ICO.pin}</span>
        <span class="ac-livrer-t"><small>Livrer à</small><b>${esc(terr)}</b></span><span class="ac-bas" aria-hidden="true">${ICO.bas}</span></button>
      ${moi ? `<a class="ac-cloche" href="#/activite" aria-label="Activité : mes commandes, trajets et colis">${ICO.activite}</a><a class="ac-cloche" href="#/notifs" aria-label="${nbNotifs ? `Notifications, ${nbNotifs} nouvelle${nbNotifs > 1 ? 's' : ''}` : 'Notifications'}">${ICO.cloche}${nbNotifs ? `<span class="badge">${nbNotifs}</span>` : ''}</a>`
        : '<a class="btn btn-s btn-sec ac-connexion" href="#/connexion">Connexion</a>'}</header>
    <p class="ac-bonjour" id="acQuestion"><b>${pro ? 'Quel est votre métier' : prenom ? `Bonjour ${esc(prenom)}, de quoi avez-vous besoin` : 'De quoi avez-vous besoin'} ?</b><span ${pro ? 'hidden' : ''}>Manger, se déplacer ou faire transporter : des personnes vérifiées, près de chez vous.</span></p>
    <div class="seg ac-pour" role="group" aria-label="Vous êtes ici pour"><button type="button" data-pour="client" aria-pressed="${!pro}">J’ai besoin d’un service</button><button type="button" data-pour="pro" aria-pressed="${pro}">Je propose mes services</button></div>
    <div id="acPro" ${pro ? '' : 'hidden'}>${pro ? metiersHtml() : ''}</div>
    <div id="acClient" ${pro ? 'hidden' : ''}>
    <a class="ac-rch" href="#/recherche" aria-label="Rechercher : un plat, un trajet, un objet à transporter">${ICO.recherche}<span>Pizza, taxi, canapé, colis…</span></a>
    <div id="enCours"></div>
    <nav class="ac-tuiles" id="acTuiles" aria-label="Les services Woolib">${signature}</nav>
    <section class="ac-bloc ac-sit" id="acSit" aria-labelledby="acSitT">${situationsHtml()}</section>
    ${moi ? '' : `<section class="ac-bloc ac-com" aria-labelledby="acComT"><h2 id="acComT">Comment ça marche</h2><ol>
      <li><b>Choisissez</b><span>Un plat, un trajet ou une livraison, près de chez vous.</span></li>
      <li><b>Voyez le prix avant de valider</b><span>Le montant s’affiche avant que vous confirmiez.</span></li>
      <li><b>Suivez jusqu’au bout</b><span>L’avancement s’affiche en direct. Les cuisines, chauffeurs et livreurs sont vérifiés avant d’être acceptés.</span></li></ol></section>`}
    <section class="ac-bloc" id="acUne" aria-busy="true" aria-label="À la une"><span class="sq ac-sq-t"></span><span class="sq ac-sq-une"></span></section>
    ${moi ? '<section class="ac-bloc" id="acEncore" aria-busy="true" aria-label="Commander à nouveau"><span class="sq ac-sq-t"></span><span class="sq ac-sq-l"></span></section>' : ''}
    <div class="ac-duo ac-bloc"><div id="acAmis"></div><div id="acProche"></div></div>
    <div id="acBientot">${bientotHtml()}</div></div>
    <div class="ac-bloc">${blocInstallation()}</div></div>`);
  majLivrer();
  $('#app').onclick = e => {
    if (e.target.closest('[data-livrer]')) return feuilleLivrer();
    const po = e.target.closest('[data-pour]'); if (po) { const x = po.dataset.pour === 'pro'; document.querySelectorAll('.ac-pour button').forEach(b => b.setAttribute('aria-pressed', String(b === po))); if (x) $('#acPro').innerHTML = metiersHtml(); $('#acQuestion b').textContent = x ? 'Quel est votre métier ?' : 'De quoi avez-vous besoin ?'; $('#acQuestion span').hidden = x; $('#acPro').hidden = !x; $('#acClient').hidden = x; history.replaceState(null, '', x ? '#/?pour=pro' : '#/'); return; }
    const p = e.target.closest('[data-point]'); if (p) { const s = $('#acPiste')?.children[+p.dataset.point]; s?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', inline: 'start', block: 'nearest' }); return; }
    if (e.target.closest('[data-proche]')) { try { sessionStorage.setItem('wl-pour-proche', '1'); } catch (x) { /* stockage indisponible */ } terrPrefere('Martinique'); return; }   // le lien #/manger s'ouvre ensuite : « C'est pour un proche » est pré-coché (food.js)
    const b = e.target.closest('[data-encore]'); if (b) chargerScript(MOD_FOOD).then(() => recommander(b.dataset.encore, b.dataset.resto)).catch(err => toast(erreur(err), true));
  };
  // après le premier affichage : le réglage du lancement (tuiles « Bientôt »), puis les blocs de données
  const dep = chargerScript(MOD_FOOD);   // aides de Food (ouverture, photos, cuisines) : une seule fois, partagées par les deux blocs
  dep.catch(() => { $('#acUne')?.remove(); $('#acEncore')?.remove(); });
  chargerRegistre().then(() => {
    const z = $('#acTuiles'); if (z && tuilesHtml(false) !== signature) z.innerHTML = tuilesHtml(true);
    const si = $('#acSit'), bi = $('#acBientot'), pr = $('#acPro'); if (si) { const h = situationsHtml(); if (h) si.innerHTML = h; else si.remove(); } if (bi) bi.innerHTML = bientotHtml(); if (pr && !pr.hidden) pr.innerHTML = metiersHtml();
    // 22/12 : « Amis » (cachée tant que amis.sql n'est pas installé)
    const az = $('#acAmis'); if (az && AMIS) az.innerHTML = `<a class="ac-proche ac-amis" href="#/amis"><span class="ac-proche-i" aria-hidden="true">${ICO.gens}</span><span class="ac-proche-t"><b>Vos amis sur la carte</b><small>Voyez où ils sont et parlez-leur comme avec un talkie-walkie.</small></span><span class="ac-proche-f" aria-hidden="true">${ICO.droite}</span></a>`;
    // 04/12 : carte discrète « Pour un proche » (cachée tant que proche.sql n'est pas installé, et si Manger est fermé)
    const pz = $('#acProche'); if (pz && PROCHE && (m => m && etatService(m, 'Martinique') === 'ouvert')(SERVICES_WL.find(s => s[0] === 'manger'))) pz.innerHTML = `<a class="ac-proche" href="#/manger" data-proche><span class="ac-proche-i" aria-hidden="true">${ICO.cadeau}</span><span class="ac-proche-t"><b>Faire livrer un proche en Martinique</b><small>Vous commandez et payez d’où vous êtes, la personne est livrée chez elle.</small></span><span class="ac-proche-f" aria-hidden="true">${ICO.droite}</span></a>`;
  }).catch(() => {});
  blocUne(terr, dep).catch(() => $('#acUne')?.remove());
  if (moi) {
    blocEncore(dep).catch(() => $('#acEncore')?.remove());
    // en cours : on regarde d'abord s'il y a quelque chose (les statuts des trois univers ne sont chargés que si oui)
    Promise.all([q(sb.from('commandes').select('id').eq('client_id', moi.id).in('statut', ['envoyee', 'acceptee', 'en_preparation', 'prete', 'en_livraison']).limit(1)).catch(() => []),
      q(sb.from('courses').select('id').eq('client_id', moi.id).in('statut', ['demande', 'acceptee', 'en_route', 'arrivee', 'a_bord']).limit(1)).catch(() => [])])
      .then(async ([a, c]) => { if (a.length || c.length) { await chargerScript(MOD_TOUT); await afficherEnCours(); } }).catch(() => {});
  }
};
})();
