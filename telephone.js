/* Woolib — vérification du numéro de téléphone, chargée à la première ouverture de #/telephone (fiche : docs/VERIF-TELEPHONE.md).
   La personne tape son numéro, reçoit un code, l'envoie depuis son WhatsApp au numéro de Woolib ; un robot confirme (commun/telephone.sql),
   l'écran le voit (tel_statut toutes les 3 s, 15 minutes au plus) puis la ramène où elle allait (?retour=). Aucun SMS payant. */
'use strict';

(() => {
  const PREFIXES = [['596', 'Martinique +596'], ['590', 'Guadeloupe +590'], ['594', 'Guyane +594'], ['262', 'La Réunion +262'], ['33', 'France +33']];
  const SUIVI_MS = 3000, SUIVI_MAX = 15 * 60 * 1000;
  const retourOk = () => { const r = decodeURIComponent(param().retour || ''); return /^#\/[a-z0-9\-/?=&%._]*$/i.test(r) && !r.startsWith('#/telephone') ? r : '#/compte'; };
  const joli = n => { const s = String(n || ''); return s.startsWith('596') ? '+596 ' + s.slice(3).replace(/(\d{3})(\d{2})(\d{2})(\d{2})/, '$1 $2 $3 $4') : s ? '+' + s : ''; };
  // numéro saisi → texte clair pour la base : « 0696 12 34 56 » + préfixe +596 → +596696123456 (le 0 national disparaît)
  const composer = (pref, saisie) => { const t = String(saisie || '').trim(); if (/^(\+|00)/.test(t)) return t; return '+' + pref + t.replace(/\D/g, '').replace(/^0/, ''); };
  const msgErreur = e => (e?.message || '').replace(/^[A-Z_]{4,}\s+/, '') || 'Ça n’a pas marché. Réessayez dans un instant.';

  async function pageTelephone() {
    if (!exigeCompte()) return;
    attente();
    const st = await q(sb.rpc('tel_statut')).catch(() => null);
    if (!st) return vue(`<div class="wrap compte-s tel-p">${UI.entete('Vérifier mon numéro')}<div class="panneau"><p>La vérification du numéro n’est pas encore disponible. Vous pourrez continuer sans.</p>
      ${UI.bouton('Continuer', { type: 'principal', lien: retourOk(), plein: true })}</div></div>`);
    if (st.verifie) return ecranVerifie(st.numero);
    ecranSaisie(st.numero);
  }

  function coque(corps) { vue(`<div class="wrap compte-s tel-p">${UI.entete('Vérifiez votre numéro')}${corps}</div>`); }

  function ecranVerifie(numero) {
    coque(`<div class="panneau tel-ok-c"><p class="tel-grand" role="status">✅ Numéro vérifié</p><p class="muted">${esc(joli(numero))}</p>
      ${UI.bouton('Continuer', { type: 'principal', lien: retourOk(), plein: true, grand: true })}
      <button type="button" class="lien" id="telChanger">Changer de numéro</button></div>`);
    $('#telChanger').addEventListener('click', () => ecranSaisie(''));
  }

  function ecranSaisie(actuel) {
    const brut = String(actuel || '').replace(/[\s+]/g, ''), p = /^0/.test(brut) ? null : PREFIXES.find(x => brut.startsWith(x[0]) && brut.length > 9);
    const pref = p?.[0] || '596', val = p ? '0' + brut.slice(p[0].length) : brut;
    coque(`<form class="f panneau" id="fTel" novalidate>
      <p style="margin:0">Pour que le restaurant, le chauffeur ou le livreur puisse vous joindre, et pour protéger votre compte, confirmez votre numéro. C’est gratuit : vous envoyez un court message WhatsApp.</p>
      <label>Votre pays<select name="pref" id="telPref">${PREFIXES.map(([k, n]) => `<option value="${k}"${k === pref ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
      <label>Votre numéro de téléphone<input type="tel" name="num" id="telNum" inputmode="tel" autocomplete="tel-national" placeholder="0696 12 34 56" maxlength="20" value="${esc(val)}" required></label>
      <p class="erreur-c" id="telErr" role="alert" hidden></p>
      ${UI.bouton('Vérifier avec WhatsApp', { type: 'principal', submit: true, id: 'telGo', grand: true, plein: true })}
      <a class="tel-lien" href="#/assistance?sujet=compte">Je n’ai pas WhatsApp</a>
      <p class="aide" style="margin:0">Votre numéro ne sert qu’à vous joindre pendant une commande et à vérifier votre compte.</p></form>`);
    $('#fTel').addEventListener('submit', async e => {
      e.preventDefault(); const b = $('#telGo'), er = $('#telErr'); er.hidden = true; b.disabled = true;
      try { ecranAttente(await q(sb.rpc('tel_demander', { p_numero: composer($('#telPref').value, $('#telNum').value) }))); }
      catch (err) { er.textContent = msgErreur(err); er.hidden = false; b.disabled = false; }
    });
  }

  function ecranAttente(d) {
    const texte = 'Code Woolib : ' + d.code, lien = `https://wa.me/${d.numero_robot}?text=${encodeURIComponent(texte)}`;
    coque(`<div class="panneau tel-att">
      <p style="margin:0"><b>1.</b> Touchez le bouton vert : WhatsApp s’ouvre avec le message déjà écrit.<br><b>2.</b> Appuyez sur <b>Envoyer</b>. C’est tout.</p>
      <div class="code-c"><span>Votre code</span><b class="code-remise" aria-label="Code ${esc(d.code.split('').join(' '))}">${esc(d.code)}</b></div>
      <a class="btn btn-wa btn-plein btn-g" id="telWa" href="${esc(lien)}" target="_blank" rel="noopener">Ouvrir WhatsApp</a>
      <p class="muted petit" id="telEtat" role="status" aria-live="polite">En attente de votre message… ${esc(joli(d.numero_e164))}</p>
      <p class="aide" style="margin:0">Envoyez-le bien depuis ce numéro WhatsApp. Le code est valable 15 minutes.</p>
      <button type="button" class="lien" id="telAutre">Changer de numéro</button>
      <a class="tel-lien" href="#/assistance?sujet=compte">Je n’ai pas WhatsApp</a></div>`);
    $('#telAutre').addEventListener('click', () => { clearInterval(minuterie); minuterie = null; ecranSaisie(d.numero_e164); });
    const debut = Date.now(); clearInterval(minuterie);
    minuterie = setInterval(async () => {   // coupée par app.js (quitter) dès qu'on change de page
      if (Date.now() - debut > SUIVI_MAX) {
        clearInterval(minuterie); minuterie = null;
        const e = $('#telEtat'); if (e) e.innerHTML = 'Le code a expiré. <button type="button" class="lien" id="telNouveau">Demander un nouveau code</button>';
        $('#telNouveau')?.addEventListener('click', () => ecranSaisie(d.numero_e164)); return;
      }
      const s = await q(sb.rpc('tel_statut')).catch(() => null);
      if (!s?.verifie || !$('#telEtat')) return;
      clearInterval(minuterie); minuterie = null;
      await chargerMoi().catch(() => {});
      coque(`<div class="panneau tel-ok-c"><p class="tel-grand" role="status">✅ Numéro vérifié</p><p class="muted">Merci ! Nous vous ramenons là où vous alliez.</p>
        ${UI.bouton('Continuer', { type: 'principal', lien: retourOk(), plein: true, grand: true })}</div>`);
      const cible = retourOk(); setTimeout(() => { if (location.hash.startsWith('#/telephone')) aller(cible); }, 1500);
    }, SUIVI_MS);
  }

  APP.pages.telephone = pageTelephone;
})();
