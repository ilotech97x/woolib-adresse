/* Woolib « Pour un proche » : page publique de suivi #/proche/<jeton>, sans compte. Elle ne montre que ce que renvoie suivi_proche() (proche.sql) :
   l'état, le commerce, le prénom du livreur, l'heure estimée et le petit mot. Aucune adresse, aucun téléphone. Rafraîchie toutes les 15 s.
   Code dans une IIFE (portée globale partagée) ; aucun JS en ligne (CSP). */
(() => {
'use strict';

// état (statut de la commande) -> [étape de la frise 0 à 4, grand titre]
const ETATS = { envoyee: [0, 'Commande envoyée'], acceptee: [1, 'Commande acceptée'], en_preparation: [2, 'En cuisine'], prete: [2, 'Prête, un livreur arrive'],
  en_livraison: [3, 'En route vers vous'], livree: [4, 'Livrée, bon appétit !'], retiree: [4, 'Retirée'] };
const ETAPES = ['Reçue', 'Acceptée', 'En préparation', 'En route', 'Livrée'];

const carte = d => {
  const fini = ['refusee', 'annulee'].includes(d.statut), [i, titre] = ETATS[d.statut] || [0, 'Commande en cours'];
  return `<div class="wrap proche-pub"><span class="px">Livraison pour vous</span><h1>${CATALOGUE ? 'Un repas arrive pour vous' : esc(d.commerce)}</h1>${CATALOGUE ? `<p class="muted petit">Préparé par ${esc(d.commerce)}</p>` : ''}
    ${fini ? `<div class="verdict ko"><big>😕</big>Cette commande a été annulée.</div>`
      : `<p class="suivi-grand" aria-live="polite">${esc(titre)}</p>
        ${d.heure_estimee && i < 4 ? `<p class="muted" style="margin:-6px 0 10px">Arrivée prévue vers ${esc(new Date(d.heure_estimee).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }))}</p>` : ''}
        <ol class="frise frise-5" aria-label="Étapes de la commande" style="--fait:${i}">${ETAPES.map((t, k) => `<li class="${k < i || (k === i && i === 4) ? 'faite' : k === i ? 'actuelle' : ''}" ${k === i ? 'aria-current="step"' : ''}><span class="f-pt">${k < i || (k === i && i === 4) ? '✓' : ''}</span><span class="f-t">${t}</span></li>`).join('')}</ol>`}
    ${d.livreur && !fini && i < 4 ? `<div class="livreur-c"><span class="liv-av" aria-hidden="true">${esc(d.livreur[0].toUpperCase())}</span><div class="liv-t"><b>${esc(d.livreur)}</b><small>est votre livreur Woolib</small></div></div>` : ''}
    ${d.mot ? `<div class="panneau proche-mot"><span class="px">Un petit mot pour vous</span><p style="margin:4px 0 0">${esc(d.mot)}</p></div>` : ''}
    <p class="muted petit">Cette page se met à jour toute seule. Pour votre sécurité, aucune adresse ni numéro n’y apparaît.</p></div>`;
};

APP.pages.proche = async jeton => {
  const j = String(jeton || '').toLowerCase();
  const dessiner = async () => {
    const d = /^[0-9a-f]{32}$/.test(j) ? await q(sb.rpc('suivi_proche', { jeton: j })).catch(() => undefined) : null;
    if (d === undefined) return;   // réseau coupé : on garde l'écran et on réessaie
    if (!d) { clearInterval(suivi); suivi = null; return vue('<div class="wrap vide-etat" style="margin-top:30px"><h1>Lien introuvable</h1><p>Ce lien de suivi n’existe pas ou n’est plus valable.</p><a href="#/">Accueil Woolib</a></div>'); }
    vue(carte(d));
    if (['livree', 'retiree', 'refusee', 'annulee'].includes(d.statut)) { clearInterval(suivi); suivi = null; }
  };
  attente(); await chargerRegistre();
  await dessiner();
  clearInterval(suivi); suivi = setInterval(() => { if (location.hash.startsWith('#/proche/') && !document.hidden) dessiner().catch(() => {}); }, 15000);
};
})();
