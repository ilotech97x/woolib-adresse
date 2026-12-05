/* Woolib — thème clair / sombre / auto (02/12, refonte lot 1). Chargé dans <head>, sans différé : le thème est posé avant le premier affichage (pas d'éclair blanc).
   Le choix est gardé sur l'appareil (localStorage « wl-theme » : clair, sombre ou rien = auto). Les couleurs sont dans theme.css (html[data-theme] et prefers-color-scheme). */
(() => {
  'use strict';
  const CLE = 'wl-theme', COULEURS = { clair: '#FFF9F5', sombre: '#15110F' };
  const lire = () => { try { const v = localStorage.getItem(CLE); return v === 'clair' || v === 'sombre' ? v : 'auto'; } catch (e) { return 'auto'; } };
  const appliquer = () => {
    const v = lire(), r = document.documentElement;
    if (v === 'auto') delete r.dataset.theme; else r.dataset.theme = v;
    const sombre = v === 'sombre' || (v === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.querySelectorAll('meta[name=theme-color]').forEach(m => { m.content = COULEURS[sombre ? 'sombre' : 'clair']; m.removeAttribute('media'); });
  };
  const ecrire = v => { try { if (v === 'auto') localStorage.removeItem(CLE); else localStorage.setItem(CLE, v); } catch (e) { /* stockage indisponible : le choix vaut pour cette visite seulement */ } appliquer(); };
  window.WLTHEME = { lire, ecrire };
  if (lire() !== 'auto') document.documentElement.dataset.theme = lire();
  document.addEventListener('DOMContentLoaded', appliquer);
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if (lire() === 'auto') appliquer(); });
})();
