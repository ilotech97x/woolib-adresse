// Composants communs de toutes les applis du groupe (cahier sites/cahiers/00-COMMUN.md §1).
// Un seul nom global : UI. Chaque fonction rend du HTML (chaîne) avec les classes de commun/ds.css + commun/composants.css.
// Règle : si un composant existe ici, l'appli l'utilise ; s'il manque, on l'ajoute ICI, jamais dans l'appli seule.
// Aucun script en ligne (CSP) : les actions passent par des attributs data-ui-* écoutés une seule fois en bas de ce fichier.
(function () {
  'use strict';
  if (window.UI) return;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const attrs = o => Object.entries(o || {}).filter(([, v]) => v !== undefined && v !== null && v !== false)
    .map(([k, v]) => v === true ? ` ${k}` : ` ${k}="${esc(v)}"`).join('');
  const SVG = {
    retour: '<path d="M15 18l-6-6 6-6"/>', ferme: '<path d="M6 6l12 12M18 6L6 18"/>', vide: '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',
    erreur: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/>', ok: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    photo: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>', pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'
  };
  const icone = n => `<svg class="ui-ico" viewBox="0 0 24 24" aria-hidden="true">${SVG[n] || n || ''}</svg>`;

  // Statuts : même couleur et même mot dans toutes les applis (00-COMMUN.md §3). [classe de .tag, libellé]
  const STATUTS = {
    brouillon: ['gris', 'Brouillon'], attente: ['att', 'En attente'], a_payer: ['att', 'À payer'], a_confirmer: ['att', 'À confirmer'], a_verser: ['att', 'À verser'],
    declaree: ['att', 'Déclarée'], recherche: ['att', 'Recherche d’un livreur'], acceptee: ['info', 'Acceptée'], en_cours: ['info', 'En cours'],
    preparation: ['info', 'En préparation'], en_route: ['info', 'En route'], recupere: ['info', 'Récupéré'], recuperee: ['info', 'Récupérée'], active: ['info', 'Active'],
    livree: ['ok', 'Livrée'], terminee: ['gris', 'Terminée'], confirmee: ['ok', 'Confirmée'], payee: ['ok', 'Payée'], validee: ['ok', 'Validée'],
    annulee: ['ko', 'Annulée'], refusee: ['ko', 'Refusée'], contestee: ['ko', 'Contestée'], en_retard: ['ko', 'En retard'], echec: ['ko', 'Échec'], archivee: ['gris', 'Archivée']
  };
  const statut = (code, libelle) => { const s = STATUTS[code] || ['gris', code]; return `<span class="tag ${s[0]}">${esc(libelle || s[1])}</span>`; };

  const prix = (montant, o = {}) => {
    if (montant === null || montant === undefined || montant === '') return `<span class="prix">${esc(o.surDevis || 'Sur devis')}</span>`;
    const n = Number(montant), t = (Math.round(n * 100) / 100).toLocaleString('fr-FR', { minimumFractionDigits: n % 1 ? 2 : 0 }) + ' €';
    return `<span class="prix">${o.des ? 'dès ' : ''}${t}${o.ht ? ' HT' : ''}${o.par ? ' / ' + esc(o.par) : ''}</span>`;
  };

  const bouton = (texte, o = {}) => {
    const cls = { principal: 'btn btn-p', secondaire: 'btn btn-sec', danger: 'btn btn-danger', lien: 'lien', neutre: 'btn' }[o.type || 'neutre'];
    const a = { class: cls + (o.plein ? ' btn-plein' : '') + (o.grand ? ' btn-g' : ''), id: o.id, 'data-ui-action': o.action, 'aria-label': o.aria, disabled: o.desactive };
    return o.lien ? `<a href="${esc(o.lien)}"${attrs(a)}>${esc(texte)}</a>` : `<button type="${o.submit ? 'submit' : 'button'}"${attrs(a)}>${esc(texte)}</button>`;
  };

  const entete = (titre, o = {}) => `<header class="ui-entete">${o.retour ? `<a class="btn-icone" href="${esc(o.retour)}" aria-label="Retour">${icone('retour')}</a>` : ''}
    <h1>${esc(titre)}</h1>${o.actions ? `<div class="ui-entete-actions">${o.actions}</div>` : ''}</header>`;

  const vide = (titre, texte, action, ic) => `<div class="vide-etat" role="status"><span class="ico">${icone(ic || 'vide')}</span><h3>${esc(titre)}</h3>
    ${texte ? `<p class="muted">${esc(texte)}</p>` : ''}${action ? bouton(action.texte, { type: 'principal', lien: action.lien, action: action.action }) : ''}</div>`;

  const erreur = (message, reessayer = true) => `<div class="vide-etat ui-erreur" role="alert"><span class="ico">${icone('erreur')}</span>
    <h3>${esc(message || 'Ça n’a pas marché.')}</h3><p class="muted">Vérifiez la connexion, puis réessayez.</p>${reessayer ? bouton('Réessayer', { type: 'secondaire', action: 'recharger' }) : ''}</div>`;

  const chargement = (nb = 4) => `<div class="squelette" aria-busy="true" aria-label="Chargement"><i class="sq sq-t"></i>${'<i class="sq sq-l"></i>'.repeat(nb)}</div>`;

  // carte d'un élément de liste : toute la carte est un lien ; le prix est toujours visible
  const carte = (o = {}) => `<a class="ui-carte" href="${esc(o.lien || '#')}">${o.image ? `<img src="${esc(o.image)}" alt="" loading="lazy" decoding="async">` : ''}
    <span class="ui-carte-corps"><strong>${esc(o.titre)}</strong>${o.texte ? `<span class="muted">${esc(o.texte)}</span>` : ''}
    ${(o.etiquettes || []).length ? `<span class="ui-etiquettes">${o.etiquettes.map(e => `<span class="etiquette">${esc(e)}</span>`).join('')}</span>` : ''}</span>
    ${o.prix !== undefined ? prix(o.prix, o.prixOptions) : ''}${o.statut ? statut(o.statut) : ''}</a>`;

  const liste = (elements, rendu, videO) => (elements && elements.length) ? `<div class="ui-liste">${elements.map(rendu).join('')}</div>`
    : vide(videO?.titre || 'Rien pour le moment', videO?.texte, videO?.action);

  const champ = (o = {}) => { const id = o.id || 'ui-' + Math.random().toString(36).slice(2, 8);
    const ctrl = o.type === 'zone' ? `<textarea id="${id}" name="${esc(o.nom || id)}"${attrs({ required: o.requis, maxlength: o.max })}>${esc(o.valeur)}</textarea>`
      : `<input id="${id}" name="${esc(o.nom || id)}" type="${esc(o.type || 'text')}" value="${esc(o.valeur)}"${attrs({ required: o.requis, autocomplete: o.auto, inputmode: o.clavier, maxlength: o.max, placeholder: o.exemple })}>`;
    return `<div class="ui-champ"><label for="${id}">${esc(o.libelle)}${o.requis ? '' : ' <span class="muted">(facultatif)</span>'}</label>${ctrl}
      ${o.aide ? `<small class="muted">${esc(o.aide)}</small>` : ''}${o.erreur ? `<small class="erreur-c" role="alert">${esc(o.erreur)}</small>` : ''}</div>`; };

  // suivi en étapes : [{code, libelle, heure}] ; courante = code de l'étape atteinte
  const etapes = (liste, courante) => { const i = Math.max(0, liste.findIndex(e => e.code === courante));
    return `<ol class="ui-etapes">${liste.map((e, k) => `<li class="${k < i ? 'faite' : k === i ? 'courante' : ''}"${k === i ? ' aria-current="step"' : ''}>
      <span class="ui-puce">${k < i ? icone('ok') : ''}</span><span>${esc(e.libelle)}${e.heure ? `<small class="muted">${esc(e.heure)}</small>` : ''}</span></li>`).join('')}</ol>`; };

  const pied = (o = {}) => `<nav class="ui-pied" aria-label="Informations">${[['cgu.html', 'Conditions'], ['confidentialite.html', 'Confidentialité'],
    ['mentions-legales.html', 'Mentions légales'], [o.assistance || '#/aide', 'Assistance']].map(([h, t]) => `<a href="${esc(h)}">${t}</a>`).join('')}</nav>`;

  // fenêtres : feuille du bas (téléphone) / fenêtre (ordinateur), confirmation, message bref
  function feuille(html, o = {}) {
    const d = document.createElement('dialog'); d.className = 'feuille'; d.setAttribute('aria-label', o.titre || 'Fenêtre');
    d.innerHTML = `<button type="button" class="btn-icone ui-fermer" data-ui-action="fermer" aria-label="Fermer">${icone('ferme')}</button>${o.titre ? `<h2>${esc(o.titre)}</h2>` : ''}${html}`;
    document.body.appendChild(d); d.addEventListener('close', () => { d.remove(); o.fermee && o.fermee(d.returnValue); });
    d.addEventListener('click', e => { if (e.target === d) d.close(); }); d.showModal(); return d;
  }
  const confirmer = (question, o = {}) => new Promise(ok => {
    const d = feuille(`<p>${esc(question)}</p><form method="dialog" class="actions">${bouton(o.non || 'Garder', { submit: true })}
      <button type="submit" value="oui" class="btn ${o.danger ? 'btn-danger' : 'btn-p'}">${esc(o.oui || 'Confirmer')}</button></form>`, { titre: o.titre, fermee: v => ok(v === 'oui') });
    d.querySelector('[value=oui]').focus();
  });
  function toast(m, ko = false) { const t = document.createElement('div'); t.className = 'toast' + (ko ? ' ko' : ''); t.textContent = m; t.setAttribute('role', 'status');
    document.body.appendChild(t); setTimeout(() => t.remove(), ko ? 6000 : 3500); }

  // photo d'arrivée avec la position GPS (00-COMMUN.md §5) : renvoie { blob, lat, lng, precision } ou lance une erreur lisible
  const position = () => new Promise((ok, ko) => {
    if (!navigator.geolocation) return ko(new Error('Ce téléphone ne donne pas sa position.'));
    navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lng: p.coords.longitude, precision: Math.round(p.coords.accuracy) }),
      e => ko(new Error(e.code === 1 ? 'Autorisez la position dans les réglages du navigateur, puis réessayez.' : 'Position introuvable. Allez à l’extérieur puis réessayez.')),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  });
  function compresser(fichier, cote = 1280, qualite = 0.7) {
    return new Promise((ok, ko) => { const img = new Image(), url = URL.createObjectURL(fichier);
      img.onload = () => { const r = Math.min(1, cote / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * r); c.height = Math.round(img.height * r); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); c.toBlob(b => b ? ok(b) : ko(new Error('Photo illisible.')), 'image/jpeg', qualite); };
      img.onerror = () => { URL.revokeObjectURL(url); ko(new Error('Photo illisible.')); }; img.src = url; });
  }
  function prendrePhoto() {
    return new Promise((ok, ko) => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.capture = 'environment';
      i.oncancel = () => ko(new Error('Aucune photo prise.'));   // sans cela, annuler la prise de vue laisse la promesse (et le bouton désactivé) en attente
      i.onchange = async () => { try { const f = i.files && i.files[0]; if (!f) return ko(new Error('Aucune photo prise.'));
        const [blob, pos] = await Promise.all([compresser(f), position()]); ok({ blob, ...pos }); } catch (e) { ko(e); } };
      i.click(); });
  }
  const boutonPhotoPreuve = (o = {}) => `<button type="button" class="btn btn-p btn-plein btn-g" data-ui-action="photo-preuve"${attrs({ 'data-type': o.type, 'data-id': o.id })}>
    ${icone('photo')} ${esc(o.texte || 'Prendre la photo d’arrivée')}</button><p class="muted ui-aide-preuve">${icone('pin')} La photo et votre position sont envoyées au client.</p>`;

  // un seul écouteur pour tout le document
  document.addEventListener('click', e => { const b = e.target.closest('[data-ui-action]'); if (!b) return;
    const a = b.dataset.uiAction;
    if (a === 'fermer') b.closest('dialog')?.close();
    else if (a === 'recharger') { if (typeof window.rendre === 'function') window.rendre(); else location.reload(); }
    else document.dispatchEvent(new CustomEvent('ui:' + a, { detail: { bouton: b, ...b.dataset } }));
  });

  window.UI = Object.freeze({ esc, icone, STATUTS, statut, prix, bouton, entete, vide, erreur, chargement, carte, liste, champ, etapes, pied,
    feuille, confirmer, toast, position, compresser, prendrePhoto, boutonPhotoPreuve });
})();
