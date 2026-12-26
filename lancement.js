/* Woolib — mode lancement (lancement.sql) : page « Bientôt sur Woolib », Food au lancement (Woolib Maison), réglages et relevé des livreurs pour l'administration.
   Tout reste caché tant que lancement.sql n'est pas installé (LANC, testé dans chargerRegistre d'app.js). Interrupteurs, prix, commission : calculés et contrôlés en SQL.
   Code entouré d'une IIFE (portée globale partagée) ; seules pageBientot() et pageMaison() sont utilisées par les autres fichiers. */
(() => {
'use strict';

// ce qui arrive, module par module (texte honnête : rien d'inventé)
const BT = {
  restaurants: { ico: 'manger', titre: 'Les restaurants', accroche: 'Les restaurants, snacks, boulangeries et traiteurs de chez nous, livrés par Woolib.',
    liste: ['Les cartes de vos adresses préférées', 'Livraison ou à emporter, avec le suivi de votre commande', 'Des professionnels vérifiés avant leur mise en ligne'] },
  courses: { ico: 'commerce', titre: 'L’épicerie', accroche: 'L’épicerie, les fruits et légumes, les boissons : livrés comme un repas.',
    liste: ['Les rayons des supérettes et épiceries du coin', 'Une recherche par produit', 'Livraison à domicile ou retrait en magasin'] },
  commerce: { ico: 'commerce', titre: 'Le commerce', accroche: 'Les boutiques de votre quartier, réunies dans une seule appli.',
    liste: ['Boissons, dépannage, produits locaux', 'Vos commandes suivies comme un repas', 'Les commerçants vérifiés par Woolib'] },
  colis: { ico: 'colis', titre: 'Colis', accroche: 'Envoyez un colis ou un document : un coursier vérifié le récupère et le livre.',
    liste: ['Le prix affiché avant d’envoyer, selon la distance et la taille', 'Un code de remise pour que le colis arrive entre les bonnes mains', 'Le suivi du coursier en direct'] },
  mobility: { ico: 'bouger', titre: 'Se déplacer', accroche: 'VTC, taxi et GPS avec alertes route, aux Antilles.',
    liste: ['Des chauffeurs vérifiés, le prix avant de partir', 'Le GPS qui partage les alertes route'] }
};
const ORDRE = ['restaurants', 'courses', 'commerce', 'colis', 'mobility'];
const HORS_CAT = ['restaurants', 'courses', 'commerce'];   // catalogue unique : ces modules n'existent plus
const ferme = m => !modOn(m) && !(CATALOGUE && HORS_CAT.includes(m));

// Qui est déjà inscrit à l'alerte (avec compte seulement)
const mesInterets = async () => moi ? new Set((await q(sb.from('lancement_interets').select('module')).catch(() => [])).map(x => x.module)) : new Set();
const boutonPrevenir = (m, deja, petit) => `<button type="button" class="btn ${deja ? 'btn-sec' : 'btn-p'} ${petit ? 'btn-s' : ''}" data-prevenir="${m}" aria-pressed="${deja}">${deja ? 'Vous serez prévenu · annuler' : 'Me prévenir'}</button>`;

async function basculerAlerte(b) {
  if (!exigeCompte()) return;
  const m = b.dataset.prevenir, oui = b.getAttribute('aria-pressed') !== 'true';
  b.disabled = true;
  try {
    await q(sb.rpc('woulib_me_prevenir', { m, oui }));
    b.outerHTML = boutonPrevenir(m, oui, b.classList.contains('btn-s'));
    toast(oui ? 'C’est noté : vous serez prévenu à l’ouverture.' : 'Alerte retirée.');
  } catch (e) { b.disabled = false; toast(e.message || 'Impossible pour le moment', true); }
}

// page d'un module éteint (ou, sans module, la liste de tout ce qui arrive)
async function pageBientot(m) {
  await lancementPret(); if (CATALOGUE && HORS_CAT.includes(m)) return rediriger('#/manger');
  const f = BT[m];
  if (m && f && !ferme(m)) return rediriger(m === 'colis' ? '#/express' : m === 'mobility' ? '#/bouger' : m === 'commerce' ? '#/commerce' : '#/manger' + (m === 'courses' ? '?rub=courses' : ''));
  const deja = await mesInterets();
  const retourMaison = modOn('maison') ? `<a class="btn btn-sec" href="#/manger">Voir le menu Woolib Maison</a>` : '';
  if (f) {
    vue(`<div class="wrap bientot"><section class="bt-hero"><span class="bt-ico" aria-hidden="true">${ICO[f.ico]}</span><em>Bientôt sur Woolib</em><h1>${esc(f.titre)}</h1><p>${esc(f.accroche)}</p></section>
      <section class="bt-quoi" aria-label="Ce qui arrive"><h2>Ce qui arrive</h2><ul>${f.liste.map(x => `<li>${ICO.coche}<span>${esc(x)}</span></li>`).join('')}</ul></section>
      <div class="bt-actions">${boutonPrevenir(m, deja.has(m))}${retourMaison}</div>
      <p class="muted petit bt-note">${moi ? 'Vous recevrez une notification dès l’ouverture.' : 'Connectez-vous pour être prévenu dès l’ouverture.'}</p>
      <p class="petit"><a href="#/bientot">Voir tout ce qui arrive</a></p></div>`);
  } else {
    const l = ORDRE.filter(ferme);
    vue(`<div class="wrap bientot"><section class="bt-hero"><span class="bt-ico" aria-hidden="true">${ICO.bientot}</span><em>Au lancement</em><h1>Bientôt sur Woolib</h1>
      <p>Nous commençons par la cuisine de Woolib. Le reste arrive pas à pas : dites-nous ce qui vous intéresse, on vous prévient dès l’ouverture.</p></section>
      ${l.length ? `<div class="bt-liste">${l.map(k => `<article class="bt-carte"><a href="#/bientot/${k}" class="bt-lien"><span class="bt-ico petit" aria-hidden="true">${ICO[BT[k].ico]}</span><span><b>${esc(BT[k].titre)}</b><small>${esc(BT[k].accroche)}</small></span>${ICO.droite}</a>
        ${boutonPrevenir(k, deja.has(k), true)}</article>`).join('')}</div>` : `<div class="vide-etat"><h3>Tout est ouvert</h3><p class="muted">Rien ne manque : Woolib est complet.</p><a class="btn btn-p" href="#/manger">Commander</a></div>`}
      <div class="bt-actions">${retourMaison}</div></div>`);
  }
  $('#app').onclick = e => { const b = e.target.closest('[data-prevenir]'); if (b) basculerAlerte(b); };
}
APP.pages.bientot = m => pageBientot(m);
globalThis.pageBientot = pageBientot;

// ---------------------------------------------------------------- Food au lancement : la carte de Woolib Maison (plats, boissons, desserts à prix fixes)
const GROUPES = [['plats', 'Plats', ['plat', 'menu', 'entree', 'accompagnement']], ['boissons', 'Boissons', ['boisson']], ['desserts', 'Desserts', ['dessert']]];
const RUBS_L = [['maison', 'Plats maison', 'maison', '#/manger?rub=maison'], ['restaurants', 'Restaurants', 'couvert', null], ['courses', 'Épicerie', 'panier', '#/manger?rub=courses']];
// les trois parties de Food : celles qui ne sont pas ouvertes restent visibles, marquées « Bientôt »
const navRubs = actif => RUBS_L.map(([k, t, ic, h0]) => { const on = k === actif, off = ferme(k), h = h0 || (off ? '#/manger?rub=restaurant' : '#/manger');   // Restaurants : la page Food d'avant (fermée : sa page « Bientôt »)
  return `<a href="${h}" class="${on ? 'on' : ''} ${off ? 'bientot-p' : ''}" ${on ? 'aria-current="page"' : ''}>${UIF.ic(ic, 26)}<span>${t}</span>${off ? '<em>Bientôt</em>' : ''}</a>`; }).join('');
globalThis.navRubsLancement = navRubs;

const lignePlat = p => { const k = UIF.rayon(p.categorie || 'plat'); return `<div class="prod-c mz-plat"><a class="prod-a" href="#/resto/${p.restaurant_id}?plat=${p.id}"><span class="prod-i" data-ic="${k}">${UIF.img(p.photo, k, 160, 160)}</span>
  <span class="prod-t"><b>${esc(p.nom)}</b>${p.description ? `<small>${esc(p.description)}</small>` : ''}<span class="prix">${eur(p.prix)}</span></span></a>
  <button type="button" class="plus-c" data-ajout="${p.id}" aria-label="Ajouter ${esc(p.nom)} au panier">+</button></div>`; };

async function pageMaison() {
  const terr = territoireActif();
  vue(`<div class="wrap page-manger page-maison-l"><h1 class="sr-seul">Food</h1>
    <button type="button" class="adr-haut" id="adrHaut" aria-label="Changer de territoire, actuellement ${esc(terr)}">${UIF.ic('pin', 20)}<b>${esc(terr)}</b>${UIF.ic('bas', 18)}</button>
    ${blocInstallation()}<div id="enCours"></div>
    <nav class="rubs" id="rubs" aria-label="Les trois parties de Food">${navRubs('maison')}</nav>
    <div id="mz"><span class="sq-carte" aria-hidden="true"><span class="sq-img"></span><span class="sq-l"></span><span class="sq-l c"></span></span></div></div>`);
  $('#adrHaut').addEventListener('click', choisirTerritoire);
  const id = LANC?.maison_id;
  const fiche = id ? await q(sb.from('restaurants').select('*').eq('id', id).maybeSingle()).catch(() => null) : null;
  const plats = fiche ? (await q(sb.from('plats').select('*').eq('restaurant_id', fiche.id).eq('dispo', true).order('ordre').order('created_at').limit(120)).catch(() => [])).filter(p => p.stock == null || p.stock > 0) : [];
  if (!$('#mz')) return;
  if (!fiche || !plats.length) {
    $('#mz').innerHTML = `<div class="vide-etat mz-vide"><span class="ico">${ICO.manger}</span><h3>Le menu arrive bientôt</h3>
      <p class="muted">Notre cuisine prépare sa carte : plats créoles, boissons et desserts faits maison, à prix fixes. Revenez très vite !</p>
      <a class="btn btn-sec" href="#/bientot">Voir ce qui arrive</a></div>`;
    return;
  }
  const e = etatOuverture(fiche), jour = plats.find(p => p.plat_du_jour);
  const groupes = GROUPES.map(([k, t, cats]) => [k, t, plats.filter(p => cats.includes(p.categorie) && p !== jour)]).filter(g => g[2].length);
  const fraisTxt = fiche.livraison ? (Number(fiche.frais_livraison) ? `Livraison ${eur(fiche.frais_livraison)}` : 'Livraison offerte') : 'À emporter';
  $('#mz').innerHTML = `<section class="mz-hero"><span class="mz-img ph-w t-food" data-ic="${UIF.cuisine(fiche.cuisine)}">${UIF.img(fiche.photo, UIF.cuisine(fiche.cuisine), 640, 360, true)}</span>
      <div class="mz-txt"><em>La cuisine de Woolib</em><h2>${esc(fiche.nom)}</h2><p>${esc(fiche.description || 'Plats créoles, boissons et desserts faits maison.')}</p>
      <div class="mz-infos"><span class="${e.ouvert ? 'ouv' : 'fer'}">${e.ouvert ? 'Ouvert' : 'Fermé pour le moment'}${e.texte ? ' · ' + esc(e.texte) : ''}</span><span>${fiche.delai_min} min</span><span>${fraisTxt}</span></div></div></section>
    ${jour ? `<section class="section"><h2>Le plat du jour</h2>${lignePlat(jour)}</section>` : ''}
    ${groupes.length > 1 ? `<nav class="puces mz-chips" aria-label="Rubriques">${groupes.map(([k, t]) => `<button type="button" data-sec="${k}">${t}</button>`).join('')}</nav>` : ''}
    ${groupes.map(([k, t, l]) => `<section class="section mz-sec" id="mz-${k}"><h2>${t}</h2><div class="mz-liste">${l.map(lignePlat).join('')}</div></section>`).join('')}
    <p class="petit muted mz-note">Prix fixes, payables à la livraison ou en ligne selon les moyens ouverts. Les commandes se règlent à l’étape suivante.</p>`;
  $('#app').onclick = ev => {
    const s = ev.target.closest('[data-sec]'); if (s) return document.getElementById('mz-' + s.dataset.sec)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    ajoutRapide(ev, plats);
  };
  afficherPanierFlottant(); afficherEnCours('commandes').catch(() => {});
}
globalThis.pageMaison = pageMaison;

// ---------------------------------------------------------------- administration : modules, Woolib Maison, taux du livreur, relevé par semaine
const MOD_L = { maison: 'Plats maison de Woolib', restaurants: 'Restaurants (tiers)', courses: 'Épicerie', commerce: 'Commerce (boutiques tierces)', colis: 'Colis', mobility: 'Se déplacer (VTC, taxi)' };
const jjmm = d => String(d).slice(8, 10) + '/' + String(d).slice(5, 7);
APP.pages.lancement = async () => {
  if (!moi) return exigeCompte();
  if (profil?.role !== 'admin') return rediriger('#/');
  await chargerRegistre();
  if (!LANC) return vue('<div class="wrap vide-etat" style="margin-top:30px"><h3>Mode lancement non installé</h3><p class="muted">La base n’a pas encore le fichier lancement.sql.</p></div>');
  const dessiner = async () => {
    const [d, rel] = await Promise.all([q(sb.rpc('woulib_lancement_admin')), q(sb.rpc('releve_livreurs', { nb_semaines: 6 }))]);
    const mf = d.maison_fiche;
    vue(`<div class="wrap page-pro lancement-adm" style="max-width:760px"><a href="#/compte" class="retour-l" style="display:inline-flex">Mon compte</a><h1>Lancement et livreurs</h1>
      <section class="panneau"><h2>Ce qui est ouvert</h2><p class="muted petit">Remettre un module en service = cocher la case. Rien n’est supprimé ; les pages fermées montrent « Bientôt sur Woolib ».</p>
        ${Object.keys(MOD_L).filter(k => !(CATALOGUE && HORS_CAT.includes(k))).map(k => `<label class="coche lc-mod"><input type="checkbox" data-mod="${k}" ${d[k] ? 'checked' : ''}> <span><b>${CATALOGUE && k === 'maison' ? 'Manger : le catalogue Woolib' : MOD_L[k]}</b>${d.interets?.[k] ? `<small>${d.interets[k]} personne${d.interets[k] > 1 ? 's' : ''} à prévenir</small>` : ''}</span></label>`).join('')}</section>
      <section class="panneau"><h2>Woolib Maison</h2>${mf ? `<p><b>${esc(mf.nom)}</b> · ${mf.statut === 'publie' ? 'publiée' : esc(mf.statut)} · ${mf.ouvert ? 'ouverte' : 'fermée'} · ${mf.plats} article${mf.plats > 1 ? 's' : ''} en ligne</p>
        <div class="actions"><a class="btn btn-p" href="#/pro/menu/${mf.id}">Saisir ou modifier le menu</a><a class="btn btn-sec" href="#/pro">Ouvrir ou fermer, commandes</a></div>
        <p class="muted petit">Prix fixes saisis ici : plats, boissons, desserts, plat du jour.</p>`
        : `<p class="muted">Pas encore de fiche : la cuisine de Woolib n’apparaît pas dans Food (« Le menu arrive bientôt »).</p>
        <div class="actions"><button class="btn btn-p" type="button" id="lcCreer">Créer la fiche Woolib Maison</button></div>
        ${d.mes_fiches.length ? `<p class="muted petit">Ou désigner l’une de vos fiches :</p><div class="actions">${d.mes_fiches.map(f => `<button class="btn btn-sec btn-s" type="button" data-definir="${f.id}">${esc(f.nom)}</button>`).join('')}</div>` : ''}`}</section>
      <section class="panneau"><h2>Commission du livreur</h2>
        <p class="muted petit">Sur les repas de Woolib Maison, le livreur gagne ce pourcentage du montant des articles, plus 100 % des frais de livraison et des pourboires. Entre 10 et 40 %. Le taux est figé à la livraison : le changer ne touche pas l’historique.</p>
        <form class="ligne-l" id="lcTaux"><label>Taux (%)<input type="number" name="taux" min="10" max="40" step="0.5" value="${Number(d.taux)}" required></label><button class="btn btn-p btn-s">Enregistrer</button></form></section>
      <section class="panneau"><h2>Relevé des livreurs, par semaine</h2>
        ${rel.length ? rel.map(r => `<article class="lc-rel"><header><b>${esc(r.livreur || 'Livreur')}</b>${r.telephone ? ` <a href="tel:${esc(r.telephone)}">${esc(r.telephone)}</a>` : ''}<span class="muted petit"> · semaine du ${jjmm(r.semaine)} · ${r.nb} livraison${r.nb > 1 ? 's' : ''}</span></header>
          <div class="lc-chiffres"><div><small>Commission</small><b>${eur(r.commission)}</b></div><div><small>Livraison + pourboires</small><b>${eur(r.frais_pourboires)}</b></div><div><small>Total gagné</small><b>${eur(r.gains)}</b></div>
            <div><small>Déjà gardé (espèces, carte)</small><b>${eur(r.garde)}</b></div><div class="${Number(r.a_payer) > 0 ? 'du' : ''}"><small>Woolib doit payer</small><b>${eur(r.a_payer)}</b></div><div><small>Il doit reverser</small><b>${eur(r.a_reverser)}</b></div></div>
          <div class="actions">${r.paye ? '<span class="tag ok">Payé ✓</span>' : `<button class="btn btn-p btn-s" type="button" data-payer="${r.livreur_id}|${r.semaine}">Payé</button>`}</div></article>`).join('')
          : '<p class="muted">Aucune livraison de Woolib Maison sur les six dernières semaines.</p>'}
        <p class="muted petit">« Woolib doit payer » : gains des commandes réglées par virement ou en ligne. Pour les espèces et la carte au livreur, il garde son gain et reverse le reste.</p></section></div>`);
  };
  await dessiner();
  const maj = async fait => { try { await fait(); LANC = await q(sb.rpc('woulib_lancement')); try { localStorage.setItem('wl-lanc', JSON.stringify(LANC)); } catch (e) { /* ignoré */ } nav(); await dessiner(); } catch (e) { toast(e.message || 'Échec', true); await dessiner(); } };
  const a = $('#app');
  a.onchange = e => { const c = e.target.closest('[data-mod]'); if (c) maj(async () => { await q(sb.rpc('woulib_regler', { modules: { [c.dataset.mod]: c.checked } })); toast('Réglage enregistré.'); }); };
  a.onsubmit = e => { if (e.target.id !== 'lcTaux') return; e.preventDefault(); maj(async () => { await q(sb.rpc('woulib_regler', { modules: {}, taux: +e.target.taux.value })); toast('Taux enregistré.'); }); };
  a.onclick = e => {
    const p = e.target.closest('[data-payer]'), df = e.target.closest('[data-definir]');
    if (e.target.closest('#lcCreer')) maj(async () => { await q(sb.rpc('woulib_creer_maison', {})); toast('Fiche Woolib Maison créée : saisissez le menu.'); });
    else if (df) maj(async () => { await q(sb.rpc('woulib_definir_maison', { rid: df.dataset.definir })); toast('Cette fiche est maintenant Woolib Maison.'); });
    else if (p) { const [livreur, sem] = p.dataset.payer.split('|'); maj(async () => { const m = await q(sb.rpc('payer_livreur', { livreur, sem })); toast(Number(m) > 0 ? `Réglé : ${eur(m)}` : 'Semaine marquée payée.'); }); }
  };
};
})();
