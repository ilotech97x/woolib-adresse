/* Woolib Move : VTC, taxis, transferts (chauffeurs professionnels vérifiés) et espace des livreurs. APP et registre : app.js ; base commune : commun/base.js.
   Prix estimé, attribution des courses et étapes contrôlés par la base (move.sql). Paiement direct au chauffeur. */
'use strict';
const CATS = { eco: ['🚗', 'Éco', '4 places'], berline: ['🚘', 'Berline', '4 places, confort'], van: ['🚐', 'Van', '5 à 8 places'], pmr: ['♿', 'Accessible', 'fauteuil roulant'] };
const ETAPES_C = [['demande', '🔎', 'Recherche'], ['acceptee', '👍', 'Acceptée'], ['en_route', '🚗', 'En route'], ['arrivee', '📍', 'Arrivé'], ['a_bord', '🛣️', 'À bord'], ['terminee', '🏁', 'Terminée']];
const ST_COURSE = { demande: ['att', 'Recherche'], acceptee: ['ok', 'Acceptée'], en_route: ['ok', 'En route'], arrivee: ['ok', 'Chauffeur arrivé'], a_bord: ['ok', 'À bord'],
  terminee: ['gris', 'Terminée'], annulee: ['ko', 'Annulée'], expiree: ['gris', 'Expirée'] };
const ST_CH = { demande: ['att', 'En vérification'], valide: ['ok', 'Validé'], refuse: ['ko', 'Refusé'], suspendu: ['ko', 'Suspendu'] };
const ACTIVES = ['acceptee', 'en_route', 'arrivee', 'a_bord'];
// lien vers le GPS de Woolib (gps.js, chargé à la demande) pour aller à un point
const lienGps = (lat, lng, nom) => lat == null ? '' : `#/gps?${new URLSearchParams({ lat, lng, nom: nom || '', retour: location.hash })}`;
// raccourcis aéroports (coordonnées de l'aérogare)
const AEROPORTS = { Martinique: ['Aéroport Aimé Césaire, Le Lamentin', 14.591, -60.9966], Guadeloupe: ['Aéroport Pôle Caraïbes, Les Abymes', 16.2653, -61.5272],
  Guyane: ['Aéroport Félix Éboué, Matoury', 4.8198, -52.3604], 'Saint-Martin': ['Aéroport de Grand-Case', 18.1006, -63.0475], 'Saint-Barthélemy': ['Aéroport Rémy de Haenen, Saint-Jean', 17.9044, -62.8436],
  'La Réunion': ['Aéroport Roland Garros, Sainte-Marie', -20.8871, 55.5103], Mayotte: ['Aéroport de Dzaoudzi-Pamandzi', -12.8047, 45.2811] };
// minuterie et suiviGps : déclarés dans app.js pour rester accessibles avant le chargement différé (quitter() les arrête)



// ---------------------------------------------------------------- Bouger : un seul formulaire, un formulaire Taxi/VTC (AUDIT partie 2.4)
// Taxi et VTC passent par le moteur de courses actuel (move.sql). 03/12 : covoiturage et stop retirés de l'interface (aucun bénéfice possible) ; la base reste telle quelle.
declarerUnivers('move', { routes: /^#\/(bouger|move|woulib|course|courses|chauffeur|livreur|covoiturage|livraison|partage|admin\/woulib|gps)\b/, zone: 'move', accueil: '#/bouger', appel: 'Réserver un trajet' });
// alertes route (mêmes types que le GPS, gps.js) : montrées sur la carte de Trajets
const ALERTES_ROUTE = { accident: ['💥', 'Accident'], bouchon: ['🚗', 'Bouchon'], travaux: ['🚧', 'Travaux'], danger: ['⚠️', 'Danger sur la route'],
  inondation: ['🌊', 'Route inondée'], eboulement: ['🪨', 'Éboulement'], route_coupee: ['⛔', 'Route coupée'] };
// les deux côtés d'un service : celui qui demande et celui qui réalise (chauffeur, livreur)
const roles = (actif, liens) => `<div class="seg roles" role="group" aria-label="Je suis">${liens.map(([h, t], i) => `<a href="${h}" ${i === actif ? 'aria-current="page"' : ''}>${t}</a>`).join('')}</div>`;
// 03/12 : covoiturage et stop retirés de l'interface (aucun bénéfice possible) : il ne reste que Taxi/VTC, donc plus de sélecteur de mode.
// lieux enregistrés : dans le compte (commun/adresses.sql) quand la base les accepte, sinon sur cet appareil comme avant
const lieuxLocaux = () => { try { return JSON.parse(localStorage.getItem('kvAdresses')) || []; } catch (e) { return []; } };
const ecrireLieuxLocaux = l => { try { localStorage.setItem('kvAdresses', JSON.stringify(l.slice(0, 8))); } catch (e) { /* stockage indisponible */ } };
const lieuxDuCompte = () => moi ? q(sb.from('adresses').select('*').order('created_at')).then(l => l.map(a => ({ id: a.id, titre: a.titre, icone: a.icone, nom: a.adresse, lat: a.lat, lng: a.lng, terr: a.territoire })), () => null) : Promise.resolve(null);
const iconeLieu = t => /maison|chez/i.test(t) ? '🏠' : /travail|bureau|boulot/i.test(t) ? '💼' : '⭐';

// panneau du bas à trois hauteurs (replié, moitié, plein) : se glisse du doigt, se règle d'un toucher ou au clavier sur la poignée.
// Ne touche qu'à la hauteur (jamais de transform : la carte et le GPS en dépendent) ; sur ordinateur le panneau reste dans la page.
// téléphone : le panneau du bas couvre une partie de la carte ; le point visé se place au milieu de ce qui reste visible
function centrerCarte(carte, centre, zoom, volet) {
  carte.setView(centre, zoom, { animate: false });
  if (volet && matchMedia('(max-width:1023px)').matches) carte.panBy([0, Math.round((volet.offsetHeight - ($('.depl')?.offsetHeight || 0)) / 2)], { animate: false });
}
const HAUTEURS_F = { bas: 168, mi: .4, haut: .84 };   // en pixels pour « bas », en part de la carte pour les autres (mêmes valeurs dans ui-course.css)
function glisserFeuille(el, entete, zone, depart = 'mi') {
  const mobile = () => matchMedia('(max-width:1023px)').matches, ordre = ['bas', 'mi', 'haut'];
  const px = k => k === 'bas' ? HAUTEURS_F.bas : Math.round(zone.getBoundingClientRect().height * HAUTEURS_F[k]);
  const vers = (k, seulementMonter) => {
    if (!el.isConnected || !mobile()) return;
    if (seulementMonter && ordre.indexOf(el.dataset.h) >= ordre.indexOf(k)) return;
    el.dataset.h = k; el.style.height = ''; el.querySelector('.poignee')?.setAttribute('aria-expanded', k !== 'bas');
  };
  el.dataset.h = depart;
  let y0 = 0, h0 = 0, bouge = 0, actif = false;
  entete.addEventListener('pointerdown', ev => { if (!mobile() || ev.target.closest('.pastille')) return; actif = true; bouge = 0; y0 = ev.clientY; h0 = el.getBoundingClientRect().height; entete.setPointerCapture?.(ev.pointerId); });
  entete.addEventListener('pointermove', ev => {
    if (!actif) return; const dy = ev.clientY - y0; bouge = Math.max(bouge, Math.abs(dy)); if (bouge < 6) return;
    el.classList.add('glisse'); el.style.height = Math.max(px('bas'), Math.min(px('haut'), h0 - dy)) + 'px';
  });
  const fin = ev => {
    if (!actif) return; actif = false; el.classList.remove('glisse');
    if (bouge < 6) { if (ev.type === 'pointerup') vers(ordre[(ordre.indexOf(el.dataset.h) + 1) % 3]); return; }   // simple toucher : hauteur suivante
    const h = el.getBoundingClientRect().height, dir = y0 - ev.clientY;   // dir > 0 : vers le haut
    const prochain = ordre.map(k => [k, Math.abs(px(k) - (h + dir * .6))]).sort((a, b) => a[1] - b[1])[0][0]; vers(prochain);
  };
  entete.addEventListener('pointerup', fin); entete.addEventListener('pointercancel', fin);
  el.querySelector('.poignee')?.addEventListener('click', ev => { if (ev.detail === 0) vers(ordre[(ordre.indexOf(el.dataset.h) + 1) % 3]); });   // clavier : Entrée ou Espace
  return { vers };
}

APP.pages.bouger = async () => {
  await chargerRegistre(); if (!modOn('mobility')) return pageBientot('mobility'); if (!universOuvert('move')) return universFerme('move');   // modOn : mode lancement (lancement.sql)
  let terr = territoireActif();
  const p = param(), pts = { depart: null, arrivee: null };
  let cat = 'eco', carte = null, calques = null, L = null, estim = {}, dispo = null, nbPass = 1, quand = '', lieux = [], auCompte = false;
  const telConnu = !!contact?.telephone;
  const champ = k => `<div class="pt-l ${k === 'depart' ? 'p-dep' : 'p-arr'}"><span class="pt-m ${k === 'depart' ? 'm-dep' : 'm-arr'}" aria-hidden="true"></span><label for="${k}"><span>${k === 'depart' ? 'Départ' : 'Destination'}</span>
      <input id="${k}" placeholder="${k === 'depart' ? 'Adresse, lieu, hôtel…' : 'Où allez-vous ?'}" autocomplete="off" maxlength="200" enterkeyhint="search"></label>
      <button type="button" class="btn-icone" data-chercher="${k}" aria-label="Chercher ${k === 'depart' ? 'le départ' : 'la destination'}">${ICO.recherche}</button></div>
    <div id="res-${k}" class="sugg" aria-live="polite"></div>`;
  vue(`<div class="wrap page-bouger page-trajet"><h1>Se déplacer</h1>${barreDeplacer('trajet')}
    <div class="bouger-g"><div class="bouger-col volet" id="feuille" data-h="mi">
    <div class="feuille-t" id="feuilleT"><button type="button" class="poignee" id="poignee" aria-label="Agrandir ou réduire le panneau"></button>
      <h2 class="sheet-t">Où allez-vous ?</h2>
      <p class="feuille-st"><button type="button" class="pastille" id="infoGps" data-gps="1">${ICO.localiser}<span>Activer ma position</span></button><span class="pastille" id="infoChauf" aria-live="polite" hidden></span></p></div>
    <div class="feuille-corps">
    ${blocInstallation()}<div id="enCours"></div>
    <form class="f trajet-f" id="fRes">
      <div class="trajet-c">${champ('depart')}${champ('arrivee')}</div>
      <div class="puces pt-rac"><button type="button" data-mapos="1">${ICO.localiser}Ma position</button><button type="button" data-aero="arrivee">${ICO.avion}Aéroport</button><span class="favs" data-pour="arrivee"></span></div>
      <div class="opts-t"><div class="seg" role="group" aria-label="Quand"><button type="button" data-quand="" aria-pressed="true">Maintenant</button><button type="button" data-quand="plus" aria-pressed="false">Programmer</button></div>
        <div class="stepper" role="group" aria-label="Passagers"><button type="button" data-pass="-1" aria-label="Un passager de moins">−</button><output id="nbPass" aria-live="polite">1 passager</output><button type="button" data-pass="1" aria-label="Un passager de plus">+</button></div></div>
      <input type="hidden" name="quand" value=""><input type="hidden" name="passagers" value="1"><div id="heure"></div>
      <div class="mode-p" id="mode-taxi">
        <p class="muted petit" id="resume" aria-live="polite">Choisissez le départ et la destination : le prix s’affiche pour chaque catégorie.</p>
        <div class="cats-l" role="radiogroup" aria-label="Catégorie de véhicule">${Object.entries(CATS).map(([k, [, t, d]]) => `<label class="cat-l"><input type="radio" name="cat" value="${k}" ${k === cat ? 'checked' : ''}><span class="cat-ic">${k === 'van' ? ICO.gens : ICO.taxi}</span>
          <span><b>${t}</b><small>${d}<span id="dispo-${k}"></span></small></span><b class="cat-px" id="px-${k}">—</b></label>`).join('')}</div>
        ${telConnu ? '' : `<label>Téléphone <span class="aide">(le chauffeur vous appelle à ce numéro)</span><input name="telephone" type="tel" required pattern="[0-9 +]{6,20}" autocomplete="tel"></label>`}
        <details class="plus-options"><summary>Bagages, message${telConnu ? ', téléphone' : ''}, territoire</summary>
          <label>Bagages<input name="bagages" type="number" min="0" max="10" value="0"></label>
          <label>Un mot pour le chauffeur<input name="note" maxlength="300" placeholder="Siège enfant, n° de vol, portail bleu…"></label>
          ${telConnu ? `<label>Téléphone<input name="telephone" type="tel" required pattern="[0-9 +]{6,20}" value="${esc(contact.telephone)}" autocomplete="tel"></label>` : ''}
          <label>Territoire<select name="territoire" id="terr">${optsTerritoires(terr).replace(/<option[^>]*>Autre pays<\/option>/, '')}</select></label></details>
        ${PROD_V1 ? (h => moi ? h : h.replace('data-carte-info>Vérification de votre carte…', 'data-carte-info data-pret="1">Connectez-vous pour utiliser une carte'))(htmlPaiement('move', terr, {})) : ''}
        <div class="reserver-c"><button class="btn btn-p btn-g btn-plein" id="reserver">Commander</button></div>
        <p class="muted petit" style="margin:0">Prix estimé par Woolib selon la distance, réglé directement au chauffeur (péages, longue attente ou détour en plus). Chauffeurs professionnels vérifiés : carte VTC ou licence de taxi.</p></div>
    </form>
    <div class="liste-g bouger-plus">${[['#/chauffeur', ICO.pro, 'Vous êtes chauffeur ?', 'Espace chauffeur : vos courses et vos gains']]
      .map(([h, i, t, d]) => `<a class="menu-l" href="${h}"><span class="ico-l">${i}</span><div><b>${t}</b><small>${d}</small></div>${ICO.droite}</a>`).join('')}</div>
    </div></div><div class="bouger-carte" id="zoneCarte"><div id="carte" class="carte-move" role="region" aria-label="Carte du trajet"></div><button type="button" class="carte-loc" aria-label="Partir de ma position">${ICO.localiser}</button><p class="carte-legende" id="legendeCarte" aria-live="polite"></p></div></div></div>`);

  const majTotal = () => {
    Object.keys(CATS).forEach(k => {
      $('#px-' + k).textContent = estim[k] ? eur(estim[k].prix) : '—';
      const n = dispo?.[k]; $('#dispo-' + k).textContent = dispo ? ` · ${n ? `${n} disponible${n > 1 ? 's' : ''}` : 'aucun disponible'}` : '';
    });
    const e = estim[cat], n = dispo?.[cat];
    $('#resume').textContent = e ? `${String(e.distance_km).replace('.', ',')} km environ${dispo ? ` · ${n ? `${n} chauffeur${n > 1 ? 's' : ''} disponible${n > 1 ? 's' : ''}` : 'aucun chauffeur disponible pour l’instant : votre demande les attend'}` : ''}`
      : 'Choisissez le départ et la destination : le prix s’affiche pour chaque catégorie.';
    $('#reserver').textContent = quand ? 'Programmer la course' : e ? `Commander · ${eur(e.prix)}` : 'Commander';
  };
  const estimer = async () => {
    estim = {}; majTotal();
    if (!pts.depart || !pts.arrivee) return;
    await Promise.all(Object.keys(CATS).map(async k => {
      try { const r = await q(sb.rpc('estimer_course', { terr, cat: k, dlat: pts.depart.lat, dlng: pts.depart.lng, alat: pts.arrivee.lat, alng: pts.arrivee.lng })); estim[k] = r[0]; }
      catch (err) { if (k === cat) toast(erreur(err), true); }
    }));
    if ($('#resume')) { majTotal(); if (Object.keys(estim).length) feu.vers('haut', true); }   // prix connus : la feuille monte pour montrer les véhicules
  };
  const chargerDispo = async () => { dispo = await q(sb.rpc('chauffeurs_disponibles', { terr })).catch(() => null); if ($('#resume')) majTotal(); };
  // carte : seulement quand elle aide (sur téléphone, dès qu'un point est choisi ; sur ordinateur, à droite)
  const dessinerCarte = () => {
    if (!L) return;
    calques.clearLayers();
    const m = ['depart', 'arrivee'].filter(k => pts[k]).map(k => L.circleMarker([pts[k].lat, pts[k].lng], { radius: 10, color: k === 'depart' ? '#C9401F' : '#3A1408', weight: 4, fillColor: '#fff', fillOpacity: 1 }).bindTooltip(k === 'depart' ? 'Départ' : 'Destination').addTo(calques));
    if (pts.depart && pts.arrivee) { L.polyline([[pts.depart.lat, pts.depart.lng], [pts.arrivee.lat, pts.arrivee.lng]], { color: '#C9401F', weight: 5, dashArray: '8 8' }).addTo(calques); carte.fitBounds(L.featureGroup(m).getBounds().pad(0.3), { paddingBottomRight: [0, matchMedia('(max-width:1023px)').matches ? $('#feuille').offsetHeight : 0] }); }
    else if (m.length) centrerCarte(carte, m[0].getLatLng(), 14, $('#feuille'));
    else { const c = CENTRES[terr] || CENTRES.Martinique; centrerCarte(carte, [c[0], c[1]], c[2], $('#feuille')); }
  };
  afficherEnCours('courses').catch(() => {});
  const feu = glisserFeuille($('#feuille'), $('#feuilleT'), $('#zoneCarte'));   // panneau du bas à trois hauteurs (téléphone)
  let cible = 'arrivee', moiCalque = null, dernierePos = null;   // cible : champ qui reçoit Aéroport et les lieux enregistrés
  const cibler = k => { cible = k; document.querySelectorAll('[data-aero]').forEach(b => { b.dataset.aero = k; }); document.querySelectorAll('.favs').forEach(z => { z.dataset.pour = k; }); majFav(); };
  const precision = a => { const e = $('#infoGps'); if (!e) return; e.classList.add('ok'); e.querySelector('span').textContent = `Précision GPS : ±${Math.max(1, Math.round(a))} m`; };
  const moiSurCarte = () => {   // point bleu et cercle de précision, sans toucher aux autres calques
    if (!L || !carte || !dernierePos) return; moiCalque ||= L.layerGroup().addTo(carte); moiCalque.clearLayers();
    L.circle([dernierePos.lat, dernierePos.lng], { radius: dernierePos.acc, className: 'pos-cercle', weight: 1, interactive: false }).addTo(moiCalque);
    L.marker([dernierePos.lat, dernierePos.lng], { icon: L.divIcon({ className: 'mk', html: '<i class="pos-moi"></i>', iconSize: [18, 18], iconAnchor: [9, 9] }), keyboard: false, interactive: false }).addTo(moiCalque);
  };
  const positionner = () => {
    if (!navigator.geolocation) return toast('Localisation indisponible sur cet appareil.', true);
    const g = $('#infoGps span'); if (g) g.textContent = 'Localisation…';   // dans la pastille : aucune bulle ne recouvre la carte
    navigator.geolocation.getCurrentPosition(pos => { dernierePos = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: pos.coords.accuracy || 50 }; precision(dernierePos.acc); moiSurCarte(); choisir('depart', { nom: 'Ma position', lat: dernierePos.lat, lng: dernierePos.lng }); },
      () => { if (g) g.textContent = 'Activer ma position'; toast('Autorisez la localisation ou écrivez l’adresse.', true); }, { enableHighAccuracy: true, timeout: 12000 });
  };
  const montrerNb = n => { const e = $('#infoChauf'); if (!e) return; e.hidden = n == null; if (n != null) e.textContent = n ? `${n} chauffeur${n > 1 ? 's' : ''} autour de vous` : 'Aucun chauffeur en ligne : programmez votre trajet'; };
  const montrerCarte = () => { const z = $('#zoneCarte'); if (z && !z.classList.contains('vue')) { z.classList.add('vue'); setTimeout(() => carte?.invalidateSize(), 60); } };
  const majFav = () => document.querySelectorAll('.favs').forEach(z => {
    z.innerHTML = lieux.map((f, i) => [f, i]).filter(([f]) => !f.terr || f.terr === terr).map(([f, i]) => `<button type="button" data-fav="${i}" data-pour="${z.dataset.pour}">${esc(f.icone)} ${esc(f.titre)}</button>`).join('')
      + (moi && z.dataset.pour === 'arrivee' ? [['🏠', 'domicile', /maison|chez|domicile/i], ['💼', 'travail', /travail|bureau|boulot/i]].filter(([, , re]) => !lieux.some(f => re.test(f.titre)))
        .map(([i, t]) => `<a class="fav-ajout" href="#/compte/adresses">${i} Ajouter ${t}</a>`).join('') : '');
  });
  const choisir = (k, pt) => {
    pts[k] = pt; $('#' + k).value = pt.nom.split(',').slice(0, 3).join(',');
    $('#res-' + k).innerHTML = `<button type="button" class="lien petit" data-enreg="${k}">Enregistrer ce lieu</button>`;
    montrerCarte(); dessinerCarte(); estimer();
  };
  const chercher = async k => {
    const t = $('#' + k).value.trim(); if (t.length < 3) return toast('Écrivez au moins 3 lettres.', true);
    $('#res-' + k).textContent = 'Recherche…';
    try {
      const l = await geocoder(t, terr);
      $('#res-' + k).innerHTML = l.length ? `<div class="liste-g">${l.map((x, i) => `<button type="button" class="sugg-l" data-res="${k}" data-i="${i}">${ICO.pin}<span>${esc(x.nom)}</span></button>`).join('')}</div>` : 'Aucun lieu trouvé : précisez la ville.';
      $('#res-' + k).onclick = ev => { const b = ev.target.closest('[data-res]'); if (b) choisir(k, l[b.dataset.i]); };
    } catch (err) { $('#res-' + k).textContent = 'Recherche indisponible, réessayez.'; }
  };
  ['depart', 'arrivee'].forEach(k => $('#' + k).addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); chercher(k); } }));
  $('#fRes').addEventListener('change', ev => { if (ev.target.name === 'cat') { cat = ev.target.value; majTotal(); } });
  $('#zoneCarte').addEventListener('click', ev => { if (ev.target.closest('.carte-loc')) positionner(); });   // bouton rond posé sur la carte
  $('#feuilleT').addEventListener('click', ev => { if (ev.target.closest('[data-gps]')) positionner(); });
  ['depart', 'arrivee'].forEach(k => $('#' + k).addEventListener('focus', () => { cibler(k); feu.vers('mi'); }));   // le clavier ouvre le panneau au moins à moitié
  $('#fRes').addEventListener('click', async ev => {
    const t = ev.target, c = t.closest('[data-chercher]'), a = t.closest('[data-aero]'), g = t.closest('[data-mapos]'), qd = t.closest('[data-quand]'), ps = t.closest('[data-pass]');
    if (c) chercher(c.dataset.chercher);
    if (qd) {
      quand = qd.dataset.quand; $('#fRes').quand.value = quand; document.querySelectorAll('[data-quand]').forEach(b => b.setAttribute('aria-pressed', b === qd));
      $('#heure').innerHTML = quand ? `<label>Date et heure <span class="aide">(heure de ${esc(terr)})</span><input name="heure" type="datetime-local" required min="${utcVersLocal(new Date().toISOString(), fuseauDe(terr))}"></label>` : '';
      majTotal();
    }
    if (ps) { nbPass = Math.max(1, Math.min(8, nbPass + Number(ps.dataset.pass))); $('#fRes').passagers.value = nbPass; $('#nbPass').textContent = `${nbPass} passager${nbPass > 1 ? 's' : ''}`; }
    if (a) { const x = AEROPORTS[terr]; if (!x) return toast('Pas d’aéroport enregistré pour ce territoire.', true); choisir(a.dataset.aero, { nom: x[0], lat: x[1], lng: x[2] }); }
    if (g) positionner();
    const fv = t.closest('[data-fav]'), en = t.closest('[data-enreg]');
    if (fv) { const f = lieux[fv.dataset.fav]; if (f) choisir(fv.dataset.pour, { nom: f.nom, lat: f.lat, lng: f.lng }); }
    if (en) {
      const pt = pts[en.dataset.enreg]; if (!pt) return;
      const titre = (prompt('Nom de ce lieu (ex. Maison, Travail, Maman) :', '') || '').trim().slice(0, 20); if (!titre) return;
      const icone = iconeLieu(titre);
      // « Ma position » s'enregistre sous sa vraie adresse (sinon sous ses coordonnées)
      if (pt.nom === 'Ma position') pt.nom = (await adresseDe(pt.lat, pt.lng)) || `Position ${pt.lat.toFixed(4)}, ${pt.lng.toFixed(4)}`;
      if (auCompte) {
        const v = { titre, icone, adresse: pt.nom.slice(0, 300), lat: pt.lat, lng: pt.lng, territoire: terr }, deja = lieux.find(x => x.titre.toLowerCase() === titre.toLowerCase());
        try { await q(deja ? sb.from('adresses').update(v).eq('id', deja.id) : sb.from('adresses').insert(v)); lieux = await lieuxDuCompte() || lieux; toast('Lieu enregistré dans votre compte.'); }
        catch (err) { return toast(erreur(err).replace(/^[A-Z_]{4,}\s+/, ''), true); }
      } else { ecrireLieuxLocaux([{ titre, icone, nom: pt.nom, lat: pt.lat, lng: pt.lng, terr }, ...lieuxLocaux().filter(x => x.titre !== titre)]); lieux = lieuxLocaux(); toast('Lieu enregistré sur cet appareil.'); }
      majFav();
    }
  });
  $('#terr').addEventListener('change', e => {
    terr = e.target.value; terrPrefere(terr); APP.apresNav?.(); pts.depart = pts.arrivee = null; $('#depart').value = $('#arrivee').value = '';
    dessinerCarte(); estimer(); majFav(); chargerDispo();
  });
  $('#fRes').addEventListener('submit', async ev => {
    ev.preventDefault();
    if (!exigeCompte()) return;
    if (!pts.depart || !pts.arrivee) return toast('Choisissez le départ et la destination (bouton loupe).', true);
    const d = Object.fromEntries(new FormData(ev.target)), b = $('#reserver'); b.disabled = true; b.setAttribute('aria-busy', 'true');
    try {
      const c = await q(sb.rpc('demander_course', { terr, cat, depart: $('#depart').value.trim().slice(0, 200), dlat: pts.depart.lat, dlng: pts.depart.lng, arrivee: $('#arrivee').value.trim().slice(0, 200), alat: pts.arrivee.lat, alng: pts.arrivee.lng,
        nb_passagers: nbPass, nb_bagages: +d.bagages || 0, telephone_cl: (d.telephone || '').trim(), heure_souhaitee: d.heure ? localVersUTC(d.heure, fuseauDe(terr)) : null, note_cl: d.note || null }));
      let enLigne = false; if (PROD_V1) { try { enLigne = await appliquerPaiement('course', c.id, d); } catch (err) { toast(erreur(err), true); } }
      if (enLigne) return;
      toast('Demande envoyée aux chauffeurs. Vous serez prévenu dès qu’un chauffeur accepte.'); aller('#/course/' + c.id);
    } catch (err) { toast(erreur(err), true); b.disabled = false; b.removeAttribute('aria-busy'); }
  });
  // destination tapée dans la recherche (#/bouger?vers=…) ou sur l'ancien accueil
  let dest = p.vers || null; try { dest = dest || sessionStorage.getItem('wlDest'); sessionStorage.removeItem('wlDest'); } catch (e) { /* facultatif */ }
  if (dest) { $('#arrivee').value = dest; chercher('arrivee'); }
  const pCarte = chargerCarte(); pCarte.catch(() => {});   // la bibliothèque de carte se télécharge pendant les requêtes
  const [lc] = await Promise.all([lieuxDuCompte(), chargerDispo()]);
  auCompte = !!lc; lieux = lc || lieuxLocaux(); if ($('#fRes')) majFav();
  navigator.permissions?.query({ name: 'geolocation' }).then(r => { if (r.state === 'granted' && !pts.depart && $('#fRes')) positionner(); }).catch(() => {});   // position déjà autorisée : départ rempli tout seul
  try {
    L = await pCarte; if (!$('#carte')) return;
    const c = CENTRES[terr] || CENTRES.Martinique; carte = fondCarte(L, $('#carte'), [c[0], c[1]], c[2]); calques = L.layerGroup().addTo(carte); dessinerCarte(); moiSurCarte();
    // carte vivante : chauffeurs qui se sont dits disponibles (position arrondie, sans nom) et alertes route, rafraîchies toutes les 30 s
    const vivant = L.layerGroup().addTo(carte), mk = (h, cls, titre) => L.divIcon({ className: 'mk ' + cls, html: `<span title="${esc(titre)}">${h}</span>`, iconSize: [30, 30], iconAnchor: [15, 15] });
    const vivante = async () => {
      let [ch, al] = await Promise.all([q(sb.rpc('chauffeurs_carte', { terr })).catch(() => null), q(sb.rpc('signalements_proches', { plat: c[0], plng: c[1], rayon_km: 80 })).catch(() => [])]);
      if (!$('#legendeCarte')) return;
      let nb = ch ? ch.length : null;
      if (PROD_V1) { ch = null; const lv = await q(sb.from('carte_live').select('role').eq('territoire', terr).in('role', ['vtc', 'taxi']).limit(300)).catch(() => null); nb = lv ? lv.length : null; }   // la carte en direct (production.sql) remplace l'ancienne
      montrerNb(nb);   // nombre réel de chauffeurs en ligne, dans le panneau (rien si la base ne le dit pas)
      vivant.clearLayers();
      (ch || []).forEach(x => L.marker([x.lat, x.lng], { icon: mk('🚕', 'mk-ch', 'Chauffeur disponible'), keyboard: false }).addTo(vivant));
      al.forEach(x => L.marker([x.lat, x.lng], { icon: mk((ALERTES_ROUTE[x.type] || ['⚠️'])[0], 'mk-al', (ALERTES_ROUTE[x.type] || ['', 'Alerte'])[1]), keyboard: false })
        .bindPopup(`<b>${esc((ALERTES_ROUTE[x.type] || ['', 'Alerte'])[1])}</b><br>signalé ${esc(jourHeure(x.created_at))}`).addTo(vivant));
      $('#legendeCarte').innerHTML = al.length ? `<span>⚠️ ${al.length} alerte${al.length > 1 ? 's' : ''} route</span>` : '';   // une pastille seulement quand il y a quelque chose à signaler
    };
    if (PROD_V1) carteLive(L, carte, terr, { roles: ['vtc', 'taxi'] });
    vivante(); clearInterval(minuterie); minuterie = setInterval(() => { if (location.hash.split('?')[0] === '#/bouger' && !document.hidden) vivante().catch(() => {}); }, 30000);
  } catch (e) { if ($('#carte')) $('#carte').innerHTML = '<p class="muted" style="padding:20px">Carte indisponible.</p>'; }
};
// anciennes adresses : #/move et #/woulib mènent à Bouger (sans laisser d'étape dans l'historique)
APP.pages.move = () => rediriger('#/bouger' + (location.hash.includes('?') ? '?' + location.hash.split('?')[1] : ''));

// ---------------------------------------------------------------- suivi d'une course (client et chauffeur)
APP.pages.course = async id => {
  if (!exigeCompte()) return; await chargerRegistre();
  let L = null, carte = null, calques = null, cadre = false, avisFait = null, sos = false;   // sos : panneau d'urgence ouvert (gardé au rafraîchissement)
  const dessiner = async () => {
    const [r] = await q(sb.rpc('detail_course', { cid: id }));
    const c = r.course, ch = r.chauffeur, client = c.client_id === moi.id;
    const fini = ['annulee', 'expiree'].includes(c.statut), pos = ETAPES_C.findIndex(e => e[0] === c.statut);
    if (client && c.statut === 'terminee' && avisFait === null) avisFait = (await q(sb.from('avis_course').select('id').eq('course_id', id))).length > 0;
    if (!$('#carteC')) {
      vue(`<div class="wrap page-course"><div class="fiche fiche-2"><div class="carte-course" id="zoneCarteC"><div id="carteC" role="img" aria-label="Carte de la course"></div>
        <a class="retour-c" href="${client ? '#/activite?f=trajets' : '#/chauffeur'}" aria-label="${client ? 'Mes courses' : 'Espace chauffeur'}">${ICO.retour}</a></div>
        <div class="volet feuille-c" id="feuilleC" data-h="mi"><div class="feuille-t" id="feuilleCT"><button type="button" class="poignee" aria-label="Agrandir ou réduire le panneau"></button></div>
          <div class="feuille-corps"><div id="infos"></div></div></div></div></div>`);
      glisserFeuille($('#feuilleC'), $('#feuilleCT'), $('#zoneCarteC'));
      try { L = await chargerCarte(); carte = fondCarte(L, $('#carteC'), [c.depart_lat, c.depart_lng], 13); calques = L.layerGroup().addTo(carte); } catch (e) { /* carte facultative */ }
    }
    $('#infos').innerHTML = `<div class="panneau"><span class="px">Course ${esc(c.id.slice(0, 6).toUpperCase())}${c.heure ? ' · prévue ' + esc(jourHeure(c.heure)) : ''}</span>
      <h1 style="margin:6px 0;font-size:26px">${esc(c.depart_txt)} → ${esc(c.arrivee_txt)}</h1>
      ${fini ? `<div class="verdict ko"><big>${c.statut === 'annulee' ? '❌' : '⌛'}</big>Course ${c.statut === 'annulee' ? 'annulée' : 'expirée : aucun chauffeur disponible'}</div>`
        : `<div class="quetes" style="margin:12px 0">${ETAPES_C.map((e, i) => `<div class="quete ${i < pos || c.statut === 'terminee' ? 'faite' : i === pos ? 'actuelle' : ''}"><span class="q-coche">${i <= pos ? '✓' : ''}</span><span class="q-ico">${e[1]}</span><span class="q-titre">${e[2]}</span></div>`).join('')}</div>`}
      <div style="font:700 24px var(--titres)">${eur(c.prix_estime)} <span class="muted petit" style="font:600 14px var(--texte)">estimé · ${c.distance_km} km · ${CATS[c.categorie][0]} ${CATS[c.categorie][1]} · ${c.passagers} pers.</span></div>
      ${PROD_V1 ? (client ? `<p class="petit" style="margin:6px 0 0">${esc(libellePaiement(c, 'à bord'))}</p>${boutonPayer('course', c)}` : htmlEncaissement({ id: c.id, statut: c.statut === 'a_bord' ? 'recuperee' : c.statut === 'terminee' ? 'livree' : c.statut, paiement: c.paiement, paiement_statut: c.paiement_statut, a_encaisser: ['especes', 'carte_livreur'].includes(c.paiement) && c.paiement_statut === 'a_encaisser' ? c.prix_estime : 0 }, 'course')) : ''}
      ${c.note ? `<p class="petit">📝 ${esc(c.note)}</p>` : ''}
      ${ch ? `<div class="chauf-c"><span class="chauf-av" aria-hidden="true">${esc((ch.prenom || 'C')[0].toUpperCase())}</span><div><b>${esc(ch.prenom || 'Votre chauffeur')}</b>${ch.note ? ` · ⭐ ${ch.note}` : ''} <span class="tag">${ch.type === 'taxi' ? 'Taxi' : 'VTC'}</span>
        <div class="muted petit">${esc(ch.vehicule)}${ch.couleur ? ' · ' + esc(ch.couleur) : ''}</div></div><span class="plaque">${esc(ch.immatriculation)}</span></div>` : !fini && c.statut === 'demande' ? '<div class="recherche-c" role="status"><span class="radar" aria-hidden="true"><i></i><i></i><i></i><b>🚗</b></span><div><b>Nous cherchons un chauffeur</b><small>Les chauffeurs disponibles près de vous sont prévenus. Vous serez averti dès que l’un d’eux accepte.</small></div></div>' : ''}
      <div class="preuve-bloc" data-preuve="course" data-id="${id}" data-role="${client ? 'client' : 'livreur'}" data-statut="${c.statut}"></div>
      <div class="actions">${!client && c.telephone ? `<a class="btn btn-s btn-wa" href="${wa(c.telephone, 'Bonjour, votre chauffeur Woolib ici.')}" target="_blank" rel="noopener">WhatsApp au client</a><a class="btn btn-s" href="tel:${esc(c.telephone)}">📞 Appeler</a>` : ''}
        ${client && ch?.telephone && ACTIVES.includes(c.statut) ? `<a class="btn btn-s btn-wa" href="${wa(ch.telephone, 'Bonjour, votre client Woolib ici.')}" target="_blank" rel="noopener">WhatsApp au chauffeur</a><a class="btn btn-s" href="tel:${esc(ch.telephone)}">📞 Appeler</a>` : ''}
        ${!client ? boutonsChauffeur(c) : ''}
        ${!client && ACTIVES.includes(c.statut) ? (c.statut === 'a_bord' ? `<a class="btn btn-s btn-j" href="${lienGps(c.arrivee_lat, c.arrivee_lng, c.arrivee_txt)}">🧭 GPS vers l’arrivée</a>` : `<a class="btn btn-s btn-j" href="${lienGps(c.depart_lat, c.depart_lng, c.depart_txt)}">🧭 GPS vers le client</a>`) : ''}
        ${client && ['demande', 'acceptee', 'en_route'].includes(c.statut) ? '<button class="btn btn-s btn-ko" data-av="annulee">Annuler</button>' : ''}
        ${client ? `<a class="btn btn-s" href="#/assistance?sujet=course&id=${id}">Un problème ?</a><button type="button" class="btn btn-s" data-signaler="course" data-id="${id}" data-univers="move" data-nom="ce trajet">🚩 Signaler</button>` : ''}</div>
      ${client && !fini && c.statut !== 'terminee' ? `<div class="actions" style="margin-top:10px"><button class="btn btn-s btn-j" id="partager">📤 Partager mon trajet</button><button class="btn btn-s btn-ko" id="sos">🆘 Urgence</button></div>
        <div id="sosZone">${sos ? panneauSos() : ''}</div>` : ''}</div>
      ${client && c.statut === 'terminee' && !avisFait ? `<form class="f panneau" id="fAvis" style="margin-top:16px"><h2 style="margin:0">Comment s’est passé le trajet ?</h2><label>Note<select name="note">${[5, 4, 3, 2, 1].map(n => `<option value="${n}">${'⭐'.repeat(n)}</option>`).join('')}</select></label>
        <label>Votre avis<textarea name="texte" maxlength="1000" style="min-height:70px"></textarea></label><button class="btn btn-p">Envoyer</button></form>` : ''}`;
    $('#fAvis')?.addEventListener('submit', async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); try { await q(sb.from('avis_course').insert({ course_id: id, note: +d.note, texte: d.texte.trim() })); avisFait = true; toast('Merci !'); dessiner(); } catch (err) { toast(erreur(err), true); } });
    if (L && carte) {
      calques.clearLayers();
      const m = [L.circleMarker([c.depart_lat, c.depart_lng], { radius: 10, color: '#fff', weight: 3, fillColor: '#2BB673', fillOpacity: 1 }).bindTooltip('Départ'),
        L.circleMarker([c.arrivee_lat, c.arrivee_lng], { radius: 10, color: '#fff', weight: 3, fillColor: '#3A1408', fillOpacity: 1 }).bindTooltip('Arrivée')];
      if (c.statut === 'demande') m.push(L.marker([c.depart_lat, c.depart_lng], { icon: L.divIcon({ className: 'mk', html: '<i class="radar-carte"></i>', iconSize: [14, 14], iconAnchor: [7, 7] }), interactive: false, keyboard: false }));
      if (ch?.lat != null) m.push(L.marker([ch.lat, ch.lng], { icon: L.divIcon({ html: '<span style="font-size:30px">🚗</span>', className: '', iconSize: [34, 34], iconAnchor: [17, 17] }) }).bindTooltip('Chauffeur'));
      m.forEach(x => x.addTo(calques));
      if (!cadre) { carte.fitBounds(L.featureGroup(m).getBounds().pad(0.25), { paddingBottomRight: [0, matchMedia('(max-width:1023px)').matches ? Math.round($('#feuilleC').offsetHeight * .8) : 0] }); cadre = true; }
    }
    if (fini || c.statut === 'terminee') { clearInterval(minuterie); minuterie = null; }
  };
  await dessiner();
  const lienPartage = async () => { const j = await q(sb.rpc('partager_course', { cid: id })); return `${location.origin}${location.pathname}#/partage/${j}`; };
  $('#app').onclick = async ev => {
    if (ev.target.id === 'partager') {
      try { const u = await lienPartage(), txt = 'Suis mon trajet Woolib en direct : ' + u;
        if (navigator.share) await navigator.share({ title: 'Mon trajet Woolib', text: txt }).catch(() => {}); else { await navigator.clipboard?.writeText(u).catch(() => {}); window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank', 'noopener'); }
      } catch (err) { toast(erreur(err), true); } return;
    }
    if (ev.target.id === 'sos') {
      sos = true; $('#sosZone').innerHTML = panneauSos(); return;
    }
    const b = ev.target.closest('[data-av]'); if (!b) return;
    if (['annulee', 'demande'].includes(b.dataset.av) && !confirm(b.dataset.av === 'demande' ? 'Vous désister de cette course ?' : 'Annuler la course ?')) return;
    b.disabled = true;
    try { await q(sb.rpc('avancer_course', { cid: id, nouveau: b.dataset.av })); if (b.dataset.av === 'demande') return aller('#/chauffeur'); await dessiner(); } catch (err) { toast(erreur(err), true); b.disabled = false; }
  };
  clearInterval(minuterie); minuterie = setInterval(() => { if (location.hash.startsWith('#/course/') && !document.hidden && !enSaisie()) dessiner().catch(() => {}); }, 8000);
};
const panneauSos = () => `<div class="panneau" style="margin-top:10px;border-color:var(--rouge)"><b>🆘 En cas de danger, appelez les secours :</b><div class="actions" style="margin-top:8px">
  <a class="btn btn-ko" href="tel:17">📞 Police 17</a><a class="btn btn-ko" href="tel:112">📞 Urgence 112</a><a class="btn btn-ko" href="tel:15">📞 SAMU 15</a></div>
  <p class="petit" style="margin:8px 0 0">Envoyez aussi votre trajet en direct à un proche :</p><button class="btn btn-s btn-j" id="partager">📤 Partager mon trajet</button></div>`;
const boutonsChauffeur = c => ({ acceptee: [['en_route', '🚗 Je pars', 'btn-p'], ['demande', 'Me désister', 'btn-ko']], en_route: [['arrivee', '📍 Je suis arrivé', 'btn-p'], ['demande', 'Me désister', 'btn-ko']],
  arrivee: [['a_bord', '🛣️ Client à bord', 'btn-ok'], ['annulee', 'Client absent', 'btn-ko']], a_bord: [['terminee', '🏁 Terminer la course', 'btn-ok']] }[c.statut] || [])
  .map(([s, t, cl]) => `<button class="btn btn-s ${cl}" data-av="${s}">${t}</button>`).join('');

APP.pages.courses = () => rediriger('#/activite?f=trajets');   // les trajets vivent dans l'onglet Activité
// ---------------------------------------------------------------- espace chauffeur
function partagerPosition(actif) {
  if (!actif) { if (suiviGps !== null) { navigator.geolocation.clearWatch(suiviGps); suiviGps = null; } return; }
  if (suiviGps !== null || !navigator.geolocation) return;
  let dernier = 0;
  suiviGps = navigator.geolocation.watchPosition(p => { if (Date.now() - dernier < 15000) return; dernier = Date.now(); sb.rpc('maj_position', { plat: p.coords.latitude, plng: p.coords.longitude }).then(() => {}); },
    () => toast('Autorisez la localisation pour que vos clients vous voient arriver.', true), { enableHighAccuracy: true, maximumAge: 10000 });
}
// le livreur peut tenir sa propre boutique (boissons, apéro, dépannage) : il reçoit les commandes et livre lui-même
async function blocBoutique() {
  await chargerRegistre(); if (!BOUTIQUES || !modOn('commerce')) return '';   // mode lancement : pas de boutiques tierces
  const b = (await q(sb.from('restaurants').select('id, nom, statut, ouvert').eq('owner', moi.id).eq('genre', 'boutique').limit(1)).catch(() => null))?.[0];
  if (b === undefined) return `<a class="appel-boutique" href="#/pro/boutique/nouveau"><span>🛒</span><div><b>Vendez des boissons et du dépannage</b><small>Votre boutique dans Woolib : les clients remplissent leur panier, vous livrez ou ils passent prendre. Vous gérez vos prix et votre stock.</small></div><i>›</i></a>`;
  if (!b) return '';
  const n = b.statut === 'publie' ? (await q(sb.from('commandes').select('id').eq('restaurant_id', b.id).in('statut', ['envoyee', 'acceptee', 'en_preparation', 'prete', 'en_livraison'])).catch(() => [])).length : 0;
  return `<div class="panneau ma-boutique"><div><b>🛒 ${esc(b.nom)}</b> ${tag(ST_RESTO[b.statut])}${b.statut === 'publie' ? ` <span class="petit">${b.ouvert ? '🟢 ouverte' : '⚪ fermée'}</span>` : ''}
    <div class="muted petit">${b.statut === 'publie' ? `${n} commande${n > 1 ? 's' : ''} en cours` : b.statut === 'en_attente' ? 'En vérification : vous serez prévenu dès sa mise en ligne.' : 'Ajoutez vos articles puis envoyez-la en validation.'}</div></div>
    <div class="actions">${b.statut === 'publie' ? `<a class="btn btn-s btn-j" href="#/pro/commandes">🧾 Commandes${n ? ` (${n})` : ''}</a>` : ''}<a class="btn btn-s" href="#/pro/menu/${b.id}">🧺 Articles et stock</a><a class="btn btn-s" href="#/pro">Gérer</a></div></div>`;
}
APP.pages.chauffeur = async sous => {
  if (!moi) return vue(`<section class="hero"><div class="wrap"><div class="press">🧑‍✈️ Chauffeurs et livreurs</div><h1>Des courses et des livraisons, <em>vous gardez l’essentiel</em>.</h1>
    <p>VTC ou taxi avec carte professionnelle, ou livreur à scooter, à vélo ou en voiture : recevez des missions près de vous, acceptez celles qui vous arrangent. Le client vous paie directement ; Woolib prend seulement 10 % (les pourboires restent à 100 % pour vous).</p>
    <div class="actions"><a class="btn btn-p" href="#/inscription?retour=%23%2Fchauffeur">Devenir chauffeur ou livreur</a><a class="btn" href="#/connexion?retour=%23%2Fchauffeur">J’ai déjà un compte</a></div></div></section>`);
  const [ch] = await Promise.all([q(sb.from('chauffeurs').select('*').eq('id', moi.id).maybeSingle()), chargerRegistre()]);
  if (!ch || sous === 'profil') return formChauffeur(ch);
  const livreur = ch.type === 'livreur';
  if (ch.statut !== 'valide') {
    return vue(`<div class="wrap"><div class="carte-f"><h1>Espace ${livreur ? 'livreur' : 'chauffeur'}</h1>${tag(ST_CH[ch.statut])}
      <p>${ch.statut === 'demande' ? `Nous vérifions ${livreur ? 'votre identité, votre statut (SIRET) et votre assurance' : 'votre carte professionnelle et votre véhicule'}. Vous recevrez une notification dès la validation (généralement sous 48 h). Nous pouvons vous demander vos documents sur WhatsApp.` : 'Votre compte n’est pas actif. Contactez-nous sur WhatsApp pour en savoir plus.'}</p>
      <div class="actions"><a class="btn" href="#/chauffeur/profil">Modifier mes informations</a><a class="btn btn-wa" href="${wa(WA, 'Bonjour, à propos de mon compte Woolib.')}" target="_blank" rel="noopener">WhatsApp IloTech</a></div></div></div>`);
  }
  const dessiner = async () => {
    const [moiCh, enCours, dispo, lvDispo, mesLv, gains] = await Promise.all([q(sb.from('chauffeurs').select('disponible, livraisons').eq('id', moi.id).single()),
      livreur ? [] : q(sb.from('courses').select('*').eq('chauffeur_id', moi.id).in('statut', ACTIVES).order('created_at')), livreur ? [] : q(sb.rpc('courses_disponibles')),
      ch.livraisons ? q(sb.rpc('livraisons_disponibles')) : [], ch.livraisons ? q(sb.rpc('mes_livraisons')) : [], q(sb.rpc('mes_gains')).catch(() => null)]);
    const cm = await blocCommission();
    if (typeof blocColisLivreur !== 'function') await chargerScript([DF_EXPRESS]);   // toujours utile : si move.js est déjà chargé par une autre page (course, covoiturage), la route « chauffeur » ne recharge pas ses modules différés
    const colisHtml = await blocColisLivreur(ch), boutiqueHtml = livreur || ch.livraisons ? await blocBoutique() : '';
    const lvActives = mesLv.filter(x => ['acceptee', 'au_restaurant', 'recuperee'].includes(x.statut));
    partagerPosition(moiCh.disponible || enCours.length > 0 || lvActives.length > 0);
    vue(`<div class="wrap page-chauffeur" style="padding-top:22px;max-width:900px"><div class="titre-s"><h1>Espace ${livreur ? 'livreur' : 'chauffeur'}</h1><a class="btn btn-s" href="#/chauffeur/profil">${livreur ? 'Mes infos' : 'Mon véhicule'}</a></div>
      <div class="panneau" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><div><b style="font-size:20px">${moiCh.disponible ? '🟢 Disponible' : '⚪ Hors service'}</b>
        <div class="muted petit">${esc(ch.vehicule)}${ch.immatriculation ? ' · ' + esc(ch.immatriculation) : ''}${livreur ? ' · livreur' : ` · ${CATS[ch.categorie][0]} ${CATS[ch.categorie][1]}`}${ch.livraisons && !livreur ? ' · accepte les livraisons' : ''} · ${esc(ch.territoire)}</div></div>
        <button class="btn ${moiCh.disponible ? 'btn-ko' : 'btn-ok'}" id="dispo">${moiCh.disponible ? 'Passer hors service' : 'Je suis disponible'}</button></div>
      ${await blocPartage()}
      ${boutiqueHtml}${PROD_V1 && ch.livraisons ? `<a class="appel-boutique" href="#/livreur"><span>🛵</span><div><b>Tableau livreur</b><small>Missions à prendre, adresses, paiements à encaisser, gains</small></div><i>›</i></a>` : ''}
      ${gains ? `<div class="grille" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));margin:14px 0">${[['Aujourd’hui', gains.jour], ['7 jours', gains.semaine], ['30 jours', gains.mois]].map(([t, v]) => `<div class="panneau" style="padding:12px;text-align:center"><div class="muted petit">${t}</div><b style="font:700 24px var(--titres)">${eur(v)}</b></div>`).join('')}</div>
        <p class="muted petit" style="margin-top:-6px">${gains.nb_livraisons} livraison(s) et ${gains.nb_courses} course(s) sur 30 jours. Montants indicatifs : frais de livraison et prix estimés des courses.</p>
      ${cm}
        ${gains.a_reverser.length ? `<div class="panneau" style="padding:12px;border-color:var(--jaune)"><b>💶 À remettre aux restaurants</b>${gains.a_reverser.map(x => `<div style="display:flex;justify-content:space-between;gap:8px;margin-top:6px"><span>${esc(x.nom)}${x.telephone ? ` · <a href="tel:${esc(x.telephone)}">${esc(x.telephone)}</a>` : ''}</span><b>${eur(x.montant)}</b></div>`).join('')}
          <p class="muted petit" style="margin:6px 0 0">Le prix des repas encaissé chez les clients appartient aux restaurants. Le restaurant confirme la réception dans son espace.</p></div>` : ''}` : ''}
      ${lvActives.length ? `<h2>🛵 Ma livraison en cours</h2>${lvActives.map(x => `<a class="ligne-l" style="grid-template-columns:minmax(0,1fr) auto;text-decoration:none;color:inherit" href="#/livraison/${x.id}"><div><b>${esc(x.restaurant)} → ${esc(x.depot_commune || '')}</b> ${tag(ST_LV[x.statut])}
        <div class="muted petit">${eur(x.a_encaisser)} à encaisser · ${eur(x.gain)} pour vous</div></div><span class="btn btn-s btn-p">Ouvrir</span></a>`).join('')}` : ''}
      ${enCours.length ? `<h2>🚗 Mes courses acceptées</h2>${enCours.map(c => `<a class="ligne-l" style="grid-template-columns:minmax(0,1fr) auto;text-decoration:none;color:inherit" href="#/course/${c.id}"><div><b>${esc(c.depart_txt)} → ${esc(c.arrivee_txt)}</b> ${tag(ST_COURSE[c.statut])}
        <div class="muted petit">${c.heure ? '🗓️ ' + esc(jourHeure(c.heure)) + ' · ' : ''}${eur(c.prix_estime)} · ${c.distance_km} km · ${esc(c.client_nom)}</div></div><span class="btn btn-s btn-p">Ouvrir</span></a>`).join('')}` : ''}
      ${ch.livraisons ? `<h2>🛵 Livraisons à prendre (${lvDispo.length})</h2><p class="muted petit">Les plus proches de vous en premier. L’adresse exacte du client s’affiche après acceptation.</p>
        ${lvDispo.length ? lvDispo.map(x => `<div class="ligne-l" style="grid-template-columns:48px 1fr auto"><span style="font-size:32px">🍱</span><div><b>${esc(x.restaurant)}</b> (${esc(x.retrait_commune)}) → ${esc(x.depot_commune || '?')}
          <div class="muted petit">${x.jusqu_au_resto != null ? `à ${x.jusqu_au_resto} km de vous · ` : ''}${x.distance_km != null ? `trajet ${x.distance_km} km · ` : ''}${x.articles || '?'} article(s) · ${eur(x.a_encaisser)} à encaisser</div></div>
          <div style="text-align:right"><div class="prix">${eur(x.gain)}</div><button class="btn btn-s btn-ok" data-livrer="${x.id}">Accepter</button></div></div>`).join('')
          : `<div class="vide-etat"><div class="ico">🛵</div><h3>Pas de livraison pour l’instant</h3><p class="muted">${moiCh.disponible ? 'Vous serez notifié dès qu’un restaurant en a une près de vous.' : 'Passez disponible pour recevoir les livraisons.'}</p></div>`}` : ''}
      ${colisHtml}
      ${livreur ? '' : `<h2>🔔 Courses près de vous (${dispo.length})</h2><p class="muted petit">Mise à jour toutes les 10 secondes. Le premier chauffeur qui accepte obtient la course.</p>
      ${dispo.length ? dispo.map(c => `<div class="ligne-l" style="grid-template-columns:48px 1fr auto"><span style="font-size:32px">${CATS[c.categorie][0]}</span><div><b>${esc(c.depart_txt)} → ${esc(c.arrivee_txt)}</b>
        <div class="muted petit">${c.heure ? '🗓️ ' + esc(jourHeure(c.heure)) : '⚡ Maintenant'} · ${c.distance_km} km · ${c.passagers} pers.${c.bagages ? ` · ${c.bagages} bagage(s)` : ''}</div></div>
        <div style="text-align:right"><div class="prix">${eur(c.prix_estime)}</div><button class="btn btn-s btn-ok" data-accepter="${c.id}">Accepter</button></div></div>`).join('')
        : `<div class="vide-etat"><div class="ico">😴</div><h3>Pas de demande pour l’instant</h3><p class="muted">${moiCh.disponible ? 'Vous serez notifié dès qu’un client réserve.' : 'Passez disponible pour recevoir les demandes.'}</p></div>`}`}</div>`);
    $('#dispo').onclick = async () => { try { await q(sb.from('chauffeurs').update({ disponible: !moiCh.disponible }).eq('id', moi.id)); await dessiner(); } catch (err) { toast(erreur(err), true); } };
  };
  await dessiner();
  $('#app').onclick = async ev => {
    const b = ev.target.closest('[data-accepter],[data-livrer],[data-colis-ok]'); if (!b) return; b.disabled = true;
    try {
      if (b.dataset.colisOk) { await q(sb.rpc('accepter_colis', { cid: b.dataset.colisOk })); toast('📦 Colis accepté : direction le point de retrait !'); return aller('#/colis/' + b.dataset.colisOk); }
      if (b.dataset.livrer) { const lid = await q(sb.rpc('accepter_livraison', { lid: b.dataset.livrer })); toast('🛵 Livraison acceptée : direction le restaurant !'); return aller('#/livraison/' + lid); }
      const c = await q(sb.rpc('accepter_course', { cid: b.dataset.accepter })); toast('👍 Course acceptée !'); aller('#/course/' + c.id);
    } catch (err) { toast(erreur(err), true); dessiner(); }
  };
  clearInterval(minuterie); minuterie = setInterval(() => { if (location.hash === '#/chauffeur' && !document.hidden && !enSaisie()) dessiner().catch(() => {}); }, 10000);
};

// ---------------------------------------------------------------- mission de livraison (livreur)
const ST_LV = { recherche: ['att', 'Recherche'], acceptee: ['ok', 'Vers le restaurant'], au_restaurant: ['ok', 'Au restaurant'], recuperee: ['ok', 'En livraison'], livree: ['gris', 'Livrée'], annulee: ['ko', 'Annulée'], echec: ['ko', 'Non livrée'] };
APP.pages.livraison = async id => {
  if (!exigeCompte()) return; await chargerRegistre();
  let L = null;
  const dessiner = async () => {
    const d = await q(sb.rpc('detail_livraison', { lid: id }));
    const fini = ['livree', 'annulee', 'echec'].includes(d.statut), r = d.restaurant, c = d.client;
    partagerPosition(!fini);
    const enc = PROD_V1 ? await blocMission(id, 'livraison') : '';
    const etapes = [['acceptee', '🛵', 'Vers le restaurant'], ['au_restaurant', '🍽️', 'Au restaurant'], ['recuperee', '📦', 'Commande récupérée'], ['livree', '🎉', 'Livrée']], pos = etapes.findIndex(e => e[0] === d.statut);
    const gps = (lat, lng) => lat != null ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}` : null;
    const adrC = [c.adresse, c.commune].filter(Boolean).join(', '), adrR = [r.adresse, r.commune].filter(Boolean).join(', ');
    vue(`<div class="wrap" style="padding-top:22px;max-width:900px"><a href="#/chauffeur" class="petit">← Espace livreur</a>
      <div class="fiche fiche-2"><div id="carteM" style="height:380px;border-radius:24px;border:2px solid var(--ligne);background:var(--rose-doux)"></div>
      <div class="panneau"><span class="px">Commande ${esc(d.commande)}</span><h1 style="margin:6px 0;font-size:24px">${esc(r.nom)} → ${esc(c.commune || c.nom)}</h1>
        ${fini ? `<div class="verdict ${d.statut === 'livree' ? '' : 'ko'}"><big>${d.statut === 'livree' ? '🎉' : '❌'}</big>${d.statut === 'livree' ? 'Livraison terminée, merci !' : d.statut === 'echec' ? 'Livraison non effectuée' : 'Livraison annulée'}</div>`
          : `<div class="quetes" style="margin:12px 0">${etapes.map((e, i) => `<div class="quete ${i < pos ? 'faite' : i === pos ? 'actuelle' : ''}"><span class="q-coche">${i <= pos ? '✓' : ''}</span><span class="q-ico">${e[1]}</span><span class="q-titre">${e[2]}</span></div>`).join('')}</div>`}
        <div style="font:700 22px var(--titres)">${eur(d.gain)} pour vous</div>
        ${PROD_V1 ? enc + `<p class="petit">Dont ${eur(d.part_restaurant)} à remettre au restaurant (hors frais de livraison et pourboire).</p>` : `<p class="petit">💶 À encaisser chez le client : <b>${eur(d.a_encaisser)}</b> (dont ${eur(d.part_restaurant)} à remettre au restaurant)</p>`}
        <div class="panneau" style="padding:10px;margin:10px 0"><b>🍽️ Retrait</b> · ${esc(r.nom)}<div class="petit">${esc(adrR)}</div>
          <div class="actions" style="margin-top:6px">${gps(r.lat, r.lng) ? `<a class="btn btn-s btn-j" href="${lienGps(r.lat, r.lng, r.nom)}">🧭 GPS Woolib</a><a class="btn btn-s" href="${gps(r.lat, r.lng)}" target="_blank" rel="noopener">Google Maps</a>${PROD_V1 ? `<a class="btn btn-s" href="https://waze.com/ul?ll=${r.lat},${r.lng}&navigate=yes" target="_blank" rel="noopener">Waze</a>` : ''}` : ''}${r.telephone ? `<a class="btn btn-s" href="tel:${esc(r.telephone)}">📞 Restaurant</a>` : ''}</div></div>
        ${!fini ? `<div class="panneau" style="padding:10px;margin:10px 0"><b>🏠 Client</b> · ${esc(c.nom)}<div class="petit">${esc(adrC)}${c.note ? `<br>📝 ${esc(c.note)}` : ''}</div>
          <div class="actions" style="margin-top:6px">${gps(c.lat, c.lng) ? `<a class="btn btn-s btn-j" href="${lienGps(c.lat, c.lng, c.nom)}">🧭 GPS Woolib</a><a class="btn btn-s" href="${gps(c.lat, c.lng)}" target="_blank" rel="noopener">Google Maps</a>${PROD_V1 ? `<a class="btn btn-s" href="https://waze.com/ul?ll=${c.lat},${c.lng}&navigate=yes" target="_blank" rel="noopener">Waze</a>` : ''}` : adrC ? `<a class="btn btn-s" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(adrC)}" target="_blank" rel="noopener">🧭 Itinéraire</a>` : ''}
            ${c.telephone ? `<a class="btn btn-s" href="tel:${esc(c.telephone)}">📞 Client</a><a class="btn btn-s btn-wa" href="${wa(c.telephone, 'Bonjour, votre livreur Woolib ici.')}" target="_blank" rel="noopener">WhatsApp</a>` : ''}</div></div>
          <p class="petit"><b>Articles :</b> ${(d.articles || []).map(a => `${a.quantite} × ${esc(a.nom)}`).join(', ')}</p>` : ''}
        <div class="preuve-bloc" data-preuve="livraison" data-id="${id}" data-role="livreur" data-statut="${d.statut}"></div>
        <div class="actions">${{ acceptee: '<button class="btn btn-p" data-lv="au_restaurant">🍽️ Je suis au restaurant</button><button class="btn btn-s btn-ko" data-lv="recherche">Me désister</button>',
          au_restaurant: `<button class="btn btn-p" data-lv="recuperee">📦 J’ai la commande</button><button class="btn btn-s btn-ko" data-lv="recherche">Me désister</button>${d.commande_statut === 'acceptee' ? '<p class="muted petit" style="width:100%">Le restaurant n’a pas encore lancé la préparation.</p>' : ''}`,
          recuperee: `<form id="fCode" class="f" style="width:100%"><label>Code de remise donné par le client<input name="code" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required placeholder="4 chiffres" style="font:700 26px var(--titres);letter-spacing:.3em;text-align:center"></label>
            <button class="btn btn-p">🎉 Remettre la commande</button>${d.essais ? `<p class="petit" style="color:var(--rouge);margin:0">${d.essais} essai(s) incorrect(s) sur 5</p>` : ''}</form><button class="btn btn-s btn-ko" data-lv="echec">Client absent ou injoignable</button>` }[d.statut] || ''}</div></div></div></div>`);
    $('#fCode')?.addEventListener('submit', async e => {
      e.preventDefault(); const code = new FormData(e.target).get('code');
      try { const r2 = await q(sb.rpc('avancer_livraison', { lid: id, nouveau: 'livree', code_saisi: code })); if (r2 === 'code_incorrect') toast('Code incorrect : demandez au client le code affiché dans son appli.', true); else toast('🎉 Livraison terminée !'); dessiner(); }
      catch (err) { toast(erreur(err), true); }
    });
    try {   // carte : restaurant, client, moi
      L = L || await chargerCarte();
      const pts = [[r.lat, r.lng, '🍽️', 'Restaurant'], ...(fini ? [] : [[c.lat, c.lng, '🏠', 'Client']])].filter(p => p[0] != null)
        .map(([a, b, e, t]) => L.marker([a, b], { icon: L.divIcon({ html: `<span style="font-size:28px">${e}</span>`, className: '', iconSize: [32, 32], iconAnchor: [16, 16] }) }).bindTooltip(t));
      const carte = fondCarte(L, $('#carteM'), pts[0]?.getLatLng() || (CENTRES[ch_territoire()] || CENTRES.Martinique).slice(0, 2), 13);
      pts.forEach(m => m.addTo(carte)); if (pts.length > 1) carte.fitBounds(L.featureGroup(pts).getBounds().pad(0.3));
    } catch (e) { /* carte facultative */ }
    if (fini) { clearInterval(minuterie); minuterie = null; }
  };
  const ch_territoire = () => terrPrefere() || 'Martinique';
  await dessiner();
  $('#app').onclick = async ev => {
    const b = ev.target.closest('[data-lv]'); if (!b) return;
    if (['recherche', 'echec'].includes(b.dataset.lv) && !confirm(b.dataset.lv === 'recherche' ? 'Vous désister de cette livraison ?' : 'Confirmer que le client est absent ou injoignable ? La commande sera annulée.')) return;
    b.disabled = true;
    try { await q(sb.rpc('avancer_livraison', { lid: id, nouveau: b.dataset.lv })); if (b.dataset.lv === 'recherche') return aller('#/chauffeur'); dessiner(); } catch (err) { toast(erreur(err), true); b.disabled = false; }
  };
  clearInterval(minuterie); minuterie = setInterval(() => { if (location.hash.startsWith('#/livraison/') && !document.hidden && !enSaisie()) dessiner().catch(() => {}); }, 15000);
};

function formChauffeur(ch) {
  const x = ch || { type: param().livreur ? 'livreur' : 'vtc', numero_carte: '', siret: '', vehicule: '', immatriculation: '', couleur: '', places: 4, categorie: 'berline', livraisons: false, territoire: profil?.territoire && TERRITOIRES[profil.territoire] ? profil.territoire : terrPrefere() || 'Martinique' };
  vue(`<div class="wrap" style="padding:22px 20px;max-width:760px"><a href="#/chauffeur" class="petit">← Espace ${x.type === 'livreur' ? 'livreur' : 'chauffeur'}</a><h1>${ch ? 'Mes informations' : CATALOGUE ? 'Candidature chauffeur ou livreur' : 'Devenir chauffeur ou livreur'}</h1>
    ${ch?.statut === 'valide' ? '<p class="petit" style="color:var(--rouge)">Changer de statut, de carte, de plaque, de catégorie ou de territoire relance la vérification de votre compte.</p>' : ''}
    ${CATALOGUE && !ch ? '<div class="panneau" style="margin-bottom:18px"><b>Indépendant, payé à la course</b><p class="petit" style="margin:4px 0 0">Vous voyez le montant avant d’accepter, vous choisissez vos courses et vos horaires. Il n’y a pas de salaire : vous gérez vos charges et votre assurance.</p></div>' : ''}<form class="f" id="fCh"><div class="ligne2"><label>Je suis<select name="type"><option value="vtc" ${x.type === 'vtc' ? 'selected' : ''}>Chauffeur VTC</option><option value="taxi" ${x.type === 'taxi' ? 'selected' : ''}>Taxi</option>
        <option value="livreur" ${x.type === 'livreur' ? 'selected' : ''}>Livreur (scooter, vélo, voiture)</option></select></label><label>Territoire<select name="territoire">${optsTerritoires(x.territoire)}</select></label></div>
      <p class="muted petit" id="aideType" style="margin:0"></p>
      <div class="ligne2"><label class="pro">N° carte professionnelle / licence<input name="numero_carte" minlength="4" maxlength="40" value="${esc(x.numero_carte || '')}"></label><label>SIRET<input name="siret" pattern="${CATALOGUE ? '([0-9] *){14}' : '[0-9 ]{9,17}'}" title="14 chiffres" maxlength="20" value="${esc(x.siret || '')}"></label></div>
      <div class="ligne3"><label>Véhicule<input name="vehicule" required minlength="2" maxlength="60" placeholder="Toyota Corolla, scooter 125, vélo…" value="${esc(x.vehicule)}"></label><label>Immatriculation<input name="immatriculation" minlength="4" maxlength="15" value="${esc(x.immatriculation || '')}"></label><label>Couleur<input name="couleur" maxlength="30" value="${esc(x.couleur || '')}"></label></div>
      <div class="ligne2 pro"><label>Catégorie<select name="categorie">${Object.entries(CATS).map(([k, [i, t, d]]) => `<option value="${k}" ${k === x.categorie ? 'selected' : ''}>${i} ${t} (${d})</option>`).join('')}</select></label><label>Places passagers<input name="places" type="number" min="1" max="8" value="${x.places}"></label></div>
      <label class="pro" style="display:flex;gap:8px;font-weight:600"><input type="checkbox" name="livraisons" ${x.livraisons ? 'checked' : ''} style="width:auto;flex:none"> <span>J’accepte aussi des livraisons de repas entre deux courses</span></label>
      <label style="display:flex;gap:8px;font-weight:600"><input type="checkbox" required style="width:auto;flex:none"> <span><span id="certif"></span> J’accepte les <a href="${PROD_V1 ? 'conditions-livreurs.html' : 'cgu.html'}" target="_blank">conditions${PROD_V1 ? ' des livreurs et chauffeurs' : ''}</a>.</span></label>
      <button class="btn btn-p">${ch ? 'Enregistrer' : CATALOGUE ? 'Envoyer ma candidature' : 'Envoyer ma demande'}</button></form></div>`);
  const f = $('#fCh');
  const maj = () => {
    const lv = f.type.value === 'livreur';
    document.querySelectorAll('#fCh .pro').forEach(e => { e.style.display = lv ? 'none' : ''; });
    f.numero_carte.required = !lv; f.immatriculation.required = !lv; f.siret.required = lv || CATALOGUE;
    $('#aideType').textContent = lv ? 'Livreur indépendant : statut déclaré (SIRET, par exemple micro-entreprise), assurance adaptée à la livraison. Pas de carte VTC nécessaire.' : 'Réservé aux chauffeurs professionnels : carte VTC ou licence de taxi, assurance transport de personnes à jour.';
    $('#certif').textContent = lv ? 'Je certifie avoir un statut déclaré et une assurance couvrant la livraison.' : 'Je certifie détenir une carte professionnelle valide et une assurance pour le transport de personnes.';
  };
  f.type.addEventListener('change', maj); maj();
  f.addEventListener('submit', async ev => {
    ev.preventDefault(); const d = Object.fromEntries(new FormData(f)), lv = d.type === 'livreur';
    const l = { type: d.type, numero_carte: lv ? null : d.numero_carte.trim(), siret: d.siret.trim() || null, territoire: d.territoire, vehicule: d.vehicule.trim(), immatriculation: d.immatriculation.trim().toUpperCase() || null,
      couleur: d.couleur.trim() || null, categorie: lv ? 'eco' : d.categorie, places: lv ? 1 : +d.places, livraisons: lv || !!d.livraisons };
    try { if (ch) await q(sb.from('chauffeurs').update(l).eq('id', moi.id)); else { await q(sb.from('chauffeurs').insert(l)); await accepterDocument('livreurs', 'chauffeur', moi.id); } toast(ch ? 'Enregistré.' : CATALOGUE ? 'Candidature envoyée, nous vous recontactons.' : 'Demande envoyée, nous vous recontactons.'); aller('#/chauffeur'); }
    catch (err) { toast(erreur(err), true); }
  });
}

// ---------------------------------------------------------------- administration


// ---------------------------------------------------------------- suivi partagé (sans compte) : un proche suit le trajet en direct
APP.pages.partage = async jeton => {
  let L = null;
  const dessiner = async () => {
    const c = await q(sb.rpc('course_partagee', { jeton }));
    const ch = c.chauffeur, fini = ['terminee', 'annulee', 'expiree'].includes(c.statut);
    vue(`<div class="wrap" style="padding-top:22px;max-width:760px"><div class="panneau"><span class="px">Trajet partagé par ${esc(c.passager || 'un passager')}</span>
      <h1 style="margin:6px 0;font-size:24px">${esc(c.depart)} → ${esc(c.arrivee)}</h1><p><b>${{ demande: '🔎 Recherche d’un chauffeur', acceptee: '👍 Chauffeur trouvé', en_route: '🚗 Le chauffeur arrive', arrivee: '📍 Chauffeur sur place', a_bord: '🛣️ En route vers la destination', terminee: '🏁 Arrivé à destination', annulee: '❌ Course annulée', expiree: '⌛ Course expirée' }[c.statut]}</b>
        <span class="muted petit"> · mis à jour ${esc(heure(c.maj_at))}</span></p>
      ${ch ? `<p>🧑‍✈️ ${esc(ch.prenom || 'Chauffeur')} · ${esc(ch.vehicule)}${ch.couleur ? ' ' + esc(ch.couleur) : ''} · <b>${esc(ch.immatriculation || '')}</b></p>` : ''}
      <div id="carteP" style="height:360px;border-radius:20px;background:var(--rose-doux)"></div>
      <p class="muted petit">Lien valable pendant le trajet et 1 heure après. Woolib ne montre ni téléphone ni adresse exacte du passager.</p></div></div>`);
    try {
      L = L || await chargerCarte();
      const pts = [[c.depart_pos, '🟢', 'Départ'], [c.arrivee_pos, '🏁', 'Arrivée'], [ch?.lat != null ? [ch.lat, ch.lng] : null, '🚗', 'Chauffeur']].filter(([p]) => p && p[0] != null)
        .map(([p, e, t]) => L.marker(p, { icon: L.divIcon({ html: `<span style="font-size:28px">${e}</span>`, className: '', iconSize: [32, 32], iconAnchor: [16, 16] }) }).bindTooltip(t));
      const carte = fondCarte(L, $('#carteP'), pts[0].getLatLng(), 12); pts.forEach(m => m.addTo(carte)); carte.fitBounds(L.featureGroup(pts).getBounds().pad(0.25));
    } catch (e) { /* carte facultative */ }
    if (fini) { clearInterval(minuterie); minuterie = null; }
  };
  try { await dessiner(); } catch (err) { return vue(`<div class="wrap vide-etat" style="margin-top:30px"><h1>${esc(erreur(err))}</h1><a class="btn" href="#/">Découvrir Woolib</a></div>`); }
  clearInterval(minuterie); minuterie = setInterval(() => { if (location.hash.startsWith('#/partage/') && !document.hidden && !enSaisie()) dessiner().catch(() => {}); }, 10000);
};

APP.pages.woulib = APP.pages.move;   // anciens liens #/woulib (redirigés vers #/bouger)
