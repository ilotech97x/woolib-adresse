/* Woolib « Amis » (22/12) : voir ses proches sur la carte et leur parler, façon talkie-walkie. Base : amis.sql (groupes, partage à durée choisie, messages effacés après 24 h).
   Pages : #/amis (mes groupes), #/amis/<groupe> (carte + bouton pour parler), #/amis/rejoindre?code=… (invitation). gps.js affiche les mêmes amis et le même bouton pendant le guidage (AMIS.embarquer).
   Rafraîchi toutes les 4 s et, dès que possible, au signal du canal temps réel (qui ne transporte ni position, ni voix, ni nom : seulement « il y a du nouveau »).
   Une appli web ne suit la position et ne lit la voix que lorsqu'elle est ouverte à l'écran : c'est dit clairement à l'utilisateur. */
const AMIS_MODULE = (() => {
'use strict';
const CLE_DERNIER = 'wl-amis-dernier', CLE_PARTAGE = 'wl-amis-partage';
const lire = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const ecrire = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* stockage indisponible */ } };
const rpc = (f, a) => qBrut(sb.rpc(f, a));   // la session vit au-delà d'une page : pas de q(), qui abandonne ses lectures au changement de page
const I = {   // icônes propres à ce module, même dessin au trait que ICO
  micro: svg('M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zM5 11a7 7 0 0 0 14 0M12 18v3M9 21h6'), son: svg('M4 9v6h4l5 4V5L8 9zM16.500 8.500a5 5 0 0 1 0 7M19 6a8.500 8.500 0 0 1 0 12'),
  muet: svg('M4 9v6h4l5 4V5L8 9zM16.500 9.500l5 5M21.500 9.500l-5 5'), bulle: svg('M4 5h16v11H9l-5 4z'), lire: svg('M8 5l11 7-11 7z'), inviter: svg('M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 20a6.500 6.500 0 0 1 13 0M19 8v6M16 11h6'),
  cadrer: svg('M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5'), oeil: svg('M2 12s3.500-7 10-7 10 7 10 7-3.500 7-10 7-10-7-10-7zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z')
};
const COULEURS = ['#9C2C13', '#0B6B63', '#5B3FA8', '#8A4B00', '#1F5FA8', '#8C2A66', '#2F6B2A', '#5C4A3D'];   // texte blanc lisible dessus (4,5:1 au moins)
const couleur = id => COULEURS[[...String(id)].reduce((t, c) => (t * 31 + c.charCodeAt(0)) >>> 0, 7) % COULEURS.length];
const ini = p => esc((p || '?').trim()[0].toUpperCase());
const metres = (a, b, c, d) => 12742000 * Math.asin(Math.sqrt(Math.sin((c - a) * Math.PI / 360) ** 2 + Math.cos(a * Math.PI / 180) * Math.cos(c * Math.PI / 180) * Math.sin((d - b) * Math.PI / 360) ** 2));
const loin = m => m < 60 ? 'à côté de vous' : m < 1000 ? `à ${Math.round(m / 10) * 10} m` : `à ${(m / 1000).toFixed(m < 10000 ? 1 : 0).replace('.', ',')} km`;
const depuisQuand = s => s < 45 ? 'à l’instant' : s < 3600 ? `il y a ${Math.max(1, Math.round(s / 60))} min` : `il y a ${Math.round(s / 3600)} h`;
const secondes = ms => `0:${String(Math.max(1, Math.round(ms / 1000))).padStart(2, '0')}`;
const pluriel = (n, u, p) => `${n} ${n > 1 ? p : u}`;
const pastille = (m, c = '') => `<span class="am-av ${c}" style="--av:${couleur(m.id)}" aria-hidden="true">${ini(m.prenom)}</span>`;
function feuille(titre, html) {
  const d = document.createElement('dialog'); d.className = 'feuille am-feuille'; d.setAttribute('aria-labelledby', 'tAm');
  d.innerHTML = `<h2 id="tAm">${titre}</h2>${html}<button type="button" class="btn btn-plein" data-fermer style="margin-top:14px">Fermer</button>`;
  document.body.append(d); d.showModal();
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-fermer]')) d.close(); });
  d.addEventListener('close', () => d.remove());
  return d;
}
const essayer = async (f, b) => { if (b) b.disabled = true; try { return await f(); } catch (e) { toast(erreur(e), true); return undefined; } finally { if (b) b.disabled = false; } };

// ================================================================ partage de MA position (suit l'appli de page en page, s'arrête tout seul à la fin choisie)
const P = { watch: null, dernier: 0, pos: null, envoye: null, attente: null, battement: null };
const finPartage = () => { const f = Number(lire(CLE_PARTAGE)) || 0; return f > Date.now() ? f : 0; };
function temoin() {   // toujours visible quand la position part, sur toutes les pages
  let n = document.getElementById('amTemoin'); const f = finPartage();
  if (!f || document.querySelector('.am')) return n?.remove();
  if (!n) { n = document.createElement('a'); n.id = 'amTemoin'; n.className = 'am-temoin'; n.href = '#/amis'; document.body.append(n); }
  n.innerHTML = `<i aria-hidden="true"></i>Position partagée jusqu’à ${heure(new Date(f).toISOString())}`;
}
function envoyerPosition(p) {
  const c = p.coords, ici = [c.latitude, c.longitude]; P.pos = ici; S?.dessinerMoi();
  if (!finPartage()) return arreterSuivi();
  const t = Date.now(), ecart = P.envoye ? metres(...P.envoye, ...ici) : Infinity;
  clearTimeout(P.attente);
  if (t - P.dernier < 5000) { P.attente = setTimeout(() => envoyerPosition(p), 5050 - (t - P.dernier)); return; }   // au plus une fois toutes les 5 s, sans perdre le dernier déplacement
  if (ecart < 15 && t - P.dernier < 20000) return;   // immobile : toutes les 20 s
  P.dernier = t; P.envoye = ici;
  rpc('amis_position', { plat: c.latitude, plng: c.longitude, prec: Math.round(c.accuracy || 0), vit: c.speed > 0 ? Math.round(c.speed * 3.6) : null })
    .then(actif => { if (actif === false) { ecrire(CLE_PARTAGE, null); arreterSuivi(); S?.charger(); } }).catch(() => { P.dernier = 0; });
}
function suivre(signalerErreur) {
  if (P.watch !== null) return true;
  if (!('geolocation' in navigator)) { if (signalerErreur) toast('Cet appareil ne donne pas sa position.', true); return false; }
  P.watch = navigator.geolocation.watchPosition(envoyerPosition, e => {
    if (e.code === 1) { arreterSuivi(); toast('Position refusée : autorisez la localisation pour Woolib dans les réglages du navigateur.', true); }
  }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
  P.battement = setInterval(() => navigator.geolocation.getCurrentPosition(envoyerPosition, () => {}, { maximumAge: 20000, timeout: 15000 }), 25000);   // à l'arrêt, le téléphone ne signale plus rien : on confirme qu'on est toujours là
  temoin(); return true;
}
function arreterSuivi() { if (P.watch !== null) navigator.geolocation.clearWatch(P.watch); clearTimeout(P.attente); clearInterval(P.battement); P.watch = null; P.envoye = null; P.dernier = 0; temoin(); }

// ================================================================ le son : écouter et parler
const A = { ctx: null, file: [], joue: null, source: null, ecoute: lire('wl-amis-muet') !== '1' };
function contexte() {
  if (!A.ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; A.ctx = new C(); }
  if (A.ctx.state === 'suspended') A.ctx.resume().catch(() => {});
  return A.ctx;
}
const modeSon = t => { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch (e) { /* Safari seulement : sans lui, le bouton silencieux coupe la voix */ } };
function bip(f, d = .09) {
  const c = contexte(); if (!c || c.state !== 'running') return;
  const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; o.connect(g); g.connect(c.destination);
  g.gain.setValueAtTime(.0001, c.currentTime); g.gain.exponentialRampToValueAtTime(.16, c.currentTime + .012); g.gain.exponentialRampToValueAtTime(.0001, c.currentTime + d);
  o.start(); o.stop(c.currentTime + d + .02);
}
const octets = b64 => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; };
async function jouerSuivant() {
  if (A.joue || M.etat !== 'repos' || !A.file.length) return;
  const c = contexte(); if (!c) { A.file = []; return toast('Cet appareil ne sait pas lire les messages vocaux.', true); }
  if (c.state !== 'running') { await Promise.race([c.resume().catch(() => {}), new Promise(r => setTimeout(r, 300))]); if (c.state !== 'running') return S?.maj(); }   // le navigateur attend un premier toucher : « à écouter » reste affiché
  if (A.joue || M.etat !== 'repos') return;
  const m = A.file.shift(); if (!m) return; A.joue = m; S?.maj();
  try {
    const r = await rpc('amis_audio', { mid: m.id }), son = await c.decodeAudioData(octets(r.audio));
    if (A.joue !== m) return;
    modeSon('playback'); m.lu = true;
    await new Promise(ok => { const s = c.createBufferSource(); s.buffer = son; s.connect(c.destination); s.onended = ok; A.source = s; s.start(); });
    bip(880, .06);
  } catch (e) { m.lu = true; toast(/existe plus/.test(e?.message || '') ? 'Ce message a été effacé.' : 'Message vocal illisible sur cet appareil.', true); }
  if (A.joue === m) A.joue = null; A.source = null; S?.maj(); jouerSuivant();
}
function couperSon() { A.file = []; const s = A.source; A.joue = null; A.source = null; try { s?.stop(); } catch (e) { /* déjà fini */ } }

// maintenir pour parler ; un toucher bref verrouille l'enregistrement (utile au clavier et si l'on ne peut pas garder le doigt appuyé)
const M = { etat: 'repos', rec: null, flux: null, debut: 0, bouts: [], minuterie: null, verrou: false, jeton: 0 };   // repos | ouverture | parle | envoi
const FORMATS = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'];
async function parler() {
  if (M.etat !== 'repos' || !S) return;
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return toast('Ce navigateur ne permet pas d’enregistrer la voix. Envoyez un message écrit.', true);
  const jeton = ++M.jeton; M.etat = 'ouverture'; M.verrou = false; contexte(); if (A.source) { const m = A.joue; couperSon(); if (m) m.lu = true; } S.maj();
  let flux;
  try { modeSon('play-and-record'); flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch (e) {
    if (jeton === M.jeton) M.etat = 'repos'; S?.maj(); modeSon('playback');
    return toast(e?.name === 'NotAllowedError' ? 'Micro refusé : autorisez-le pour Woolib dans les réglages du navigateur.' : e?.name === 'NotFoundError' ? 'Aucun micro trouvé sur cet appareil.' : 'Micro indisponible : fermez les autres applis qui l’utilisent, puis réessayez.', true);
  }
  if (jeton !== M.jeton || M.etat !== 'ouverture' || !S) { flux.getTracks().forEach(t => t.stop()); return; }   // relâché avant que le micro soit prêt
  const mime = FORMATS.find(f => MediaRecorder.isTypeSupported(f));
  M.flux = flux; M.bouts = []; M.rec = new MediaRecorder(flux, { ...mime ? { mimeType: mime } : {}, audioBitsPerSecond: 24000 });
  M.rec.ondataavailable = e => { if (e.data.size) M.bouts.push(e.data); };
  M.rec.start(); M.debut = Date.now(); M.etat = 'parle'; bip(660); try { navigator.vibrate?.(30); } catch (e) { /* facultatif */ }
  S.signal('parle');
  M.minuterie = setInterval(() => { if (Date.now() - M.debut >= 30000) taire(true); else S?.majParole(); }, 250);
  S.maj();
}
async function taire(envoyer) {
  if (M.etat === 'ouverture') { M.jeton++; M.etat = 'repos'; S?.maj(); return; }
  if (M.etat !== 'parle') return;
  clearInterval(M.minuterie); const duree = Math.min(30000, Date.now() - M.debut), rec = M.rec, session = S;
  M.etat = 'envoi'; S?.maj();
  const fini = new Promise(r => { rec.onstop = r; setTimeout(r, 1500); }); try { rec.stop(); } catch (e) { /* déjà arrêté */ }
  await fini; M.flux.getTracks().forEach(t => t.stop()); modeSon('playback');
  const blob = new Blob(M.bouts, { type: rec.mimeType || 'audio/webm' }); M.bouts = []; M.rec = M.flux = null;
  try {
    if (!envoyer || !session) { if (session) toast('Message annulé.'); }
    else if (duree < 400 || blob.size < 100) toast('Trop court : gardez le bouton appuyé pendant que vous parlez.');
    else {
      const b64 = await new Promise((ok, ko) => { const l = new FileReader(); l.onload = () => ok(l.result.split(',')[1]); l.onerror = ko; l.readAsDataURL(blob); });
      const envoi = () => rpc('amis_dire', { gid: session.gid, genre_m: 'voix', audio_b64: b64, mime_m: blob.type.replace(/\s/g, ''), duree });
      await envoi().catch(async e => { if (!/fetch|network/i.test(String(e?.message))) throw e; await new Promise(r => setTimeout(r, 1200)); return envoi(); });   // coupure brève : un second essai
      bip(520, .12); session.signal('nouveau'); session.charger();
    }
  } catch (e) { toast('Le message n’est pas parti. ' + erreur(e), true); }
  M.etat = 'repos'; S?.maj(); jouerSuivant();
}

// ================================================================ session : un groupe ouvert (carte de la page Amis, ou carte du GPS)
let S = null;
function ouvrir(gid) {
  if (S?.gid === gid) return S;
  fermer();
  const s = S = { gid, etat: null, messages: [], connus: new Set(), depuis: null, premier: true, minuterie: null, canal: null, nomCanal: null, parlent: {}, vues: new Set(), carte: null, marques: new Map(), rdv: null, moiM: null, suivi: null,
    maj() { this.vues.forEach(f => f(this)); }, majParole() { document.querySelectorAll('[data-am-temps]').forEach(n => { n.textContent = secondes(Date.now() - M.debut); }); } };
  s.charger = async () => {
    if (s.enVol) { s.encore = true; return; } s.enVol = true;
    try {
      const e = await rpc('amis_etat', { gid, depuis: s.depuis }); if (S !== s) return;
      s.etat = e; s.panne = false;
      const f = e.partage_jusqua ? new Date(e.partage_jusqua).getTime() : 0;
      if (f > finPartage()) ecrire(CLE_PARTAGE, String(f));   // partage lancé depuis un autre onglet ou avant une fermeture de l'appli
      if (finPartage()) suivre(false);
      const frais = e.messages.filter(m => !s.connus.has(m.id)); frais.forEach(m => { s.connus.add(m.id); m.lu = m.mien || s.premier || m.genre !== 'voix'; s.messages.push(m); delete s.parlent[m.auteur]; });
      const bl = new Set(e.membres.filter(m => m.bloque).map(m => m.id)); s.messages = s.messages.filter(m => !bl.has(m.auteur)).slice(-60);
      if (e.messages.length) s.depuis = new Date(new Date(e.messages.at(-1).at).getTime() - 3000).toISOString();   // petit recouvrement : aucun message perdu, les doublons sont écartés par leur identifiant
      if (!s.premier) for (const m of frais) if (!m.mien) { if (m.genre === 'voix') { if (A.ecoute) A.file.push(m); } else toast(m.genre === 'info' ? m.texte : `${m.prenom} : ${m.texte}`); }
      s.premier = false; s.brancher(e.groupe.canal); s.dessiner(); s.maj(); jouerSuivant();
    } catch (e) {
      if (S !== s) return;
      if (/pas dans ce groupe|Acceptez/.test(e?.message || '')) { fermer(); if (lire(CLE_DERNIER) === gid) ecrire(CLE_DERNIER, null); if (location.hash.startsWith('#/amis/')) { toast('Vous n’êtes plus dans ce groupe.', true); rediriger('#/amis'); } return; }
      s.panne = true; s.maj(); if (!s.etat) throw e;
    } finally { s.enVol = false; if (s.encore) { s.encore = false; s.charger().catch(() => {}); } }
  };
  s.brancher = nom => {
    if (s.nomCanal === nom || typeof sb.channel !== 'function') return;
    if (s.canal) sb.removeChannel(s.canal);
    s.nomCanal = nom;
    s.canal = sb.channel('amis-' + nom, { config: { broadcast: { self: false } } })
      .on('broadcast', { event: 'nouveau' }, () => s.charger().catch(() => {}))
      .on('broadcast', { event: 'parle' }, x => { const id = x?.payload?.id; if (!s.etat?.membres.some(m => m.id === id && !m.moi && !m.bloque)) return; s.parlent[id] = Date.now(); s.maj(); setTimeout(() => { if (Date.now() - (s.parlent[id] || 0) >= 31000) { delete s.parlent[id]; s.maj(); } }, 31500); }).subscribe();
  };
  s.signal = ev => { s.canal?.send({ type: 'broadcast', event: ev, payload: ev === 'parle' ? { id: moi.id } : {} })?.catch?.(() => {}); };
  s.arreter = () => { clearInterval(s.minuterie); document.removeEventListener('visibilitychange', s.reveil); if (s.canal) sb.removeChannel(s.canal); s.canal = null; };
  s.reveil = () => { if (!document.hidden) s.charger().catch(() => {}); };
  // ---- carte
  s.poser = (carte, L) => { s.carte = carte; s.L = L; s.marques.clear(); s.rdv = s.moiM = null; s.dessiner(); };
  s.dessiner = () => {
    const { carte, L, etat } = s; if (!carte || !etat) return;
    const vus = new Set(), la = new Date(etat.maintenant).getTime();
    for (const m of etat.membres) {
      if (m.moi || m.lat == null) continue; vus.add(m.id);
      const age = (la - new Date(m.at).getTime()) / 1000, vieux = age > 120, parle = A.joue?.auteur === m.id || s.parlent[m.id], cle = `${m.prenom}${vieux}${!!parle}${vieux ? depuisQuand(age) : ''}`;
      const icone = () => L.divIcon({ className: '', iconSize: [48, 48], iconAnchor: [24, 24], html: `<span class="am-m ${vieux ? 'vieux' : ''} ${parle ? 'parle' : ''}">${pastille(m)}<b>${esc(m.prenom)}${vieux ? ` · ${depuisQuand(age)}` : ''}</b></span>` });
      let x = s.marques.get(m.id);
      if (!x) { x = { k: cle, m: L.marker([m.lat, m.lng], { icon: icone(), title: m.prenom, alt: m.prenom, zIndexOffset: 500 }).addTo(carte).on('click', () => ficheAmi(m.id)) }; s.marques.set(m.id, x); }
      else { x.m.setLatLng([m.lat, m.lng]); if (x.k !== cle) { x.k = cle; x.m.setIcon(icone()); } }
    }
    for (const [id, x] of s.marques) if (!vus.has(id)) { x.m.remove(); s.marques.delete(id); }
    const r = etat.groupe.rdv, k = r ? r.lat + ',' + r.lng + r.nom : '';
    if (s.rdv?.k !== k) { s.rdv?.m.remove(); s.rdv = r ? { k, m: L.marker([r.lat, r.lng], { title: r.nom, alt: 'Rendez-vous', icon: L.divIcon({ className: '', iconSize: [44, 44], iconAnchor: [22, 42], html: `<span class="am-rdv">${ICO.drapeau}<b>${esc(r.nom)}</b></span>` }) }).addTo(carte).on('click', () => ficheRdv()) } : null; }
    if (s.suivi && !s.carteGps) { const m = etat.membres.find(x => x.id === s.suivi); if (m?.lat != null) carte.panTo([m.lat, m.lng]); }
    s.dessinerMoi();
  };
  s.dessinerMoi = () => {
    if (!s.carte || s.carteGps || !P.pos) return;
    if (!s.moiM) s.moiM = s.L.marker(P.pos, { zIndexOffset: 400, alt: 'Vous', icon: s.L.divIcon({ className: '', iconSize: [22, 22], iconAnchor: [11, 11], html: '<span class="am-moi"></span>' }) }).addTo(s.carte); else s.moiM.setLatLng(P.pos);
  };
  s.points = () => [...(s.etat?.membres || []).filter(m => !m.moi && m.lat != null).map(m => [m.lat, m.lng]), ...P.pos ? [P.pos] : [], ...s.etat?.groupe.rdv ? [[s.etat.groupe.rdv.lat, s.etat.groupe.rdv.lng]] : []];
  s.minuterie = setInterval(() => { if (!document.hidden) s.charger().catch(() => {}); }, 4000);
  document.addEventListener('visibilitychange', s.reveil);
  return s;
}
function fermer() { if (M.etat === 'parle' || M.etat === 'ouverture') taire(false); couperSon(); const s = S; S = null; s?.arreter(); }

// ================================================================ fiches (feuilles du bas)
const membre = id => S?.etat?.membres.find(m => m.id === id);
const lienVers = (lat, lng, nom) => `#/gps?${new URLSearchParams({ lat, lng, nom, retour: location.hash })}`;
function ficheAmi(id) {
  const m = membre(id); if (!m || m.moi) return;
  const age = m.at ? (new Date(S.etat.maintenant) - new Date(m.at)) / 1000 : 0, d = m.lat != null && P.pos ? loin(metres(...P.pos, m.lat, m.lng)) : '';
  const f = feuille(esc(m.prenom), `<p class="muted" style="margin:0 0 12px">${m.bloque ? 'Vous ne vous voyez plus et ne vous entendez plus.' : m.lat != null ? [d, 'position reçue ' + depuisQuand(age), m.vitesse > 5 ? m.vitesse + ' km/h' : ''].filter(Boolean).join(', ') : m.partage ? 'Position en attente : son téléphone n’a encore rien envoyé.' : 'Ne partage pas sa position en ce moment.'}</p>
    <div class="menu-g">${m.lat != null ? `<a class="menu-l" href="${esc(lienVers(m.lat, m.lng, m.prenom))}" data-fermer><span class="ico-l">${ICO.gps}</span><div><b>Itinéraire jusqu’à ${esc(m.prenom)}</b><small>Avec le GPS de Woolib</small></div>${ICO.droite}</a>
      <button type="button" class="menu-l" data-f="suivre"><span class="ico-l">${ICO.localiser}</span><div><b>${S.suivi === id ? 'Ne plus suivre sur la carte' : 'Suivre sur la carte'}</b></div></button>` : ''}
      ${S.etat.groupe.a_moi ? `<button type="button" class="menu-l" data-f="retirer"><span class="ico-l">${ICO.croix}</span><div><b>Retirer du groupe</b></div></button>` : ''}
      ${m.bloque ? `<button type="button" class="menu-l" data-f="debloquer"><span class="ico-l">${ICO.bouclier}</span><div><b>Débloquer</b><small>Seulement si c’est vous qui avez bloqué</small></div></button>`
        : `<button type="button" class="menu-l" data-f="bloquer"><span class="ico-l">${ICO.bouclier}</span><div><b>Bloquer</b><small>Vous ne vous verrez plus et ne vous entendrez plus</small></div></button>`}
      <button type="button" class="menu-l ko" data-f="signaler"><span class="ico-l">${ICO.drapeau}</span><div><b>Signaler ${esc(m.prenom)}</b></div></button></div>`);
  f.addEventListener('click', async e => {
    const b = e.target.closest('[data-f]'); if (!b) return; const a = b.dataset.f, gid = S.gid;
    if (a === 'suivre') { S.suivi = S.suivi === id ? null : id; f.close(); if (S.suivi && S.carte) S.carte.setView([m.lat, m.lng], Math.max(S.carte.getZoom(), 15)); S.maj(); return; }
    if (a === 'signaler') { f.close(); await chargerCompte(); return APP.signaler({ signaler: 'profil', id, univers: 'autre', nom: m.prenom }); }
    if (a === 'retirer' || a === 'bloquer') { f.close(); if (!await UI.confirmer(a === 'retirer' ? `Retirer ${m.prenom} du groupe ? Le lien d’invitation actuel ne marchera plus.` : `Bloquer ${m.prenom} ?`, { danger: true, oui: a === 'retirer' ? 'Retirer' : 'Bloquer', non: 'Annuler' })) return; }
    await essayer(async () => { await rpc(a === 'retirer' ? 'amis_retirer' : 'amis_bloquer', a === 'retirer' ? { gid, qui: id } : { qui: id, oui: a === 'bloquer' }); toast(a === 'retirer' ? `${m.prenom} n’est plus dans le groupe.` : a === 'bloquer' ? `${m.prenom} est bloqué.` : `${m.prenom} est débloqué.`); await S?.charger(); }, b);
    if (f.open) f.close();
  });
}
function fichePartage() {
  const f = feuille('Partager ma position', `<p class="muted" style="margin:0 0 12px">Seules les personnes de « ${esc(S.etat.groupe.nom)} » la voient. Vous arrêtez quand vous voulez.</p>
    <div class="am-durees">${[[60, '1 heure'], [240, '4 heures'], [1440, '24 heures']].map(([m, t]) => `<button type="button" class="btn btn-sec" data-min="${m}">${t}</button>`).join('')}</div>
    <p class="petit muted" style="margin:12px 0 0">Gardez Woolib ouvert à l’écran : quand l’appli est fermée ou l’écran éteint, votre position n’avance plus pour vos amis. Nous gardons seulement la dernière position, jamais votre trajet.</p>`);
  f.addEventListener('click', e => { const b = e.target.closest('[data-min]'); if (b) essayer(async () => {
    if (!suivre(true)) return;
    const fin = await rpc('amis_partager', { gid: S.gid, minutes: Number(b.dataset.min) }); ecrire(CLE_PARTAGE, String(new Date(fin).getTime()));
    P.dernier = 0; P.envoye = null; if (P.pos) envoyerPosition({ coords: { latitude: P.pos[0], longitude: P.pos[1], accuracy: 0 } });
    f.close(); suivre(false); S.signal('nouveau'); await S.charger(); toast('Vos amis vous voient sur la carte.');
  }, b); });
}
async function arreterPartage(b) {
  await essayer(async () => { await rpc('amis_partager', { gid: S.gid, minutes: 0 }); ecrire(CLE_PARTAGE, null); arreterSuivi();
    const r = await rpc('amis_groupes'), f = Math.max(0, ...r.groupes.map(g => g.partage_jusqua ? new Date(g.partage_jusqua).getTime() : 0));   // encore partagée avec un autre groupe ? on continue pour lui
    if (f > Date.now()) { ecrire(CLE_PARTAGE, String(f)); suivre(false); }
    S.signal('nouveau'); await S.charger(); toast('Votre position est masquée pour ce groupe.'); }, b);
}
async function ficheInviter() {
  if (!S.etat.groupe.a_moi) return feuille('Inviter', `<p style="margin:0">Seul l’organisateur du groupe, ${esc(S.etat.membres.find(m => m.organisateur)?.prenom || 'la personne qui l’a créé')}, peut envoyer une invitation. C’est une protection : personne n’entre sans son lien.</p>`);
  const d = await essayer(() => rpc('amis_lien', { gid: S.gid })); if (!d) return;
  const nom = S.etat.groupe.nom, gid = S.gid, f = feuille('Inviter dans « ' + esc(nom) + ' »', '<div id="amInv"></div>');
  const montrer = x => {
    const lien = `${location.origin}${location.pathname}#/amis/rejoindre?code=${x.code}`, txt = `Rejoins « ${nom} » sur Woolib : on se voit sur la carte et on se parle en talkie-walkie. ${lien}`;
    $('#amInv').innerHTML = `<p class="muted" style="margin:0 0 12px">Envoyez ce lien, ou faites scanner le code à la personne à côté de vous. Il marche jusqu’au ${esc(jourHeure(x.expire))}.</p>
      <div class="am-qr" id="amQr" role="img" aria-label="QR code de l’invitation"></div>
      <div class="am-actions"><a class="btn btn-p btn-plein" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(txt)}">Envoyer sur WhatsApp</a>
      <button type="button" class="btn btn-sec btn-plein" data-i="copier">Copier le lien</button><button type="button" class="btn btn-plein" data-i="nouveau">Couper ce lien et en faire un autre</button></div>
      <p class="petit muted" style="margin:12px 0 0">N’invitez que des personnes que vous connaissez : les membres d’un groupe se voient entre eux.</p>`;
    chargerScript('lib/qrcode.js?v=1').then(() => { const qr = window.qrcode(0, 'M'); qr.addData(lien); qr.make(); if ($('#amQr')) $('#amQr').innerHTML = qr.createSvgTag({ cellSize: 5, margin: 2, scalable: true }); }).catch(() => $('#amQr')?.remove());
    f.onclick = async e => {
      const b = e.target.closest('[data-i]'); if (!b) return;
      if (b.dataset.i === 'copier') { try { await navigator.clipboard.writeText(lien); toast('Lien copié.'); } catch (x2) { prompt('Copiez ce lien :', lien); } return; }
      const n = await essayer(() => rpc('amis_lien', { gid, action: 'nouveau' }), b); if (n) { montrer(n); toast('L’ancien lien ne marche plus.'); }
    };
  };
  montrer(d);
}
function ficheRdv() {
  const r = S.etat.groupe.rdv;
  const f = feuille('Rendez-vous', `${r ? `<p style="margin:0 0 12px"><b>${esc(r.nom)}</b></p><div class="am-actions"><a class="btn btn-p btn-plein" href="${esc(lienVers(r.lat, r.lng, r.nom))}" data-fermer>Y aller avec le GPS</a><button type="button" class="btn btn-sec btn-plein" data-r="enlever">Enlever le rendez-vous</button></div>`
    : `<p class="muted" style="margin:0 0 12px">Un point que tout le groupe voit sur la carte.</p><form id="fRdv" class="f"><label>Nom du lieu <span class="aide">(facultatif)</span><input name="nom" maxlength="60" placeholder="Parking de la plage" autocomplete="off"></label>
      <div class="am-actions"><button class="btn btn-p btn-plein" name="ou" value="centre">Placer au centre de la carte</button><button class="btn btn-sec btn-plein" name="ou" value="moi">Placer là où je suis</button></div></form>`}`);
  const poser = (a, b) => essayer(async () => { await rpc('amis_rdv', { gid: S.gid, ...a }); f.close(); S.signal('nouveau'); await S.charger(); if (a.plat != null) { S.carte?.panTo([a.plat, a.plng]); toast('Rendez-vous placé.'); } }, b);
  f.addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) poser({ plat: null, plng: null }, b); });
  f.querySelector('#fRdv')?.addEventListener('submit', e => {
    e.preventDefault(); const nom = e.target.nom.value, b = e.submitter;
    if (b?.value === 'centre') { const c = S.carte.getCenter(); return poser({ plat: c.lat, plng: c.lng, nom_r: nom }, b); }
    if (P.pos) return poser({ plat: P.pos[0], plng: P.pos[1], nom_r: nom }, b);
    b.disabled = true; navigator.geolocation?.getCurrentPosition(p => { P.pos = [p.coords.latitude, p.coords.longitude]; poser({ plat: P.pos[0], plng: P.pos[1], nom_r: nom }, b); }, () => { b.disabled = false; toast('Position introuvable : autorisez la localisation, ou placez-le au centre de la carte.', true); }, { enableHighAccuracy: true, timeout: 12000 });
  });
}
const RAPIDES = ['J’arrive', 'Je suis arrivé', 'Vous êtes où ?', 'On s’arrête ici', 'Appelez-moi'];
function ficheMessages() {
  const f = feuille('Messages', `<p class="petit muted" style="margin:0 0 8px">Tout s’efface après 24 heures.</p><ul class="am-fil" id="amFil" aria-live="polite"></ul>
    <div class="am-rapides" role="group" aria-label="Messages rapides">${RAPIDES.map(t => `<button type="button" class="btn btn-s" data-rapide="${esc(t)}">${esc(t)}</button>`).join('')}</div>
    <form id="fAm" class="am-ecrire"><label class="sr-seul" for="amTxt">Votre message</label><input id="amTxt" name="t" maxlength="200" placeholder="Écrire au groupe" autocomplete="off" enterkeyhint="send"><button class="btn btn-p">Envoyer</button></form>`);
  const rendreFil = s => {
    const z = $('#amFil'); if (!z) return; const bas = z.scrollHeight - z.scrollTop - z.clientHeight < 60;
    z.innerHTML = s.messages.length ? s.messages.map(m => m.genre === 'info' ? `<li class="info">${esc(m.texte)}</li>` : `<li class="${m.mien ? 'mien' : ''}">${m.mien ? '' : `<small>${esc(m.prenom)}</small>`}${m.genre === 'voix' ? `<button type="button" class="am-voix ${m.lu ? '' : 'neuf'}" data-lire="${m.id}" ${A.joue?.id === m.id ? 'aria-busy="true"' : ''}>${I.lire}<span>${A.joue?.id === m.id ? 'Lecture…' : 'Message vocal'} ${secondes(m.duree)}</span></button>` : `<p>${esc(m.texte)}</p>`}<small>${heure(m.at)}${m.mien ? ` <button type="button" class="am-suppr" data-suppr="${m.id}">Effacer</button>` : ''}</small></li>`).join('') : '<li class="info">Aucun message pour l’instant. Maintenez le micro pour parler, ou écrivez.</li>';
    if (bas) z.scrollTop = z.scrollHeight;
  };
  const s = S; s.vues.add(rendreFil); f.addEventListener('close', () => s.vues.delete(rendreFil)); rendreFil(s); $('#amFil').scrollTop = 1e6; s.charger();
  const ecrireT = (t, b) => essayer(async () => { await rpc('amis_dire', { gid: s.gid, genre_m: 'texte', texte_m: t }); s.signal('nouveau'); await s.charger(); $('#amFil') && ($('#amFil').scrollTop = 1e6); return true; }, b);
  f.addEventListener('click', e => {
    const l = e.target.closest('[data-lire]'), r = e.target.closest('[data-rapide]'), x = e.target.closest('[data-suppr]');
    if (l) { const m = s.messages.find(y => y.id === l.dataset.lire); couperSon(); A.file = [m]; jouerSuivant(); }
    if (r) ecrireT(r.dataset.rapide, r);
    if (x) essayer(async () => { await rpc('amis_effacer', { mid: x.dataset.suppr }); s.messages = s.messages.filter(y => y.id !== x.dataset.suppr); rendreFil(s); }, x);
  });
  f.querySelector('#fAm').addEventListener('submit', async e => { e.preventDefault(); const t = e.target.t.value.trim(); if (t && await ecrireT(t, e.submitter)) e.target.reset(); });
}
function ficheGroupe() {
  const g = S.etat.groupe, gid = S.gid;
  const f = feuille(esc(g.nom), `<ul class="am-liste">${S.etat.membres.map(m => `<li><button type="button" data-ami="${m.id}" ${m.moi ? 'disabled' : ''}>${pastille(m)}<span><b>${esc(m.prenom)}${m.moi ? ' (vous)' : ''}</b><small>${[m.organisateur ? 'Organisateur' : '', m.bloque ? 'Bloqué' : m.partage ? 'Visible sur la carte' : 'Position masquée', m.la && !m.moi ? 'à l’écoute' : ''].filter(Boolean).join(', ')}</small></span>${m.moi ? '' : ICO.droite}</button></li>`).join('')}</ul>
    <div class="menu-g" style="margin-top:12px"><button type="button" class="menu-l" data-g="inviter"><span class="ico-l">${I.inviter}</span><div><b>Inviter quelqu’un</b></div>${ICO.droite}</button>
      <a class="menu-l" href="#/amis?tous=1" data-fermer><span class="ico-l">${ICO.gens}</span><div><b>Mes autres groupes</b></div>${ICO.droite}</a>
      ${g.a_moi ? `<button type="button" class="menu-l" data-g="nom"><span class="ico-l">${ICO.document}</span><div><b>Changer le nom</b></div></button>` : ''}
      <button type="button" class="menu-l ko" data-g="quitter"><span class="ico-l">${ICO.sortie}</span><div><b>Quitter le groupe</b></div></button>
      ${g.a_moi ? `<button type="button" class="menu-l ko" data-g="supprimer"><span class="ico-l">${ICO.poubelle}</span><div><b>Supprimer le groupe pour tous</b></div></button>` : ''}</div>`);
  f.addEventListener('click', async e => {
    const am = e.target.closest('[data-ami]'); if (am) { f.close(); return ficheAmi(am.dataset.ami); }
    const b = e.target.closest('[data-g]'); if (!b) return; f.close();
    if (b.dataset.g === 'inviter') return ficheInviter();
    if (b.dataset.g === 'nom') { const n = (prompt('Nom du groupe :', g.nom) || '').trim(); if (n && n !== g.nom) await essayer(async () => { await rpc('amis_renommer', { gid, nom_g: n }); await S?.charger(); }); return; }
    const sup = b.dataset.g === 'supprimer';
    if (!await UI.confirmer(sup ? `Supprimer « ${g.nom} » pour tout le monde ?` : `Quitter « ${g.nom} » ?`, { danger: true, oui: sup ? 'Supprimer' : 'Quitter', non: 'Annuler' })) return;
    await essayer(async () => { await rpc(sup ? 'amis_supprimer' : 'amis_quitter', { gid }); fermer(); ecrire(CLE_DERNIER, null); ecrire(CLE_PARTAGE, null); arreterSuivi(); toast(sup ? 'Groupe supprimé.' : 'Vous avez quitté le groupe.'); aller('#/amis?tous=1'); });
  });
}

// ================================================================ bouton « maintenir pour parler » (page Amis et GPS)
const boutonParler = petit => `<div class="am-ptt-z ${petit ? 'petit' : ''}"><p class="am-ptt-t" aria-live="polite"></p><button type="button" class="am-ptt" aria-label="Maintenir pour parler au groupe">${I.micro}</button><button type="button" class="am-annuler" hidden>Annuler</button></div>`;
function brancherParler(z) {
  const b = z.querySelector('.am-ptt'), t = z.querySelector('.am-ptt-t'), x = z.querySelector('.am-annuler'); let appui = 0, y0 = 0, x0 = 0;
  const commencer = () => { if (M.etat === 'parle' && M.verrou) { taire(true); return false; } if (M.etat !== 'repos') return false; appui = Date.now(); parler(); return true; };
  const relacher = envoyer => {
    if (!appui) return; const d = Date.now() - appui; appui = 0;
    if (envoyer && d < 350) { M.verrou = true; return maj(); }   // toucher bref : on parle sans tenir, un second toucher envoie
    taire(envoyer);
  };
  b.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); b.focus({ preventScroll: true }); x0 = e.clientX; y0 = e.clientY; if (commencer()) try { b.setPointerCapture(e.pointerId); } catch (er) { /* rien */ } });
  b.addEventListener('pointermove', e => { if (appui && Math.hypot(e.clientX - x0, e.clientY - y0) > 90) { appui = 0; taire(false); } });
  b.addEventListener('pointerup', () => relacher(true)); b.addEventListener('pointercancel', () => relacher(false)); b.addEventListener('contextmenu', e => e.preventDefault());
  b.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); commencer(); } });
  b.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); relacher(true); } });
  x.addEventListener('click', () => taire(false));
  const maj = () => {
    if (!z.isConnected) return S?.vues.delete(maj);
    const attend = A.file.length, dit = Object.keys(S?.parlent || {}).map(i => membre(i)?.prenom).filter(Boolean), cle = [M.etat, M.verrou, A.joue?.id, attend, dit.join(), S?.panne].join('|');
    if (z.dataset.cle === cle) return; z.dataset.cle = cle;   // le chrono n'est pas redessiné : pas de lecture en boucle par les lecteurs d'écran
    z.dataset.etat = A.joue ? 'ecoute' : M.etat; x.hidden = !(M.etat === 'parle' && M.verrou);
    b.setAttribute('aria-label', M.etat === 'parle' ? 'Envoyer le message vocal' : 'Maintenir pour parler au groupe'); b.setAttribute('aria-pressed', String(M.etat === 'parle'));
    t.innerHTML = M.etat === 'ouverture' ? 'Micro…' : M.etat === 'parle' ? `<b>Parlez</b> <span data-am-temps aria-hidden="true">0:01</span><br>${M.verrou ? 'Touchez le micro pour envoyer' : 'Relâchez pour envoyer, glissez pour annuler'}` : M.etat === 'envoi' ? 'Envoi…'
      : A.joue ? `<b>${esc(A.joue.prenom)} parle</b>` : attend ? `${pluriel(attend, 'message', 'messages')} à écouter : touchez l’écran` : dit.length ? `${esc(dit[0])} enregistre un message…` : S?.panne ? 'Connexion perdue, nouvel essai…' : 'Maintenez pour parler';
  };
  S.vues.add(maj); maj();
}
document.addEventListener('pointerdown', () => { if (S) { contexte(); setTimeout(jouerSuivant, 60); } }, { passive: true });   // les navigateurs n'autorisent le son qu'après un toucher

// ================================================================ pages
const intro = (titre, action) => `<div class="wrap am-intro"><h1>${titre}</h1><p class="am-chapo">Retrouvez vos proches sur la carte et parlez-leur d’une simple pression, comme avec un talkie-walkie.</p>
  <ul class="am-points"><li>${ICO.gens}<span><b>Vous choisissez qui vous voit</b><small>On entre dans un groupe seulement avec votre lien, 12 personnes au plus.</small></span></li>
    <li>${ICO.horloge}<span><b>Vous choisissez combien de temps</b><small>Une heure, quatre heures ou la journée. Un bouton arrête tout.</small></span></li>
    <li>${ICO.bouclier}<span><b>Rien n’est gardé</b><small>Seulement votre dernière position, et les messages s’effacent après 24 heures.</small></span></li></ul>${action}
  <p class="petit muted">Woolib doit rester ouvert à l’écran pour envoyer votre position et entendre vos amis. Au volant, laissez un passager parler. En cas d’urgence, appelez le 112.</p></div>`;
const accord = suite => `<form id="fAcc" class="am-accord"><label class="case-l"><input type="checkbox" name="ok" required><span>J’ai 15 ans ou plus. J’accepte que Woolib montre ma position aux groupes que je choisis, quand je le décide. <a href="confidentialite.html" target="_blank" rel="noopener">En savoir plus</a></span></label><button class="btn btn-p btn-plein">${suite}</button></form>`;
const brancherAccord = () => $('#fAcc')?.addEventListener('submit', e => { e.preventDefault(); essayer(async () => { await rpc('amis_accepter', { quinze_ans: true }); rendre(); }, e.submitter); });

async function pageRejoindre() {
  const code = (param().code || '').trim().toUpperCase(), a = code ? await q(sb.rpc('amis_apercu', { code_i: code })) : null;
  if (!a) return vue(`<div class="wrap"><div class="vide-etat" style="margin-top:30px"><span class="ico">${ICO.gens}</span><h1>Ce lien n’est plus valable</h1><p class="muted">Une invitation dure 48 heures. Demandez un nouveau lien à la personne qui vous invite.</p><a class="btn btn-p" href="#/amis">Mes groupes</a></div></div>`);
  if (a.id) return rediriger('#/amis/' + a.id);
  const titre = `${esc(a.par)} vous invite dans « ${esc(a.nom)} »`;
  if (!moi) return vue(intro(titre, `<div class="am-actions"><a class="btn btn-p btn-plein" href="#/connexion?retour=${encodeURIComponent(location.hash)}">Se connecter pour rejoindre</a><a class="btn btn-sec btn-plein" href="#/inscription?retour=${encodeURIComponent(location.hash)}">Créer un compte</a></div>`));
  const r = await q(sb.rpc('amis_groupes'));
  vue(intro(titre, r.accord ? `<button type="button" class="btn btn-p btn-plein" data-rejoindre>Rejoindre le groupe</button><p class="petit muted">${pluriel(a.nb, 'personne', 'personnes')} dans ce groupe. Votre position reste masquée tant que vous ne la partagez pas.</p>` : accord('Accepter et continuer')));
  brancherAccord();
  $('[data-rejoindre]')?.addEventListener('click', e => essayer(async () => { const x = await rpc('amis_rejoindre', { code_i: code }); if (x.erreur) throw new Error(x.erreur); toast('Bienvenue dans le groupe !'); rediriger('#/amis/' + x.id); }, e.currentTarget));
}
async function pageGroupes() {
  if (!moi) return vue(intro('Amis', `<div class="am-actions"><a class="btn btn-p btn-plein" href="#/connexion?retour=${encodeURIComponent('#/amis')}">Se connecter</a></div>`));
  const r = await q(sb.rpc('amis_groupes'));
  if (!r.accord) { vue(intro('Amis', accord('Commencer'))); return brancherAccord(); }
  const der = lire(CLE_DERNIER);
  if (!param().tous && r.groupes.length === 1) return rediriger('#/amis/' + r.groupes[0].id);
  if (!param().tous && r.groupes.some(g => g.id === der)) return rediriger('#/amis/' + der);
  vue(`<div class="wrap am-groupes">${barreDeplacer('amis')}<h1>Amis</h1><p class="muted">${r.groupes.length ? 'Choisissez un groupe pour ouvrir sa carte.' : 'Créez un premier groupe, puis envoyez le lien à vos proches.'}</p>
    ${r.groupes.length ? `<div class="liste-g">${r.groupes.map(g => `<a class="am-g" href="#/amis/${g.id}"><span class="am-pile" aria-hidden="true">${g.membres.slice(0, 3).map((p, i) => pastille({ id: g.id + i, prenom: p })).join('')}</span><span class="am-g-t"><b>${esc(g.nom)}</b><small>${esc(g.membres.join(', '))}</small><small>${[g.partage_jusqua ? 'Vous partagez votre position' : '', g.visibles ? pluriel(g.visibles, 'personne visible', 'personnes visibles') : ''].filter(Boolean).join(', ') || 'Personne sur la carte'}</small></span>${g.nouveaux ? `<span class="badge" aria-label="${pluriel(g.nouveaux, 'nouveau message', 'nouveaux messages')}">${g.nouveaux}</span>` : ''}${ICO.droite}</a>`).join('')}</div>` : ''}
    <section class="panneau am-creer"><h2>${r.groupes.length ? 'Nouveau groupe' : 'Votre premier groupe'}</h2><form id="fGr" class="f"><label>Nom du groupe<input name="nom" required minlength="2" maxlength="30" placeholder="Famille" autocomplete="off"></label>
      <div class="am-rapides" role="group" aria-label="Idées de nom">${['Famille', 'Sortie plage', 'Randonnée', 'Convoi'].map(n => `<button type="button" class="btn btn-s" data-nom="${n}">${n}</button>`).join('')}</div><button class="btn btn-p btn-plein">Créer le groupe</button></form></section>
    ${r.bloques.length ? `<section class="am-creer"><h2>Personnes bloquées</h2><ul class="am-liste">${r.bloques.map(b => `<li><span class="am-lb">${pastille(b)}<b>${esc(b.prenom)}</b><button type="button" class="btn btn-s" data-debloquer="${b.id}">Débloquer</button></span></li>`).join('')}</ul></section>` : ''}
    <p class="petit muted">On vous a invité ? Ouvrez simplement le lien reçu.</p></div>`);
  $('#fGr').addEventListener('submit', e => { e.preventDefault(); essayer(async () => { const id = await rpc('amis_creer', { nom_g: e.target.nom.value }); aller(`#/amis/${id}?inviter=1`); }, e.submitter); });
  $('#app').onclick = e => { const n = e.target.closest('[data-nom]'); if (n) $('#fGr').nom.value = n.dataset.nom;
    const d = e.target.closest('[data-debloquer]'); if (d) essayer(async () => { await rpc('amis_bloquer', { qui: d.dataset.debloquer, oui: false }); rendre(); }, d); };
}
async function pageGroupe(gid) {
  if (!exigeCompte()) return;
  const tour = navJeton, s = ouvrir(gid); s.carteGps = false; s.suivi = null;
  if (!s.etat) await s.charger(); if (S !== s || tour !== navJeton) return;
  ecrire(CLE_DERNIER, gid);
  vue(`<div class="am"><h1 class="sr-seul">${esc(s.etat.groupe.nom)}</h1><div id="amCarte" aria-label="Carte de vos amis"></div>
    <div class="am-haut"><button type="button" class="am-titre" data-am="groupe" aria-haspopup="dialog"><span><b></b><small></small></span>${ICO.bas}</button><button type="button" class="am-rond" data-am="inviter" aria-label="Inviter quelqu’un">${I.inviter}</button></div>
    <div class="am-cote"><button type="button" class="am-rond" data-am="cadrer" aria-label="Voir tout le monde sur la carte">${I.cadrer}</button><button type="button" class="am-rond" data-am="rdv" aria-label="Rendez-vous">${ICO.drapeau}</button></div>
    <section class="am-bas" aria-label="Partage et talkie-walkie"><div class="am-partage"></div><ul class="am-gens" aria-label="Membres du groupe"></ul>
      <div class="am-parler"><button type="button" class="am-act" data-am="messages">${I.bulle}<span>Messages</span></button>${boutonParler(false)}<button type="button" class="am-act" data-am="son"></button></div></section></div>`);
  temoin();
  const maj = () => {
    const z = $('.am'), e = s.etat; if (!z) return s.vues.delete(maj);
    const autres = e.membres.filter(m => !m.moi), vis = autres.filter(m => m.lat != null).length, ecrit = (sel, h) => { const n = z.querySelector(sel); if (n.dataset.h !== h) { n.dataset.h = h; n.innerHTML = h; } };
    z.querySelector('.am-titre b').textContent = e.groupe.nom; z.querySelector('.am-titre small').textContent = autres.length ? `${pluriel(autres.length, 'ami', 'amis')}, ${vis ? pluriel(vis, 'visible', 'visibles') : 'aucun visible'}` : 'Vous êtes seul pour l’instant';
    ecrit('.am-partage', e.partage_jusqua ? `<span class="on"><i aria-hidden="true"></i>Ils vous voient jusqu’à ${heure(e.partage_jusqua)}</span><button type="button" class="btn btn-s" data-am="stop">Arrêter</button>` : `<span>Votre position est masquée</span><button type="button" class="btn btn-p btn-s" data-am="partager">Partager</button>`);
    const la = new Date(e.maintenant).getTime();
    ecrit('.am-gens', autres.length ? autres.map(m => `<li><button type="button" data-ami="${m.id}" class="${s.suivi === m.id ? 'on' : ''}">${pastille(m, (m.lat != null ? '' : 'off ') + (A.joue?.auteur === m.id || s.parlent[m.id] ? 'parle' : ''))}<b>${esc(m.prenom)}</b><small>${m.bloque ? 'bloqué' : m.lat != null ? (P.pos ? loin(metres(...P.pos, m.lat, m.lng)) : depuisQuand((la - new Date(m.at).getTime()) / 1000)) : m.partage ? 'en attente' : 'masqué'}</small></button></li>`).join('')
      : `<li class="am-seul"><button type="button" class="btn btn-p btn-plein" data-am="inviter">${I.inviter} Inviter un proche</button></li>`);
    const n = s.messages.filter(m => !m.lu).length; ecrit('[data-am=messages]', `${I.bulle}<span>Messages</span>${n ? `<span class="badge">${n}</span>` : ''}`); ecrit('[data-am=son]', `${A.ecoute ? I.son : I.muet}<span>${A.ecoute ? 'Écoute' : 'Muet'}</span>`);
    z.querySelector('[data-am=son]').setAttribute('aria-pressed', String(A.ecoute));
  };
  s.vues.add(maj); maj(); brancherParler($('.am-ptt-z'));
  const cadrer = () => { const p = s.points(); if (!p.length || !s.carte) return; if (p.length === 1) s.carte.setView(p[0], 15); else s.carte.fitBounds(p, { paddingTopLeft: [50, 110], paddingBottomRight: [50, matchMedia('(max-width:1023px)').matches ? $('.am-bas').offsetHeight + 40 : 60], maxZoom: 16 }); };
  $('#app').onclick = e => {
    const am = e.target.closest('[data-ami]'); if (am) { const m = membre(am.dataset.ami); if (m?.lat != null) s.carte?.setView([m.lat, m.lng], Math.max(s.carte.getZoom(), 15)); return ficheAmi(am.dataset.ami); }
    const b = e.target.closest('[data-am]'); if (!b) return;
    ({ groupe: ficheGroupe, inviter: ficheInviter, messages: ficheMessages, rdv: ficheRdv, partager: fichePartage, stop: () => arreterPartage(b), cadrer: () => { s.suivi = null; if (s.points().length) cadrer(); else toast('Personne n’est encore sur la carte.'); },
      son: () => { A.ecoute = !A.ecoute; ecrire('wl-amis-muet', A.ecoute ? null : '1'); if (!A.ecoute) couperSon(); s.maj(); toast(A.ecoute ? 'Vous entendez vos amis.' : 'Voix coupées : les messages restent dans « Messages ».'); } })[b.dataset.am]?.();
  };
  const L = await chargerCarte(); if (S !== s || !$('#amCarte')) return;
  const c = CENTRES[territoireActif()] || CENTRES.Martinique, carte = L.map($('#amCarte'), { zoomControl: false }).setView([c[0], c[1]], c[2]);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(carte);
  carte.on('dragstart', () => { s.suivi = null; }); s.poser(carte, L); cadrer();
  try { AMIS_MODULE.verrou = await navigator.wakeLock?.request('screen'); } catch (e) { /* réglage du téléphone */ }
  if (param().inviter) { history.replaceState(history.state, '', '#/amis/' + gid); if (tour === navJeton) ficheInviter(); }
}
APP.pages.amis = async (sous, ...r) => {
  await chargerRegistre();
  if (!AMIS) return vue(`<div class="wrap"><div class="vide-etat" style="margin-top:30px"><span class="ico">${ICO.gens}</span><h1>Amis arrive bientôt</h1><p class="muted">Vous pourrez voir vos proches sur la carte et leur parler.</p><a class="btn btn-p" href="#/bouger">Se déplacer</a></div></div>`);
  if (!sous || sous !== S?.gid) fermer();
  if (sous === 'rejoindre') return pageRejoindre();
  if (sous && /^[0-9a-f-]{36}$/.test(sous)) return pageGroupe(sous);
  return pageGroupes();
};

return {
  // appelé par APP.quitter (app.js) : la voix et la carte s'arrêtent hors d'Amis et du GPS ; la position continue jusqu'à la fin choisie
  quitter(h) { AMIS_MODULE.verrou?.release?.().catch(() => {}); AMIS_MODULE.verrou = null; if (!/^#\/(amis|gps)/.test(h)) fermer(); else if (S) { S.carte = null; S.marques.clear(); } setTimeout(temoin, 400); },
  reprendre() { if (finPartage()) suivre(false); },
  deconnexion() { fermer(); ecrire(CLE_PARTAGE, null); ecrire(CLE_DERNIER, null); arreterSuivi(); },
  // GPS : les amis du dernier groupe ouvert et le bouton pour parler, pendant le guidage
  async embarquer(carte, L, hote) {
    const gid = lire(CLE_DERNIER); if (!moi || !gid) return;
    const s = ouvrir(gid); s.carteGps = true; if (!s.etat) await s.charger(); if (S !== s || !hote.isConnected) return;
    s.poser(carte, L); const z = document.createElement('div'); z.className = 'am-gps'; z.innerHTML = boutonParler(true); hote.append(z); brancherParler(z.firstElementChild);
  },
  verrou: null
};
})();
