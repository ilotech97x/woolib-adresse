/* Woolib — le catalogue unique (#/manger) et la candidature des partenaires (#/candidature). Demande d'Erwan du 26/12 : on commande dans le catalogue Woolib, jamais « chez un restaurant ».
   Actif seulement si catalogue.sql est installé (CATALOGUE, testé dans chargerRegistre d'app.js). Utilise food.js (cartes, panier, ouverture). Prix, stock et totaux : la base.
   IIFE (portée globale partagée) ; seule pageCatalogue() en sort. */
(() => {
'use strict';
// les rayons du catalogue : plusieurs catégories de la base dans un seul mot simple
const RAYONS_C = [['plats', 'Plats', 'bol', ['plat', 'menu', 'entree', 'accompagnement']], ['boissons', 'Boissons', 'cup', ['boisson', 'frais']], ['desserts', 'Desserts', 'cake', ['dessert', 'glace']],
  ['apero', 'Apéro', 'frites', ['apero']], ['epicerie', 'Épicerie', 'sac', ['epicerie', 'maison', 'autre']], ['alcool', 'Bières et alcools', 'cup', ['alcool']]];
const rayonDe = c => (RAYONS_C.find(r => r[3].includes(c)) || RAYONS_C[4])[0];
const nomPrepare = r => r.cuisinier && r.cuisinier !== 'Woolib' ? r.cuisinier : r.nom;

const carteC = (p, r) => { const k = UIF.rayon(p.categorie || 'plat'), e = etatOuverture(r); return `<div class="prod-c mz-plat"><a class="prod-a" href="#/resto/${r.id}?plat=${p.id}"><span class="prod-i" data-ic="${k}">${UIF.img(p.photo, k, 160, 160)}</span>
  <span class="prod-t"><b>${esc(p.nom)}</b>${p.description ? `<small>${esc(p.description)}</small>` : ''}<small class="cat-par">${p.majeur ? '18 ans et plus · ' : ''}Préparé par ${esc(nomPrepare(r))}${e.ouvert ? ` · ${r.delai_min} min` : ` · ${esc(e.texte)}`}</small><span class="prix">${eur(p.prix)}</span></span></a>
  ${e.ouvert ? `<button type="button" class="plus-c" data-ajout="${p.id}" aria-label="Ajouter ${esc(p.nom)} au panier">+</button>` : ''}</div>`; };

// deux cuisines dans le panier = deux livraisons : on le dit, et on ouvre chacune
function paniers(fiches) {
  const z = $('#catPaniers'); if (!z) return;
  const l = fiches.map(r => [r, Object.values(lirePanier(r.id)).reduce((t, x) => t + (x.n > 0 ? x.n : 0), 0)]).filter(x => x[1]);
  z.innerHTML = l.length < 2 ? '' : `<div class="panneau cat-pan"><b>${l.length} livraisons séparées</b><p class="muted petit">Ces articles ne sont pas préparés au même endroit : chaque partie se valide et se livre à part.</p>
    <div class="actions">${l.map(([r, n]) => `<a class="btn btn-s btn-sec" href="#/resto/${r.id}?panier=1">${esc(nomPrepare(r))} · ${n} article${n > 1 ? 's' : ''}</a>`).join('')}</div></div>`;
}

async function pageCatalogue() {
  const p = param(), terr = territoireActif();
  vue(`<div class="wrap page-manger page-cat"><header class="cat-h"><h1>Le catalogue Woolib</h1>
      <button type="button" class="adr-haut" id="adrHaut" aria-label="Changer de territoire, actuellement ${esc(terr)}">${UIF.ic('pin', 20)}<b>${esc(terr)}</b>${UIF.ic('bas', 18)}</button></header>
    ${blocInstallation()}<div id="enCours"></div>
    <form class="rch-form" id="rchForm" role="search" autocomplete="off">${ICO.recherche}<input type="search" name="q" value="${esc(p.q || '')}" maxlength="60" placeholder="Bokit, jus, dessert…" aria-label="Rechercher dans le catalogue"></form>
    <div id="catPaniers"></div><nav class="puces cat-ray" id="catRay" aria-label="Rayons"></nav><p class="cache-visuel" id="catDit" aria-live="polite"></p>
    <div id="cat" aria-busy="true">${'<span class="sq-carte" aria-hidden="true"><span class="sq-l"></span><span class="sq-l c"></span></span>'.repeat(3)}</div></div>`);
  $('#adrHaut').addEventListener('click', choisirTerritoire);
  const fiches = !modOn('maison') ? [] : (await q(sb.from('restaurants').select('*').eq('statut', 'publie').eq('territoire', terr).limit(200))).filter(r => { const e = etatOuverture(r); return e.ouvert || (e.auto && e.texte); });
  const parId = new Map(fiches.map(r => [r.id, r]));
  // la base rend 1000 lignes au plus par demande : par paquets de fiches, pour ne jamais couper le catalogue en silence
  const lots = []; for (let i = 0; i < fiches.length; i += 10) lots.push(fiches.slice(i, i + 10).map(r => r.id));
  const plats = (await Promise.all(lots.map(ids => q(sb.from('plats').select('*').in('restaurant_id', ids).eq('dispo', true).order('ordre').order('created_at').limit(1000))))).flat()
    .filter(x => !finArticle(x) && !(x.majeur && sansLicence(parId.get(x.restaurant_id))));
  if (!$('#cat')) return;
  $('#cat').removeAttribute('aria-busy');
  if (!plats.length) {
    $('#catRay').remove(); $('#rchForm').remove();
    $('#cat').innerHTML = `<div class="vide-etat mz-vide"><span class="ico">${ICO.manger}</span><h3>Le catalogue arrive bientôt en ${esc(terr)}</h3><p class="muted">Rien n’est disponible pour le moment. Revenez un peu plus tard, ou changez de territoire.</p></div>`;
    return afficherEnCours('commandes').catch(() => {});
  }
  plats.sort((a, b) => etatOuverture(parId.get(b.restaurant_id)).ouvert - etatOuverture(parId.get(a.restaurant_id)).ouvert || !!b.plat_du_jour - !!a.plat_du_jour);
  const dispo = RAYONS_C.filter(r => plats.some(x => rayonDe(x.categorie) === r[0]));
  let rayon = dispo.some(r => r[0] === p.rayon) ? p.rayon : '';
  const champ = $('#rchForm').q;
  const dessiner = () => {
    const m = sansAccent(champ.value.trim()), com = sansAccent(p.commune || '');
    const l = plats.filter(x => { const r = parId.get(x.restaurant_id); return (!rayon || rayonDe(x.categorie) === rayon) && (!m || sansAccent(`${x.nom} ${x.description || ''} ${nomPrepare(r)} ${CUISINES[r.cuisine]?.[1] || ''}`).includes(m))
      && (!com || sansAccent(r.commune) === com || !(r.communes_livrees || []).length || r.communes_livrees.some(c => sansAccent(c) === com)); });
    $('#catRay').innerHTML = dispo.length < 2 ? '' : [['', 'Tout'], ...dispo].map(([k, t]) => `<button type="button" data-ray="${k}" class="${k === rayon ? 'on' : ''}" aria-pressed="${k === rayon}">${t}</button>`).join('');
    $('#catDit').textContent = `${l.length} article${l.length > 1 ? 's' : ''}`;
    $('#cat').innerHTML = !l.length ? `<div class="vide-etat"><h3>Rien ne correspond</h3><p class="muted">Essayez un autre mot, ou regardez tout le catalogue.</p><button type="button" class="btn btn-p" data-tout>Tout le catalogue</button></div>`
      : dispo.map(([k, t]) => [k, t, l.filter(x => rayonDe(x.categorie) === k)]).filter(g => g[2].length).map(([k, t, g]) => `<section class="section mz-sec" id="cat-${k}"><h2>${t}</h2><div class="mz-liste cat-liste">${g.map(x => carteC(x, parId.get(x.restaurant_id))).join('')}</div></section>`).join('')
        + (l.some(x => x.majeur) ? `<p class="petit muted">${MODERATION}</p>` : '');
  };
  dessiner(); paniers(fiches);
  let t = 0; champ.addEventListener('input', () => { clearTimeout(t); t = setTimeout(dessiner, 150); });
  $('#rchForm').addEventListener('submit', e => { e.preventDefault(); champ.blur(); dessiner(); });
  $('#app').onclick = ev => {
    const r = ev.target.closest('[data-ray]'); if (r) { rayon = r.dataset.ray; dessiner(); $(`#catRay [data-ray="${rayon}"]`)?.focus(); return; }
    if (ev.target.closest('[data-tout]')) { champ.value = ''; rayon = ''; p.commune = ''; return dessiner(); }
    ajoutRapide(ev, plats); if (ev.target.closest('[data-ajout]')) paniers(fiches);
  };
  afficherPanierFlottant(); afficherEnCours('commandes').catch(() => {});
}
globalThis.pageCatalogue = pageCatalogue;

// ---------------------------------------------------------------- candidature d'un partenaire
const METIERS = { restaurant: 'Restaurant, snack ou traiteur', cuisinier: 'Je cuisine chez moi', commerce: 'Boissons, épicerie ou boutique' };
APP.pages.candidature = async () => {
  await chargerRegistre(); if (!CATALOGUE) return rediriger('#/pros');
  if (!exigeCompte()) return;
  const [c, fiches] = await Promise.all([q(sb.rpc('wl_ma_candidature')), q(sb.from('restaurants').select('id').eq('owner', moi.id).limit(1)).catch(() => [])]);
  if (fiches.length || c?.statut === 'acceptee') return rediriger('#/pro');
  if (c?.statut === 'recue') return vue(`<div class="wrap" style="max-width:640px"><h1>Candidature reçue</h1><div class="panneau"><p><b>${esc(c.entreprise)}</b>, ${esc(METIERS[c.metier].toLowerCase())}</p><p>Nous la lisons, puis nous vous appelons. La réponse arrive aussi dans vos notifications.</p>
    <a class="btn btn-sec" href="#/">Retour à l’accueil</a></div></div>`);
  const m = METIERS[param().metier] ? param().metier : 'restaurant', terr = territoireActif();
  vue(`<div class="wrap" style="max-width:640px"><a href="#/pros" class="retour-l" style="display:inline-flex">Travailler avec Woolib</a><h1>Devenir partenaire</h1>
    <p class="muted">Vos articles entrent dans le catalogue Woolib. Le client commande sur Woolib, vous préparez. Nous choisissons nos partenaires un par un.</p>
    ${c?.statut === 'refusee' ? `<div class="bandeau att"><span><b>Votre dernière candidature n’a pas été retenue.</b><br>${esc(c.motif || '')}</span></div>` : ''}
    <form class="f" id="fCand"><label>Votre activité<select name="metier">${Object.entries(METIERS).map(([k, t]) => `<option value="${k}" ${k === m ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label>Nom de l’activité<input name="entreprise" required minlength="2" maxlength="80" autocomplete="organization"></label>
      <label>SIRET <span class="aide">(14 chiffres)</span><input name="siret" required inputmode="numeric" pattern="([0-9] *){14}" maxlength="20" title="14 chiffres"></label>
      <div class="ligne2"><label>Territoire<select name="territoire" data-villes="villesCand">${optsTerritoires(terr)}</select></label><label>Ville<input name="commune" required minlength="2" maxlength="60" list="villesCand" value="${esc(profil?.commune || '')}">${listeVilles('villesCand', terr)}</label></div>
      <label>Téléphone<input name="telephone" type="tel" required pattern="[0-9 +]{6,20}" autocomplete="tel" value="${esc(contact?.telephone || '')}"></label>
      <label>Que proposez-vous ?<textarea name="message" required minlength="10" maxlength="1000" placeholder="Exemple : plats créoles le midi, 30 repas par jour au Lamentin"></textarea></label>
      <p class="petit muted" style="margin:0">Ces informations servent à étudier votre candidature et à vous répondre. <a href="confidentialite.html">Confidentialité</a></p>
      <p class="art-err" id="errCand" role="alert" hidden></p><button class="btn btn-p">Envoyer ma candidature</button></form></div>`);
  brancherVilles(document.querySelector('#fCand [name=territoire]'), 'villesCand');
  $('#fCand').addEventListener('submit', async ev => {
    ev.preventDefault(); const f = ev.target, b = f.querySelector('button.btn-p'); b.disabled = true;
    try { await q(sb.rpc('wl_candidater', { p: Object.fromEntries(new FormData(f)) })); toast('Candidature envoyée.'); await APP.pages.candidature(); scrollTo(0, 0); }
    catch (err) { const z = $('#errCand'); z.textContent = erreur(err); z.hidden = false; b.disabled = false; }
  });
};
})();
