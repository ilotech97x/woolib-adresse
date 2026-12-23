/* Woolib Express : envoyer un colis, le suivre, et la mission du livreur. Prix, attribution et code de remise contrôlés par la base (express.sql).
   APP et registre : app.js ; carte, recherche d'adresse : commun/base.js ; GPS : gps.js. */
'use strict';
const TAILLES = { enveloppe: ['✉️', 'Enveloppe', 'Documents, clés'], petit: ['📦', 'Petit', 'Tient dans un sac'], moyen: ['🗃️', 'Moyen', 'Carton jusqu’à 10 kg'], grand: ['🛋️', 'Grand', 'Jusqu’à 25 kg'] };
const ICO_ENV = svg('M3 6h18v12H3zM3 7l9 7 9-7');
const ETAPES_COLIS = [['recherche', 'recherche', 'Recherche d’un livreur'], ['acceptee', 'pin', 'Le livreur va le chercher'], ['recupere', 'colis', 'En route vers le destinataire'], ['livre', 'coche', 'Remis contre le code']];
const ST_COLIS = { recherche: ['att', 'Recherche d’un livreur'], acceptee: ['ok', 'Livreur en route'], recupere: ['ok', 'En livraison'], livre: ['gris', 'Livré'], annule: ['ko', 'Annulé'], echec: ['ko', 'Non remis'] };
// objets refusés (NORME-APPLIS 10.4), montrés avant l'envoi ; l'expéditeur coche « aucun objet interdit » et déclare la valeur, plafonnée par la base (express.sql)
const INTERDITS_COLIS = ['Matières dangereuses : gaz, carburant, produits inflammables ou explosifs', 'Armes et munitions', 'Stupéfiants', 'Animaux vivants', 'Argent liquide', 'Médicaments soumis à ordonnance'];
const colisV2 = () => reglage('express', null, 'valeur_max') != null;   // la base a reçu la valeur déclarée et la déclaration (express.sql du 12/11)
const valeurMax = terr => Number(reglage('express', terr, 'valeur_max') ?? 150);

declarerUnivers('express', { routes: /^#\/(livrer|express|colis|transport|transporteur)\b/, zone: 'move', accueil: '#/livrer', appel: 'Envoyer un colis' });

// ---------------------------------------------------------------- envoyer
APP.pages.express = async () => {
  await chargerRegistre(); if (!modOn('colis')) return pageBientot('colis'); if (!universOuvert('express')) return universFerme('express');   // modOn : mode lancement (lancement.sql)
  let terr = terrPrefere() || profil?.territoire || 'Martinique'; if (!TERRITOIRES[terr] || terr === 'Autre pays') terr = 'Martinique';
  const achat = param().mode === 'achat';   // 23/12 : un achat déjà payé en magasin, livré à soi-même (même moteur que le colis)
  let garde = null; try { garde = JSON.parse(sessionStorage.getItem('wl-colis')); sessionStorage.removeItem('wl-colis'); } catch (e) { /* stockage indisponible */ }   // saisie retrouvée après la connexion
  const pts = { retrait: null, depot: null }; let taille = garde?.taille || 'petit', estim = {}, L = null, carte = null, calques = null;
  const champ = k => `<div class="pt-l ${k === 'retrait' ? 'p-dep' : 'p-arr'}"><span class="pt-m ${k === 'retrait' ? 'm-dep' : 'm-arr'}" aria-hidden="true"></span><label for="${k}"><span>${k === 'retrait' ? achat ? 'Dans quel magasin' : 'Où récupérer' : 'Où livrer'}</span>
      <input id="${k}" placeholder="${k === 'retrait' ? achat ? 'Nom du magasin, commune' : 'Adresse, quartier, commerce…' : achat ? 'Votre adresse' : 'Adresse de la personne'}" autocomplete="off" maxlength="200" enterkeyhint="search"></label>
      <button type="button" class="btn-icone" data-chercher="${k}" aria-label="Chercher ${k === 'retrait' ? 'l’adresse de retrait' : 'l’adresse de livraison'}">${ICO.recherche}</button></div>
    <div id="res-${k}" class="sugg" aria-live="polite"></div>`;
  vue(`<div class="wrap page-bouger page-colis"><h1>Colis</h1>
    <div class="bouger-g"><div class="bouger-col volet" id="feuille" data-h="mi">
    <div class="feuille-t" id="feuilleT"><button type="button" class="poignee" id="poignee" aria-label="Agrandir ou réduire le panneau"></button>
      <h2 class="sheet-t">${achat ? 'Récupérer un achat' : 'Envoyer un colis'}</h2><p class="feuille-st"><span class="pastille">${ICO.bouclier}<span>${achat ? 'Déjà payé : un livreur vérifié vous l’apporte' : 'Un livreur vérifié le récupère et le livre'}</span></span></p></div>
    <div class="feuille-corps">
    <form class="f trajet-f" id="fColis">
      <div class="trajet-c">${champ('retrait')}${champ('depot')}</div>
      <div class="puces pt-rac"><button type="button" data-mapos="1">${ICO.localiser}Ma position</button><span id="mesLieux" class="puces" style="display:contents"></span></div>
      <ol class="colis-etapes" id="colisEtapes" aria-label="Étapes"><li class="on">Adresses</li><li>Colis</li><li>Envoi</li></ol>
      <ul class="promesse" id="promesse"><li>${ICO.carte}<span>Le prix s’affiche dès que les deux adresses sont choisies.</span></li><li>${ICO.bouclier}<span>Remise contre un code à 4 chiffres.</span></li><li>${ICO.colis}<span>Jusqu’à 25 kg. Plus gros ? <a href="#/livrer">Voir les autres transports</a></span></li></ul>
      <fieldset class="suite" id="suiteColis" hidden disabled><p class="bloc-q">Quelle taille ?</p>
      <div class="types tailles" role="group" aria-label="Taille du colis">${Object.entries(TAILLES).map(([k, [, t, d]]) => `<button type="button" class="type" data-taille="${k}" aria-pressed="${k === taille}"><span><b><i class="t-ic t-${k}" aria-hidden="true">${k === 'enveloppe' ? ICO_ENV : ICO.colis}</i>${t}</b><div class="muted petit">${d}</div></span><span class="prix" id="tx-${k}">—</span></button>`).join('')}</div>
      <label>${achat ? 'Quel achat ? <span class="aide">(avec le nom ou le numéro de commande)</span>' : 'Qu’est-ce que c’est ?'}<input name="quoi" required minlength="2" maxlength="300" placeholder="${achat ? 'Perceuse, commande n° 4512 au nom de…' : 'Clés, documents, petit carton…'}"></label>
      ${colisV2() ? `<label>Valeur du contenu (€) <span class="aide">(0 pour des documents ; ${eur(valeurMax(terr))} au maximum)</span><input name="valeur" type="number" inputmode="decimal" required min="0" max="${valeurMax(terr)}" step="0.01" placeholder="0"></label>` : ''}
      <div class="ligne2"><label>${achat ? 'Votre nom' : 'Nom du destinataire'}<input name="nom" required maxlength="80" value="${achat ? esc([profil?.prenom, profil?.nom].filter(Boolean).join(' ')) : ''}"></label><label>${achat ? 'Téléphone à la livraison' : 'Son téléphone'}<input name="tel_dest" type="tel" required pattern="[0-9 +]{6,20}" value="${achat ? esc(contact?.telephone || '') : ''}"></label></div>
      <label>Votre téléphone<input name="tel" type="tel" required pattern="[0-9 +]{6,20}" value="${esc(contact?.telephone || '')}" autocomplete="tel"></label>
      <details class="plus-options"><summary>Qui paie, message pour le livreur</summary>
        <label>Qui paie le livreur ?<select name="payeur">${achat ? '<option value="destinataire">Moi, à la livraison</option>' : '<option value="expediteur">Moi, au retrait du colis</option><option value="destinataire">Le destinataire, à la livraison</option>'}</select></label>
        <label>Message pour le livreur<input name="note" maxlength="300" placeholder="Code du portail, étage, fragile…"></label></details>
      <div class="bandeau att interdits-c"><span aria-hidden="true">⛔</span><div><b>Objets interdits dans un colis</b><ul>${INTERDITS_COLIS.map(x => `<li>${x}</li>`).join('')}</ul>
        <small>Le livreur peut refuser un colis douteux${colisV2() ? ` ; au-delà de ${eur(valeurMax(terr))}, remettez l’objet en main propre` : ''}.</small></div></div>
      <label class="majeur-ok"><input type="checkbox" name="sans_interdit" required> <span><b>Mon colis ne contient aucun objet interdit</b><small>Vous restez responsable de son contenu.</small></span></label>
      ${PROD_V1 ? htmlPaiement('express', terr, {}) : ''}</fieldset>
      <p class="muted petit" id="total" aria-live="polite" style="margin:0"></p>
      <div class="reserver-c"><button class="btn btn-p btn-g btn-plein" id="envoyer">Envoyer le colis</button></div>
      <p class="muted petit" style="margin:0">Livreurs vérifiés. Prix selon la distance et la taille, réglé directement au livreur.</p></form>
    <div class="liste-g bouger-plus"><a class="menu-l" href="#/chauffeur?livreur=1"><span class="ico-l">${ICO.pro}</span><div><b>Vous livrez ?</b><small>Espace livreur : les colis à prendre et vos gains</small></div>${ICO.droite}</a></div>
    </div></div><div class="bouger-carte vue" id="zoneCarte"><div id="carte" class="carte-move" role="region" aria-label="Carte du colis"></div><p class="carte-legende" id="legendeCarte" aria-live="polite"></p></div></div></div>`);
  const feu = glisserFeuille($('#feuille'), $('#feuilleT'), $('#zoneCarte'));   // panneau du bas à trois hauteurs (téléphone), comme Trajets
  const majPrix = () => {
    { const s = $('#suiteColis'), pret = !!(pts.retrait && pts.depot); if (s.hidden === pret) { s.hidden = s.disabled = !pret; $('#promesse').hidden = pret; } }   // la suite vient quand les deux adresses sont là
    { const e = document.querySelectorAll('#colisEtapes li'), n = !pts.retrait || !pts.depot ? 0 : estim[taille] ? 2 : 1; e.forEach((li, i) => li.classList.toggle('on', i <= n)); }   // 03/12 : étapes simples (adresses, colis, envoi)
    Object.keys(TAILLES).forEach(k => { $('#tx-' + k).textContent = estim[k] ? eur(estim[k].prix) : '—'; const b = document.querySelector(`[data-taille="${k}"]`); b.classList.toggle('on', k === taille); b.setAttribute('aria-pressed', k === taille); });
    $('#total').textContent = estim[taille] ? `${String(estim[taille].distance_km).replace('.', ',')} km environ` : pts.retrait && pts.depot ? 'Calcul du prix…' : 'Choisissez les deux adresses : le prix s’affiche pour chaque taille.';
    $('#envoyer').textContent = estim[taille] ? `Envoyer le colis · ${eur(estim[taille].prix)}` : 'Envoyer le colis';
  };
  const estimer = async () => {
    estim = {}; majPrix(); if (!pts.retrait || !pts.depot) return;
    if (!moi && !TRANSPORT) { $('#total').innerHTML = `<a href="#/connexion?retour=${encodeURIComponent(location.hash)}">Connectez-vous</a> pour voir le prix.`; return; }   // avant transport.sql, la base ne donne le prix qu'aux comptes
    await Promise.all(Object.keys(TAILLES).map(async k => { try { estim[k] = (await q(sb.rpc('estimer_colis', { terr, taille_c: k, dlat: pts.retrait.lat, dlng: pts.retrait.lng, alat: pts.depot.lat, alng: pts.depot.lng })))[0]; } catch (err) { if (k === taille) toast(erreur(err), true); } }));
    majPrix(); if ($('#total') && Object.keys(estim).length) feu.vers('haut', true);   // prix connus : le panneau monte pour montrer les tailles
  };
  const dessinerCarte = () => {
    if (!L) return; calques.clearLayers();
    const m = ['retrait', 'depot'].filter(k => pts[k]).map(k => L.circleMarker([pts[k].lat, pts[k].lng], { radius: 11, color: '#fff', weight: 3, fillColor: k === 'retrait' ? '#FFB020' : '#3A1408', fillOpacity: 1 }).bindTooltip(k === 'retrait' ? 'Retrait' : 'Livraison').addTo(calques));
    if (pts.retrait && pts.depot) { L.polyline([[pts.retrait.lat, pts.retrait.lng], [pts.depot.lat, pts.depot.lng]], { color: '#C9401F', weight: 4, dashArray: '8 8' }).addTo(calques); carte.fitBounds(L.featureGroup(m).getBounds().pad(0.3), { paddingBottomRight: [0, matchMedia('(max-width:1023px)').matches ? $('#feuille').offsetHeight : 0] }); }
    else if (m.length) centrerCarte(carte, m[0].getLatLng(), 14, $('#feuille'));
  };
  const choisir = (k, p) => { pts[k] = p; $('#' + k).value = p.nom.split(',').slice(0, 3).join(','); $('#res-' + k).innerHTML = ''; dessinerCarte(); estimer(); };
  const chercher = async k => {
    const t = $('#' + k).value.trim(); if (t.length < 3) return toast('Écrivez au moins 3 lettres.', true);
    $('#res-' + k).textContent = 'Recherche…';
    try {
      const l = await geocoder(t, terr);
      $('#res-' + k).innerHTML = l.length ? `<div class="liste-g">${l.map((x, i) => `<button type="button" class="sugg-l" data-res="${i}">${ICO.pin}<span>${esc(x.nom)}</span></button>`).join('')}</div>` : 'Aucun lieu trouvé : précisez la ville.';
      $('#res-' + k).onclick = ev => { const b = ev.target.closest('[data-res]'); if (b) choisir(k, l[b.dataset.res]); };
    } catch (err) { $('#res-' + k).textContent = 'Recherche indisponible, réessayez.'; }
  };
  ['retrait', 'depot'].forEach(k => { $('#' + k).addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); chercher(k); } }); $('#' + k).addEventListener('focus', () => feu.vers('mi')); });   // le clavier ouvre le panneau au moins à moitié
  $('#fColis').addEventListener('click', ev => {
    const c = ev.target.closest('[data-chercher]'), t = ev.target.closest('[data-taille]'), g = ev.target.closest('[data-mapos]');
    if (c) chercher(c.dataset.chercher);
    if (t) { taille = t.dataset.taille; majPrix(); }
    const lx = ev.target.closest('[data-lieu]'); if (lx) return choisir(!pts.retrait && !achat ? 'retrait' : 'depot', lieux[lx.dataset.lieu]);
    if (g) { ev.preventDefault(); navigator.geolocation?.getCurrentPosition(p => choisir('retrait', { nom: 'Ma position', lat: p.coords.latitude, lng: p.coords.longitude }), () => toast('Autorisez la localisation ou écrivez l’adresse.', true), { enableHighAccuracy: true, timeout: 12000 }); }
  });
  majPrix();
  let lieux = [];
  if (moi) lieuxDuCompte().then(l => { lieux = (l || []).filter(x => x.lat != null && (!x.terr || x.terr === terr)).slice(0, 3); const z = $('#mesLieux'); if (z) z.innerHTML = lieux.map((x, i) => `<button type="button" data-lieu="${i}">${ICO.pin}${esc(x.titre)}</button>`).join(''); });
  if (garde?.pts) { ['retrait', 'depot'].forEach(k => { if (garde.pts[k]) { pts[k] = garde.pts[k]; $('#' + k).value = pts[k].nom.split(',').slice(0, 3).join(','); } }); Object.entries(garde.champs || {}).forEach(([k, x]) => { const c = $('#fColis').elements[k]; if (c && x) c.value = x; }); estimer(); }
  $('#fColis').addEventListener('submit', async ev => {
    ev.preventDefault(); if (!pts.retrait || !pts.depot) { toast('Choisissez les deux adresses dans la liste (touchez la loupe).', true); return $(pts.retrait ? '#depot' : '#retrait').focus(); }
    if (!moi) { try { sessionStorage.setItem('wl-colis', JSON.stringify({ taille, pts, champs: Object.fromEntries(['quoi', 'valeur', 'nom', 'tel_dest', 'tel', 'note'].map(k => [k, ev.target.elements[k]?.value || ''])) })); } catch (e) { /* stockage indisponible */ } }
    if (!exigeCompte()) return;
    const d = Object.fromEntries(new FormData(ev.target)), b = $('#envoyer'); b.disabled = true;
    try {
      const id = await q(sb.rpc('envoyer_colis', { terr, taille_c: taille, quoi: d.quoi, retrait: $('#retrait').value.trim(), dlat: pts.retrait.lat, dlng: pts.retrait.lng, tel_retrait: d.tel.trim(),
        depot: $('#depot').value.trim(), alat: pts.depot.lat, alng: pts.depot.lng, nom_dest: d.nom.trim(), tel_dest: d.tel_dest.trim(), payeur: d.payeur, note_c: d.note || null,
        ...(colisV2() ? { valeur_c: Number(d.valeur), sans_interdit: !!d.sans_interdit } : {}) }));
      let enLigne = false; if (PROD_V1) { try { enLigne = await appliquerPaiement('colis', id, d); } catch (err) { toast(erreur(err), true); } }
      if (enLigne) return;
      toast('C’est envoyé : nous prévenons les livreurs.'); aller('#/colis/' + id);
    } catch (err) { toast(erreur(err), true); b.disabled = false; }
  });
  try { L = await chargerCarte(); const c = CENTRES[terr] || CENTRES.Martinique; carte = fondCarte(L, $('#carte'), [c[0], c[1]], c[2]); calques = L.layerGroup().addTo(carte); carteLive(L, carte, terr, { roles: ['livreur'], legende: '#legendeCarte' }); setTimeout(() => { if (!carte || !$('#feuille')) return; carte.invalidateSize(); if (!pts.retrait && !pts.depot) centrerCarte(carte, [c[0], c[1]], c[2], $('#feuille')); }, 60); }
  catch (e) { $('#carte').innerHTML = '<p class="muted" style="padding:20px">Carte indisponible.</p>'; }
};

// ---------------------------------------------------------------- suivre (expéditeur) ou livrer (livreur)
APP.pages.colis = async id => {
  if (!exigeCompte()) return; await chargerRegistre();
  if (!id) return rediriger('#/activite?f=colis');   // la liste des colis vit dans l'onglet Activité
  let L = null, carte = null, calques = null, cadre = false;
  const dessiner = async () => {
    const c = await q(sb.rpc('detail_colis', { cid: id }));
    const pos = ETAPES_COLIS.findIndex(e => e[0] === c.statut), fini = ['livre', 'annule', 'echec'].includes(c.statut), lv = c.livreur;
    if (!$('#carteC')) {
      vue(`<div class="wrap page-course"><div class="fiche fiche-2"><div class="carte-course" id="zoneCarteC"><div id="carteC" role="img" aria-label="Carte du colis"></div>
        <a class="retour-c" href="${c.client ? '#/activite?f=colis' : '#/chauffeur'}" aria-label="${c.client ? 'Mes colis' : 'Espace livreur'}">${ICO.retour}</a></div>
        <div class="volet feuille-c" id="feuilleC" data-h="mi"><div class="feuille-t" id="feuilleCT"><button type="button" class="poignee" aria-label="Agrandir ou réduire le panneau"></button></div>
          <div class="feuille-corps"><div id="infos"></div></div></div></div></div>`);
      glisserFeuille($('#feuilleC'), $('#feuilleCT'), $('#zoneCarteC'));
      try { L = await chargerCarte(); carte = fondCarte(L, $('#carteC'), [c.retrait_lat, c.retrait_lng], 13); calques = L.layerGroup().addTo(carte); } catch (e) { /* carte facultative */ }
    }
    $('#infos').innerHTML = `<div class="panneau"><span class="px">Colis ${esc(c.id.slice(0, 6).toUpperCase())} · ${esc(TAILLES[c.taille][1])}</span>
      <h1 style="margin:6px 0;font-size:24px">${esc(c.description)}</h1>${tag(ST_COLIS[c.statut])}
      ${['annule', 'echec'].includes(c.statut) ? '' : `<ol class="suivi-e">${ETAPES_COLIS.map((e, i) => `<li class="${i < pos || c.statut === 'livre' ? 'faite' : i === pos ? 'actuelle' : ''}" ${i === pos ? 'aria-current="step"' : ''}><span aria-hidden="true">${ICO[e[1]]}</span>${e[2]}</li>`).join('')}</ol>`}
      <p class="petit"><b>De</b> ${esc(c.retrait_txt)}<br><b>À</b> ${esc(c.depot_txt)}, pour <b>${esc(c.depot_nom)}</b></p>
      <div style="font:700 22px var(--titres)">${eur(c.prix)} <span class="muted petit" style="font:600 13px var(--texte)">· ${c.distance_km} km · payé par ${c.paye_par === 'expediteur' ? 'l’expéditeur au retrait' : 'le destinataire à la livraison'}</span></div>
      ${PROD_V1 ? (c.client ? `<p class="petit" style="margin:6px 0 0">${esc(libellePaiement(c, 'à la livraison'))}</p>${boutonPayer('colis', c)}` : htmlEncaissement({ id, statut: c.statut === 'recupere' ? 'recuperee' : c.statut === 'livre' ? 'livree' : c.statut, paiement: c.paiement, paiement_statut: c.paiement_statut, a_encaisser: ['especes', 'carte_livreur'].includes(c.paiement) && c.paiement_statut === 'a_encaisser' ? c.prix : 0 }, 'colis')) : ''}
      ${c.valeur_declaree != null ? `<p class="petit muted" style="margin:4px 0 0">Valeur déclarée du contenu : ${eur(c.valeur_declaree)} · l’expéditeur a attesté qu’il ne contient aucun objet interdit.</p>` : ''}
      ${c.client && c.code && !fini ? `<div class="panneau" style="margin:12px 0;padding:12px;border-color:var(--jaune)"><span class="petit">Code à donner au destinataire (il le dit au livreur à la remise) :</span> <b class="code-remise">${esc(c.code)}</b>
        <div class="actions" style="margin-top:8px"><a class="btn btn-s btn-wa" target="_blank" rel="noopener" href="${wa(c.depot_tel, `Bonjour ${c.depot_nom}, un colis Woolib arrive pour vous (${c.description}). Code à donner au livreur : ${c.code}. Suivez-le avec l’expéditeur.`)}">Envoyer le code au destinataire</a></div></div>` : ''}
      ${lv ? `<p><b>${esc(lv.prenom || 'Votre livreur')}</b> · ${esc(lv.vehicule || '')}${lv.telephone && c.client ? ` · <a href="tel:${esc(lv.telephone)}">Appeler</a>` : ''}</p>` : c.statut === 'recherche' ? '<p class="muted">Nous prévenons les livreurs disponibles près du point de retrait.</p>' : ''}
      <div class="preuve-bloc" data-preuve="colis" data-id="${id}" data-role="${c.client ? 'client' : 'livreur'}" data-statut="${c.statut}"></div>
      ${!c.client ? `<div class="actions" style="margin:10px 0">${c.statut === 'acceptee' ? `<a class="btn btn-s btn-j" href="${lienGps(c.retrait_lat, c.retrait_lng, 'Retrait du colis')}">🧭 GPS vers le retrait</a>` : c.statut === 'recupere' ? `<a class="btn btn-s btn-j" href="${lienGps(c.depot_lat, c.depot_lng, c.depot_nom)}">🧭 GPS vers le destinataire</a>` : ''}
          ${c.statut === 'acceptee' ? `<a class="btn btn-s" href="tel:${esc(c.retrait_tel)}">📞 Expéditeur</a>` : ''}${c.statut === 'recupere' ? `<a class="btn btn-s" href="tel:${esc(c.depot_tel)}">📞 Destinataire</a>` : ''}</div>
        ${c.statut === 'acceptee' ? '<div class="actions"><button class="btn btn-p" data-colis="recupere">📦 J’ai récupéré le colis</button><button class="btn btn-s btn-ko" data-colis="recherche">Me désister</button></div>' : ''}
        ${c.statut === 'recupere' ? `<form id="fCodeColis" class="f"><label>Code donné par le destinataire<input name="code" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required placeholder="4 chiffres" style="font:700 26px var(--titres);letter-spacing:.3em;text-align:center"></label>
          <div class="actions"><button class="btn btn-p">🎉 Colis remis</button><button type="button" class="btn btn-s btn-ko" data-colis="echec">Personne / refus</button></div></form>` : ''}` : ''}
      ${c.client && ['recherche', 'acceptee'].includes(c.statut) ? '<button class="btn btn-s btn-ko" id="annulerColis">Annuler l’envoi</button>' : ''}
      ${c.client ? `<div class="actions" style="margin-top:10px"><a class="btn btn-s" href="#/assistance?sujet=colis&id=${id}">Un problème ?</a><button type="button" class="btn btn-s" data-signaler="colis" data-id="${id}" data-univers="express" data-nom="ce colis">🚩 Signaler</button></div>` : ''}</div>`;
    $('#annulerColis')?.addEventListener('click', async () => { if (!confirm('Annuler l’envoi du colis ?')) return; try { await q(sb.rpc('annuler_colis', { cid: id })); dessiner(); } catch (err) { toast(erreur(err), true); } });
    $('#fCodeColis')?.addEventListener('submit', async e => { e.preventDefault(); try { const r = await q(sb.rpc('avancer_colis', { cid: id, nouveau: 'livre', code_saisi: e.target.code.value })); toast(r === 'code_faux' ? 'Code incorrect : demandez-le à nouveau.' : '🎉 Colis remis, merci !', r === 'code_faux'); dessiner(); } catch (err) { toast(erreur(err), true); } });
    if (L && carte) {
      calques.clearLayers();
      const m = [[c.retrait_lat, c.retrait_lng, '📦'], [c.depot_lat, c.depot_lng, '🏁'], ...(lv?.lat != null ? [[lv.lat, lv.lng, '🛵']] : [])].map(([a, b, e]) => L.marker([a, b], { icon: L.divIcon({ html: `<span style="font-size:28px">${e}</span>`, className: '', iconSize: [32, 32], iconAnchor: [16, 16] }) }).addTo(calques));
      if (!cadre) { carte.fitBounds(L.featureGroup(m).getBounds().pad(0.3), { paddingBottomRight: [0, matchMedia('(max-width:1023px)').matches ? Math.round($('#feuilleC').offsetHeight * .8) : 0] }); cadre = true; }
    }
    if (fini) { clearInterval(minuterie); minuterie = null; }
  };
  try { await dessiner(); } catch (err) { return vue(`<div class="wrap vide-etat" style="margin-top:30px"><h1>${esc(erreur(err))}</h1><a class="btn" href="#/colis">Mes colis</a></div>`); }
  $('#app').onclick = async ev => {
    const b = ev.target.closest('[data-colis]'); if (!b) return;
    if (b.dataset.colis === 'echec' && !confirm('Le colis n’a pas pu être remis ?')) return;
    try { await q(sb.rpc('avancer_colis', { cid: id, nouveau: b.dataset.colis })); if (b.dataset.colis === 'recherche') return aller('#/chauffeur'); dessiner(); } catch (err) { toast(erreur(err), true); }
  };
  clearInterval(minuterie); minuterie = setInterval(() => { if (location.hash.startsWith('#/colis/') && !document.hidden && !enSaisie()) dessiner().catch(() => {}); }, 10000);
};

// pour l'espace livreur (move.js) : colis à prendre et missions en cours
async function blocColisLivreur(ch) {
  await chargerRegistre();
  if (!BASE_V2 || !ch.livraisons) return '';
  const [dispo, miens] = await Promise.all([q(sb.rpc('colis_disponibles')).catch(() => []), q(sb.rpc('mes_colis')).catch(() => [])]);
  const actifs = miens.filter(c => c.role === 'livreur' && ['acceptee', 'recupere'].includes(c.statut));
  return `${actifs.length ? `<h2>📦 Mes colis en cours</h2>${actifs.map(c => `<a class="ligne-l" style="grid-template-columns:minmax(0,1fr) auto;text-decoration:none;color:inherit" href="#/colis/${c.id}"><div><b>Pour ${esc(c.depot_nom)}</b> ${tag(ST_COLIS[c.statut])}<div class="muted petit">${eur(c.prix)}</div></div><span class="btn btn-s btn-p">Ouvrir</span></a>`).join('')}` : ''}
    <h2>📦 Colis à livrer (${dispo.length})</h2>${dispo.length ? dispo.map(c => `<div class="ligne-l" style="grid-template-columns:48px 1fr auto"><span style="font-size:32px">${TAILLES[c.taille][0]}</span>
      <div><b>${esc(c.depart.split(',').slice(0, 2).join(','))} → ${esc(c.arrivee)}</b><div class="muted petit">${esc(c.description)} · ${c.distance_km} km${c.jusqu_au_retrait != null ? ` · retrait à ${c.jusqu_au_retrait} km de vous` : ''}${c.valeur_declaree != null ? ` · valeur déclarée ${eur(c.valeur_declaree)}` : ''}</div></div>
      <div style="text-align:right"><div class="prix">${eur(c.prix)}</div><button class="btn btn-s btn-ok" data-colis-ok="${c.id}">Accepter</button></div></div>`).join('')
      : '<p class="muted petit">Aucun colis pour l’instant : vous serez notifié dès qu’un envoi part près de vous.</p>'}`;
}
