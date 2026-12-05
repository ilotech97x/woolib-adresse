// Woolib : preuve d'arrivée (photo + position GPS) du livreur ou du chauffeur, confirmée ou contestée par le client (preuves.sql).
// Tout est caché tant que woulib_preuves_version() n'existe pas. Les pages (express.js, move.js, food.js) posent seulement un
// emplacement <div class="preuve-bloc" data-preuve data-id data-role data-statut> ; ce fichier le remplit (même après chaque redessin).
(() => {
  const DEPOT = { colis: ['recupere'], livraison: ['recuperee'], course: ['en_route', 'arrivee'] };
  const NOM = { colis: 'du colis', livraison: 'de la commande', course: 'du trajet' };
  let dispo = null;
  const actif = () => dispo || (dispo = q(sb.rpc('woulib_preuves_version')).then(() => true, () => false));
  const cacheHtml = new Map(), cacheImg = new Map(), saisie = new Map();   // clé type:id → dernier rendu, photos déjà chargées, formulaire de contestation en cours
  const cle = b => b.dataset.preuve + ':' + b.dataset.id;
  const trouver = (t, id) => document.querySelector(`.preuve-bloc[data-preuve="${t}"][data-id="${id}"]`);

  async function image(chemin) {
    if (!chemin) return null;
    if (!cacheImg.has(chemin)) { try { cacheImg.set(chemin, URL.createObjectURL(await q(sb.storage.from('preuves').download(chemin)))); } catch (e) { return null; } }
    return cacheImg.get(chemin);
  }
  const ETAT = { a_confirmer: ['att', 'À confirmer par le client'], confirmee: ['ok', 'Confirmée par le client'], contestee: ['ko', 'Contestée par le client'] };

  function html(b, p, url) {
    const t = b.dataset.preuve, id = b.dataset.id, client = b.dataset.role === 'client', peut = (DEPOT[t] || []).includes(b.dataset.statut), esc = UI.esc;
    const bouton = txt => UI.boutonPhotoPreuve({ type: t, id, texte: txt });
    if (!p) {
      if (client) return peut ? `<p class="muted petit ui-aide-preuve">${UI.icone('photo')} À son arrivée, votre ${t === 'course' ? 'chauffeur' : 'livreur'} prendra une photo avec sa position : vous pourrez la confirmer ici.</p>` : '';
      if (!peut) return '';
      return `<div class="ui-preuve"><b>Arrivée à destination</b>${bouton(t === 'course' ? 'Prendre la photo d’arrivée (facultative)' : 'Prendre la photo d’arrivée')}
        ${t === 'course' ? `<button type="button" class="btn btn-s" data-ui-action="position-preuve" data-type="${t}" data-id="${esc(id)}">Envoyer seulement ma position</button>` : '<p class="petit muted">Obligatoire avant de remettre le colis ou la commande.</p>'}</div>`;
    }
    const [classe, lib] = ETAT[p.statut] || ['gris', p.statut];
    const dist = p.distance_m == null ? '' : p.loin ? `<p class="petit" style="color:var(--rouge)"><b>⚠️ À ${p.distance_m} m de l’adresse prévue</b> (plus de 300 m)</p>` : `<p class="petit">📍 À ${p.distance_m} m de l’adresse prévue</p>`;
    let h = `<div class="ui-preuve"><b>Preuve d’arrivée ${NOM[t]}</b>${url ? `<img src="${url}" alt="Photo prise à l’arrivée" loading="lazy">` : p.chemin ? '<p class="petit muted">Photo en cours de chargement…</p>' : '<p class="petit muted">Position seule, sans photo.</p>'}
      <p class="petit">🕒 ${esc(jourHeure(p.prise_at))}</p>${dist}<span class="tag ${classe}">${esc(lib)}</span>${p.motif ? `<p class="petit">Motif : ${esc(p.motif)}</p>` : ''}`;
    if (client && p.statut === 'a_confirmer') {
      const s = saisie.get(cle(b));
      h += s ? `<label class="petit">Qu’est-ce qui ne va pas ?<textarea class="preuve-motif" maxlength="500" style="min-height:70px">${esc(s.texte)}</textarea></label>
        <div class="actions"><button type="button" class="btn btn-p" data-ui-action="preuve-envoyer" data-type="${t}" data-id="${esc(id)}">Envoyer le signalement</button><button type="button" class="btn btn-s" data-ui-action="preuve-annuler" data-type="${t}" data-id="${esc(id)}">Retour</button></div>`
        : `<div class="actions"><button type="button" class="btn btn-p" data-ui-action="preuve-ok" data-type="${t}" data-id="${esc(id)}">✅ Confirmer</button><button type="button" class="btn btn-s btn-ko" data-ui-action="preuve-ko" data-type="${t}" data-id="${esc(id)}">Signaler un problème</button></div>`;
    }
    if (!client && peut && p.statut !== 'confirmee') h += bouton('Reprendre la photo');
    return h + '</div>';
  }

  async function remplir(b) {
    if (!(await actif())) return;
    const k = cle(b);
    if (cacheHtml.has(k)) b.innerHTML = cacheHtml.get(k);   // pas de clignotement au redessin de la page
    let p = null;
    try { p = await q(sb.rpc('preuve_de', { typ: b.dataset.preuve, oid: b.dataset.id })); } catch (e) { return; }
    const cible = b.isConnected ? b : trouver(b.dataset.preuve, b.dataset.id); if (!cible) return;
    const h = html(cible, p, p && cacheImg.get(p.chemin));
    if (h !== cacheHtml.get(k) || cible.innerHTML !== h) { cacheHtml.set(k, h); cible.innerHTML = h; }
    if (p?.chemin && !cacheImg.has(p.chemin)) {
      const url = await image(p.chemin), c2 = trouver(b.dataset.preuve, b.dataset.id);
      if (url && c2) { const h2 = html(c2, p, url); cacheHtml.set(k, h2); c2.innerHTML = h2; }
    }
  }
  const rafraichir = (t, id) => { const b = trouver(t, id); return b ? remplir(b) : null; };

  let prevu = false;
  const balayer = () => { if (prevu) return; prevu = true; requestAnimationFrame(() => { prevu = false;
    document.querySelectorAll('.preuve-bloc:not([data-pret])').forEach(b => { b.dataset.pret = '1'; remplir(b); }); }); };
  new MutationObserver(balayer).observe(document.documentElement, { childList: true, subtree: true });

  // ---- livreur ou chauffeur : envoi de la photo et de la position
  async function deposer(t, id, blob, pos) {
    let chemin = null;
    if (blob) { chemin = `${moi.id}/${t}-${id}-${Date.now()}.jpg`; await q(sb.storage.from('preuves').upload(chemin, blob, { contentType: 'image/jpeg' })); }
    try { return await q(sb.rpc('deposer_preuve', { typ: t, oid: id, chemin_s: chemin, plat: pos.lat, plng: pos.lng, precision_s: pos.precision ?? null })); }
    catch (e) { if (chemin) await sb.storage.from('preuves').remove([chemin]).catch(() => {}); throw e; }
  }
  const lancer = async (ev, avecPhoto) => {
    const { bouton, type, id } = ev.detail; bouton.disabled = true;
    try {
      toast('Envoi de la photo et de la position…');
      let blob = null, pos;
      if (avecPhoto) { const r = await UI.prendrePhoto(); blob = r.blob; pos = r; } else pos = await UI.position();
      const r = await deposer(type, id, blob, pos);
      toast(r?.loin ? '📍 Envoyé, mais vous semblez loin de l’adresse prévue : le client le verra.' : '✅ Preuve d’arrivée envoyée');
      await rafraichir(type, id);
    } catch (e) { toast(e.message && !e.code ? e.message : erreur(e), true); bouton.disabled = false; }
  };
  document.addEventListener('ui:photo-preuve', ev => lancer(ev, true));
  document.addEventListener('ui:position-preuve', ev => lancer(ev, false));

  // ---- client : confirmer ou signaler
  document.addEventListener('ui:preuve-ok', async ev => {
    const { bouton, type, id } = ev.detail; bouton.disabled = true;
    try { await q(sb.rpc('confirmer_preuve', { typ: type, oid: id, ok: true, motif_s: null })); toast('✅ Merci, c’est confirmé'); await rafraichir(type, id); }
    catch (e) { toast(erreur(e), true); bouton.disabled = false; }
  });
  document.addEventListener('ui:preuve-ko', ev => { const { type, id } = ev.detail; saisie.set(type + ':' + id, { texte: '' }); const b = trouver(type, id); if (b) remplir(b); });
  document.addEventListener('ui:preuve-annuler', ev => { const { type, id } = ev.detail; saisie.delete(type + ':' + id); const b = trouver(type, id); if (b) remplir(b); });
  document.addEventListener('input', ev => { const z = ev.target.closest?.('.preuve-motif'); if (!z) return; const b = z.closest('.preuve-bloc'); if (b) saisie.set(cle(b), { texte: z.value }); });
  document.addEventListener('ui:preuve-envoyer', async ev => {
    const { bouton, type, id } = ev.detail, motif = (bouton.closest('.preuve-bloc')?.querySelector('.preuve-motif')?.value || '').trim();
    if (motif.length < 3) return toast('Dites en quelques mots ce qui ne va pas.', true);
    bouton.disabled = true;
    try { await q(sb.rpc('confirmer_preuve', { typ: type, oid: id, ok: false, motif_s: motif })); saisie.delete(type + ':' + id); toast('Signalement envoyé : l’équipe Woolib va l’examiner.'); await rafraichir(type, id); }
    catch (e) { toast(erreur(e), true); bouton.disabled = false; }
  });
})();
