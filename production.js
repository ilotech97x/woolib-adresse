/* Woolib « prête pour la production » : moyens de paiement (carte réservée puis débitée à l'acceptation : paiement2.sql), acceptation des conditions, espace livreur, carte en direct, covoiturage.
   Tout reste caché tant que production.sql n'est pas installé (PROD_V1, testé dans chargerRegistre d'app.js). Montants, statuts et gains : calculés en SQL.
   Fichier entouré d'une IIFE : tous les JS d'une appli partagent la même portée globale ; seuls les noms exposés à la fin sont globaux. */
(() => {
'use strict';
const actif = () => typeof PROD_V1 !== 'undefined' && PROD_V1;
const MODES_P = { especes: ['💶', 'Espèces'], carte_livreur: ['💳', 'Carte au livreur'], virement: ['🏦', 'Virement'], en_ligne: ['🔒', 'Payé en ligne'] };
// « Payer par carte » : cachée tant que paiement2.sql n'est pas installé (PAY2) ET que l'interrupteur de l'administration (contrôlé aussi par la base) n'est pas allumé ;
// l'Edge Function woulib-paiement doit aussi être déployée (sinon la réservation échoue avec un message clair et la demande est annulée)
const enLigneOuvert = (u, terr) => typeof PAY2 !== 'undefined' && PAY2 && reglage(u, terr, 'paiement_en_ligne') === true;

// ---------------------------------------------------------------- choix du moyen de paiement + acceptation des CGV (dans les formulaires de commande)
// opt : { virement, emporter } ; la carte au livreur disparaît si data-mode="emporter" (food.js change l'attribut)
function htmlPaiement(u, terr, opt = {}) {
  if (!actif()) return '';
  const lieu = u === 'move' ? 'à bord' : 'à la remise', pro = u === 'move' ? 'chauffeur' : 'livreur';
  const o = [['especes', '💶', 'Espèces', opt.emporter ? 'À régler sur place' : `À régler ${lieu}`, ''],
    ['carte_livreur', '💳', `Carte bancaire au ${pro}`, `Terminal de paiement SumUp du ${pro}`, 'pai-liv'],
    ...opt.virement ? [['virement', '🏦', 'Virement', 'Le commerçant vous donne ses coordonnées ; préparé à réception', '']] : [],
    ...enLigneOuvert(u, terr) ? [['en_ligne', '🔒', 'Payer par carte, à l’acceptation', 'Carte réservée maintenant, débitée seulement quand la demande est acceptée', 'pai-carte']] : []];
  return `<fieldset class="pai" data-mode="${opt.emporter ? 'emporter' : 'livraison'}"><legend>Paiement</legend>
    ${o.map(([k, i, t, s, c], n) => `<label class="pai-o ${c}"><input type="radio" name="paiement" value="${k}" ${n === 0 ? 'checked' : ''}><span class="pai-i" aria-hidden="true">${i}</span><span><b>${esc(t)}</b><small>${esc(s)}</small>${k === 'en_ligne' ? '<small class="carte-info" data-carte-info>Vérification de votre carte…</small>' : ''}</span></label>`).join('')}
    </fieldset>${htmlCgv(u === 'food')}`;
}
const htmlCgv = repas => `<label class="pai-cgv"><input type="checkbox" name="cgv" required><span>J’ai lu et j’accepte les <a href="cgv.html" target="_blank" rel="noopener">conditions de vente</a>${repas ? ' (repas : pas de droit de rétractation, art. L221-28)' : ''}.</span></label>`;

// après la création de la commande / de la course / du colis : enregistre le moyen choisi et l'acceptation (horodatée en SQL) ; renvoie true si on a quitté la page (3-D Secure, carte à enregistrer)
async function appliquerPaiement(type, id, d) {
  if (!actif()) return false;
  try { await q(sb.rpc('woulib_choisir_paiement', { typ: type, oid: id, mode_p: d.paiement || 'especes', cgv_ok: !!d.cgv })); }
  catch (err) {   // refus du moyen choisi (carte absente, plafond en espèces…) : la demande est partie avec le moyen par défaut, on l'annule pour ne rien laisser traîner
    await annulerDemande(type, id).catch(() => {}); throw err;
  }
  return d.paiement === 'en_ligne' ? payerEnLigne(type, id) : false;
}
const annulerDemande = (type, id) => type === 'commande' ? q(sb.rpc('changer_commande', { cmd: id, nouveau: 'annulee' })) : type === 'colis' ? q(sb.rpc('annuler_colis', { cid: id })) : q(sb.rpc('avancer_course', { cid: id, nouveau: 'annulee' }));
// appel de l'Edge Function (jeton du client ajouté par supabase-js) ; en cas d'erreur, le message et le code renvoyés par le serveur
async function appelPaiement(body) {
  const { data, error } = await sb.functions.invoke('woulib-paiement', { body });
  if (!error) return data;
  let d = null; try { d = await error.context.json(); } catch (e) { /* réponse illisible */ }
  throw Object.assign(new Error(d?.erreur || 'Le paiement n’a pas pu démarrer'), { code: d?.code });
}
const urlBanque = u => typeof u === 'string' && /^https:\/\/([a-z0-9-]+\.)*stripe\.com\//.test(u);
// pose l'empreinte (réserve le montant, aucun débit) ; la carte n'est débitée qu'à l'acceptation, par le serveur
async function payerEnLigne(type, id) {
  try {
    const d = await appelPaiement({ action: 'empreinte', type, id });
    if (d?.statut === 'action' && urlBanque(d.url)) { location.href = d.url; return true; }   // authentification de la banque (3-D Secure)
    toast('🔒 Carte réservée : vous serez débité seulement quand la demande sera acceptée.'); return false;
  } catch (e) {
    if (e.code === 'carte_requise') { toast('Enregistrez d’abord votre carte (Profil, Moyens de paiement).', true); aller('#/compte/paiement'); return true; }
    toast(e.message && !/FunctionsFetch|Failed to fetch/.test(e.message) ? e.message : 'Le paiement par carte n’a pas pu démarrer. Vous pourrez le relancer depuis votre commande.', true); return false;
  }
}
// carte enregistrée : saisie sur la page hébergée de Stripe, jamais chez nous
async function enregistrerCarte() {
  const d = await appelPaiement({ action: 'carte' });
  if (!urlBanque(d?.url)) throw new Error('Adresse de paiement invalide');
  location.href = d.url;
}
const retirerCarte = () => appelPaiement({ action: 'carte_retirer' });
// sous « Payer par carte » du formulaire : la carte enregistrée, ou le moyen de l'enregistrer (l'option est grisée tant qu'il n'y en a pas)
async function remplirCarte(el) {
  const c = moi ? await q(sb.rpc('woulib_ma_carte')).catch(() => null) : null, i = el.closest('label')?.querySelector('input');
  if (c?.carte) el.textContent = `${(c.marque || 'Carte').replace(/^./, x => x.toUpperCase())} •••• ${c.last4}`;
  else { el.innerHTML = '<a href="#/compte/paiement">Enregistrer ma carte d’abord</a>'; if (i) { i.disabled = true; i.checked = false; i.closest('fieldset')?.querySelector('input[value="especes"]')?.click(); } }
}
new MutationObserver(() => document.querySelectorAll('[data-carte-info]:not([data-pret])').forEach(el => { el.dataset.pret = '1'; remplirCarte(el); })).observe(document.documentElement, { childList: true, subtree: true });
// phrase d'état d'un paiement (commande, colis ou course : mêmes colonnes)
function libellePaiement(o, remise) {
  const m = MODES_P[o.paiement] || MODES_P.especes;
  if (o.paiement_statut === 'paye') return `✓ Payé · ${m[1].toLowerCase()}`;
  if (o.paiement === 'en_ligne') return { autorise: '🔒 Carte réservée : débitée quand la demande est acceptée', libere: 'Rien n’a été débité (réservation annulée)', rembourse: '↩️ Remboursé' }[o.paiement_statut] || '🔒 Carte à réserver';
  return { especes: `💶 Espèces ${remise || 'à la remise'}`, carte_livreur: '💳 Carte bancaire au livreur, à la remise', virement: '🏦 Virement : en attente de réception par le commerçant', en_ligne: '🔒 Paiement en ligne : à régler' }[o.paiement] || m[1];
}
const puceP = o => `<span class="pai-puce ${['paye', 'autorise', 'libere', 'rembourse'].includes(o.paiement_statut) ? 'ok' : 'due'}">${esc(libellePaiement(o))}</span>`;
// bouton « Payer maintenant » (suivi du client) quand le paiement en ligne n'est pas encore passé
const boutonPayer = (type, o) => actif() && o.paiement === 'en_ligne' && o.paiement_statut === 'a_encaisser' && !['annulee', 'refusee', 'annule', 'expiree'].includes(o.statut)
  ? `<div class="panneau pai-payer"><b>🔒 Carte à réserver</b><small class="muted">Rien n’est débité maintenant : seulement quand la demande est acceptée.</small><button class="btn btn-p" data-payer="${type}:${o.id}">Réserver ${eur(o.total ?? o.prix ?? o.prix_estime)} sur ma carte</button></div>` : '';
document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-payer]'); if (!b) return; const [type, id] = b.dataset.payer.split(':'); b.disabled = true;
  if (!await payerEnLigne(type, id)) b.disabled = false;
});
addEventListener('hashchange', () => { if (/[?&]paiement=ok/.test(location.hash)) toast('Merci ! Votre réservation est en cours de confirmation.'); });

// ---------------------------------------------------------------- encaissement par le livreur / chauffeur
const itineraires = (lat, lng, adr) => {
  const g = lat != null ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}` : adr ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(adr)}` : null;
  const w = lat != null ? `https://waze.com/ul?ll=${lat},${lng}&navigate=yes` : adr ? `https://waze.com/ul?q=${encodeURIComponent(adr)}&navigate=yes` : null;
  return (g ? `<a class="btn btn-s" href="${g}" target="_blank" rel="noopener">🧭 Google Maps</a>` : '') + (w ? `<a class="btn btn-s" href="${w}" target="_blank" rel="noopener">Waze</a>` : '');
};
const htmlEncaissement = (it, typ) => {
  const du = Number(it.a_encaisser) > 0;
  return `<div class="enc ${du ? 'due' : 'ok'}" data-typ="${typ}" data-id="${it.id}"><div><b>${du ? `À encaisser : ${eur(it.a_encaisser)}` : it.paiement_statut === 'paye' ? '✓ Encaissé / payé' : 'Rien à encaisser'}</b>
    <small>${esc(libellePaiement(it))}${it.paiement === 'virement' || it.paiement === 'en_ligne' ? ' : le client a déjà réglé, ne demandez rien' : ''}</small></div>
    ${du && ['recuperee', 'livree'].includes(it.statut) ? `<div class="actions"><button class="btn btn-s btn-ok" data-enc="especes">💶 Espèces reçues</button><button class="btn btn-s btn-ok" data-enc="carte_livreur">💳 Carte payée</button></div>` : du ? '<small>Vous pourrez confirmer l’encaissement après avoir récupéré la commande.</small>' : ''}</div>`;
};
async function infoMission(id) {
  const t = await q(sb.rpc('livreur_tableau')).catch(() => null);
  return t ? [...t.acceptees, ...t.en_cours, ...t.terminees].find(x => x.id === id) : null;
}
document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-enc]'); if (!b) return; const z = b.closest('.enc'); b.disabled = true;
  try {
    const m = await q(sb.rpc('confirmer_encaissement', { typ: z.dataset.typ, oid: z.dataset.id, mode_reel: b.dataset.enc }));
    toast(Number(m) > 0 ? `✅ ${eur(m)} encaissés, c’est noté.` : 'Déjà enregistré.');
    const it = await infoMission(z.dataset.id); if (it) z.outerHTML = htmlEncaissement(it, z.dataset.typ);
  } catch (err) { toast(erreur(err), true); b.disabled = false; }
});
// bloc de la page de mission (livraison de repas) : récupère les infos de paiement avec le tableau
async function blocMission(id, typ) {
  if (!actif()) return '';
  const it = await infoMission(id); return it ? htmlEncaissement(it, typ || 'livraison') : '';
}

// ---------------------------------------------------------------- partage de la position (accord obligatoire)
async function blocPartage() {
  if (!actif() || !moi) return '';
  const r = await q(sb.from('partage_position').select('accepte').maybeSingle()).catch(() => null);
  return `<label class="partage-p"><input type="checkbox" id="partagePos" ${r?.accepte ? 'checked' : ''}><span><b>Apparaître sur la carte</b><small>Quand vous êtes en ligne, un point approximatif (environ 500 m, sans nom) s’affiche pour le public. Retirable à tout moment. <a href="conditions-livreurs.html" target="_blank" rel="noopener">En savoir plus</a></small></span></label>`;
}
document.addEventListener('change', async ev => {
  if (ev.target.id !== 'partagePos') return; const c = ev.target;
  try { await q(sb.rpc('regler_partage', { accepte_p: c.checked })); toast(c.checked ? 'Vous apparaîtrez sur la carte quand vous êtes en ligne.' : 'Votre position n’est plus partagée.'); }
  catch (err) { c.checked = !c.checked; toast(erreur(err), true); }
});

// ---------------------------------------------------------------- carte en direct (Trajets et Colis) : seulement les personnes en ligne ayant accepté, point arrondi, masqué après 2 min
const LIVE = { livreur: ['🛵', 'Livreur en ligne'], vtc: ['🚗', 'Chauffeur VTC'], taxi: ['🚕', 'Taxi'] };
function carteLive(L, carte, terr, opt = {}) {
  if (!actif() || !L || !carte) return () => {};
  const roles = opt.roles || ['livreur', 'vtc', 'taxi'], calque = L.layerGroup().addTo(carte);
  const mk = (h, cls, titre) => L.divIcon({ className: 'mk ' + cls, html: `<span title="${esc(titre)}">${h}</span>`, iconSize: [32, 32], iconAnchor: [16, 16] });
  let arrete = false;
  const rafraichir = async () => {
    if (arrete || !document.body.contains(carte.getContainer())) { arrete = true; clearInterval(t); return; }
    if (document.hidden) return;
    const pos = await q(sb.from('carte_live').select('role, lat, lng').eq('territoire', terr).in('role', roles).limit(300)).catch(() => null);
    if (arrete) return; calque.clearLayers();
    const n = {}; (pos || []).forEach(p => { n[p.role] = (n[p.role] || 0) + 1; L.marker([p.lat, p.lng], { icon: mk(LIVE[p.role][0], 'mk-live mk-' + p.role, LIVE[p.role][1]), keyboard: false }).bindTooltip(LIVE[p.role][1] + ' (position approximative)').addTo(calque); });
    if (opt.legende && $(opt.legende)) {
      const court = { livreur: 'livreur en ligne', vtc: 'VTC', taxi: 'taxi' };
      const l = roles.filter(r => LIVE[r]).map(r => `<span title="${esc(LIVE[r][1])}">${LIVE[r][0]} ${n[r] || 0} ${court[r]}${r === 'livreur' && (n[r] || 0) > 1 ? 's' : ''}</span>`);
      $(opt.legende).innerHTML = roles.length === 1 && roles[0] === 'livreur' && !n.livreur ? '<span>Les livreurs sont prévenus dès votre envoi</span>' : l.join('');
      $(opt.legende).title = 'Positions approximatives, actualisées toutes les 15 secondes';
    }
  };
  const t = setInterval(rafraichir, 15000); rafraichir();
  return () => { arrete = true; clearInterval(t); calque.remove(); };
}
// ---------------------------------------------------------------- espace livreur : tout voir au même endroit
const ST_M = { acceptee: ['ok', 'Vers le retrait'], au_restaurant: ['ok', 'Sur place'], recuperee: ['ok', 'En livraison'], livree: ['gris', 'Terminée'], echec: ['ko', 'Non livrée'], annulee: ['ko', 'Annulée'] };
let ongletLv = 'dispo', minLv = null;
const lienMission = m => (m.type === 'colis' ? '#/colis/' : '#/livraison/') + m.id;
const etape = (lettre, titre, p) => `<div class="lv-etape"><i aria-hidden="true">${lettre}</i><div><b>${esc(titre)}</b>${p.nom ? ` · ${esc(p.nom)}` : ''}<div class="petit">${esc([p.adresse, p.commune].filter(Boolean).join(', ') || 'Adresse non précisée')}${p.note ? `<br>📝 ${esc(p.note)}` : ''}</div>
  <div class="actions">${itineraires(p.lat, p.lng, [p.adresse, p.commune].filter(Boolean).join(', '))}${p.telephone ? `<a class="btn btn-s" href="tel:${esc(p.telephone)}">📞 ${esc(p.telephone)}</a>` : ''}</div></div></div>`;
// ce que gagne le livreur (calculé en SQL : lancement.sql) ; repas de Woolib Maison = commission sur les articles + 100 % des frais de livraison et du pourboire
const pctL = x => String(Number(x)).replace('.', ',');
const regleGain = m => m.maison && m.commission_pct != null ? `<p class="muted petit lv-regle">${pctL(m.commission_pct)} % des articles + ${eur(m.frais_part)} de livraison et pourboire</p>` : '';
// bouton « Prendre la photo d'arrivée » directement dans la carte d'une mission en cours (preuves.js remplit l'emplacement ; rien si preuves.sql n'est pas installé)
const blocPreuve = m => m.statut === 'recuperee' ? `<div class="preuve-bloc" data-preuve="${m.type === 'colis' ? 'colis' : 'livraison'}" data-id="${m.id}" data-role="livreur" data-statut="${m.type === 'colis' ? 'recupere' : 'recuperee'}"></div>` : '';
function carteMission(m, avecEncaisser) {
  return `<article class="lv-c"><header><span class="lv-type">${m.type === 'colis' ? '📦 Colis' : '🍱 Repas'}</span>${tag(ST_M[m.statut] || ['gris', m.statut])}<b class="lv-gain">Vous gagnez ${eur(m.gain)}</b></header>${regleGain(m)}
    <h3>${esc(m.titre)}${m.articles > 1 ? ` <small>· ${m.articles} articles</small>` : ''}</h3>${m.distance_km != null ? `<p class="muted petit" style="margin:0 0 6px">Trajet ${String(m.distance_km).replace('.', ',')} km</p>` : ''}
    ${htmlEncaissement(m, m.type === 'colis' ? 'colis' : 'livraison')}${blocPreuve(m)}${etape('A', 'Retrait', m.de)}${m.vers ? etape('B', 'Livraison', m.vers) : ''}
    <div class="actions"><a class="btn btn-p" href="${lienMission(m)}">Ouvrir la mission</a></div></article>`;
}
const carteDispo = m => `<article class="lv-c"><header><span class="lv-type">${m.type === 'colis' ? '📦 Colis' : '🍱 Repas'}</span><b class="lv-gain">Vous gagnez ${eur(m.gain)}</b></header>${regleGain(m)}
  <h3>${esc(m.titre)}</h3><p class="petit" style="margin:0">${esc(m.de_commune || '')} → ${esc(m.vers_commune || '?')}</p>
  <p class="muted petit" style="margin:2px 0 8px">${m.jusqu != null ? `à ${m.jusqu} km de vous · ` : ''}${m.distance_km != null ? `trajet ${String(m.distance_km).replace('.', ',')} km · ` : ''}${m.articles || 1} article(s)</p>
  <div class="enc ${Number(m.a_encaisser) > 0 ? 'due' : 'ok'}"><div><b>${Number(m.a_encaisser) > 0 ? `À encaisser : ${eur(m.a_encaisser)}` : 'Rien à encaisser'}</b><small>${esc(libellePaiement({ paiement: m.paiement, paiement_statut: 'a_encaisser' }))}</small></div></div>
  <div class="actions"><button class="btn btn-p" data-lv-prendre="${m.type}:${m.id}">Accepter</button></div></article>`;
const vide = (i, t, s) => `<div class="vide-etat"><div class="ico">${i}</div><h3>${t}</h3><p class="muted">${s}</p></div>`;

APP.pages.livreur = async () => {
  if (!moi) return vue(`<section class="hero"><div class="wrap"><div class="press">🛵 Livreurs</div><h1>Votre espace livreur</h1><p>Connectez-vous pour voir vos missions.</p><div class="actions"><a class="btn btn-p" href="#/connexion?retour=%23%2Flivreur">Connexion</a></div></div></section>`);
  await chargerRegistre(); if (!actif()) return rediriger('#/chauffeur');
  const dessiner = async () => {
    let t; try { t = await q(sb.rpc('livreur_tableau')); } catch (e) { return rediriger('#/chauffeur'); }
    const af = await q(sb.rpc('woulib_mon_etat_missions')).catch(() => null);   // antifraude.sql (absent tant que non installé)
    const alerteAf = !af ? '' : (af.missions_suspendues ? `<div class="panneau lv-rev" role="alert"><b>⛔ Missions suspendues : contactez Woolib</b><div><span>${esc(af.motif || '')}</span></div></div>` : '')
      + (af.especes_suspendues ? `<div class="panneau lv-rev" role="alert"><b>💶 Missions en espèces suspendues : reversez ${eur(af.dette)}</b><div><span>Plafond ${eur(af.plafond)}. Dès que le restaurant confirme avoir reçu la somme, les missions en espèces reviennent.</span></div></div>` : '');
    const part = await blocPartage();
    partagerPosition(t.en_ligne || t.acceptees.length > 0 || t.en_cours.length > 0);
    const onglets = [['dispo', 'À prendre', t.disponibles.length], ['acceptees', 'Acceptées', t.acceptees.length], ['cours', 'En cours', t.en_cours.length], ['fin', 'Terminées', t.terminees.length]];
    const liste = { dispo: t.disponibles.length ? t.disponibles.map(carteDispo).join('') : (t.en_ligne ? vide('🛵', 'Aucune mission pour l’instant', 'Vous serez prévenu dès qu’un restaurant ou un client en publie une près de vous.') : vide('⚪', 'Vous êtes hors ligne', 'Passez en ligne pour recevoir des missions.')),
      acceptees: t.acceptees.length ? t.acceptees.map(m => carteMission(m)).join('') : vide('📋', 'Rien d’accepté', 'Les missions que vous acceptez apparaissent ici.'),
      cours: t.en_cours.length ? t.en_cours.map(m => carteMission(m)).join('') : vide('🚀', 'Aucune livraison en cours', 'Une fois la commande récupérée, elle passe ici.'),
      fin: t.terminees.length ? t.terminees.map(m => `<div class="lv-fin"><div><b>${esc(m.titre)}</b><small>${esc(m.type === 'colis' ? 'Colis' : 'Repas')} · ${esc(jourHeure(m.fin_at || m.maj_at))} · ${esc(libellePaiement(m))}</small></div><b>${m.statut === 'livree' ? '+ ' + eur(m.gain) + (m.maison && m.commission_pct != null ? ` <small class="muted">${pctL(m.commission_pct)} %</small>` : '') : tag(ST_M[m.statut])}</b></div>`).join('') : vide('🏁', 'Pas encore de mission terminée', 'Vos 30 derniers jours s’afficheront ici.') }[ongletLv];
    vue(`<div class="wrap lv-p"><div class="lv-tete"><div><h1>Espace livreur</h1><small class="muted">${esc(t.territoire)}</small></div>
      <button class="lv-onoff ${t.en_ligne ? 'on' : ''}" id="lvOnOff" aria-pressed="${t.en_ligne}"><span class="pt"></span>${t.en_ligne ? 'En ligne' : 'Hors ligne'}</button></div>
      ${part}
      <div class="lv-gains"><div><small>Aujourd’hui</small><b>${eur(t.gains.jour)}</b><span>${t.gains.nb_jour} livraison${t.gains.nb_jour > 1 ? 's' : ''}</span></div><div><small>7 derniers jours</small><b>${eur(t.gains.semaine)}</b><span>${t.gains.nb_semaine} livraison${t.gains.nb_semaine > 1 ? 's' : ''}</span></div></div>
      ${alerteAf}
      ${t.a_reverser?.length ? `<div class="panneau lv-rev"><b>💶 À remettre aux restaurants</b>${t.a_reverser.map(x => `<div><span>${esc(x.nom)}</span><b>${eur(x.montant)}</b></div>`).join('')}</div>` : ''}
      <div class="lv-onglets" role="tablist">${onglets.map(([k, n, c]) => `<button role="tab" aria-selected="${k === ongletLv}" data-lv-onglet="${k}">${n}${c ? `<i>${c}</i>` : ''}</button>`).join('')}</div>
      <div class="lv-liste">${liste}</div>
      <p class="muted petit">${t.taux_commission != null ? `<b>Votre rémunération</b> : sur les repas de Woolib Maison, ${pctL(t.taux_commission)} % du montant des articles, plus 100 % des frais de livraison et des pourboires. Le taux est montré sur chaque course avant d’accepter, puis figé à la livraison. Vous êtes indépendant : vous gérez vos charges. ` : 'Gains calculés par Woolib (frais de livraison, colis). '}<a href="#/chauffeur">Espace chauffeur complet</a> · <a href="conditions-livreurs.html" target="_blank" rel="noopener">Conditions livreurs</a></p></div>`);
  };
  await dessiner();
  $('#app').onclick = async ev => {
    const o = ev.target.closest('[data-lv-onglet]'), p = ev.target.closest('[data-lv-prendre]'), s = ev.target.closest('#lvOnOff');
    try {
      if (o) { ongletLv = o.dataset.lvOnglet; return dessiner(); }
      if (s) { s.disabled = true; await q(sb.from('chauffeurs').update({ disponible: s.getAttribute('aria-pressed') !== 'true' }).eq('id', moi.id)); return dessiner(); }
      if (p) {
        p.disabled = true; const [type, id] = p.dataset.lvPrendre.split(':');
        if (type === 'colis') { await q(sb.rpc('accepter_colis', { cid: id })); toast('📦 Colis accepté !'); return aller('#/colis/' + id); }
        const lid = await q(sb.rpc('accepter_livraison', { lid: id })); toast('🛵 Livraison acceptée !'); return aller('#/livraison/' + lid);
      }
    } catch (err) { toast(erreur(err), true); dessiner().catch(() => {}); }
  };
  clearInterval(minLv); minLv = setInterval(() => { if (location.hash.startsWith('#/livreur') && !document.hidden && !enSaisie()) dessiner().catch(() => {}); else if (!location.hash.startsWith('#/livreur')) clearInterval(minLv); }, 10000);
};

// 03/12 : le covoiturage est retiré de l'interface (aucun bénéfice possible) ; l'ancienne adresse renvoie vers Trajets. La base reste telle quelle.
APP.pages.covoiturage = () => rediriger('#/bouger');

// ---------------------------------------------------------------- acceptation des conditions livreurs / commerçants (appelée après l'inscription)
const accepterDocument = (doc, obj, id) => actif() ? q(sb.rpc('accepter_document', { doc, obj: obj || null, obj_id: id || null })).catch(() => {}) : Promise.resolve();
const htmlCondPro = doc => `<label class="pai-cgv"><input type="checkbox" name="cond_pro" required><span>J’ai lu et j’accepte les <a href="${doc === 'livreurs' ? 'conditions-livreurs.html' : 'conditions-commercants.html'}" target="_blank" rel="noopener">conditions ${doc === 'livreurs' ? 'des livreurs et chauffeurs' : 'des commerçants et restaurants'}</a>.</span></label>`;

Object.assign(window, { htmlEncaissement, htmlPaiement, htmlCgv, appliquerPaiement, payerEnLigne, enregistrerCarte, retirerCarte, libellePaiement, puceP, boutonPayer, blocMission, blocPartage, carteLive, accepterDocument, htmlCondPro, itineraires });
})();
