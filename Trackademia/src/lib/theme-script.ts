export const THEME_KEY = "trackademia-theme"
export const SIDEBAR_KEY = "trackademia-sidebar"
/** "reduce" = minimal motion, absent = follow the OS setting */
export const MOTION_KEY = "trackademia-motion"

/** Runs synchronously in <head> before first paint so the theme, collapsed sidebar and reduced-motion choice never flash.
 *  With no stored theme it follows the OS, live. */
export const themeInitScript = `(function(){try{var d=document.documentElement,m=window.matchMedia('(prefers-color-scheme: light)');var set=function(t){d.classList.toggle('dark',t==='dark');d.style.colorScheme=t};var t=localStorage.getItem('${THEME_KEY}');set(t==='light'||t==='dark'?t:(m.matches?'light':'dark'));m.addEventListener('change',function(e){var s=localStorage.getItem('${THEME_KEY}');if(s!=='light'&&s!=='dark')set(e.matches?'light':'dark')});if(localStorage.getItem('${SIDEBAR_KEY}')==='collapsed')d.dataset.sidebar='collapsed';if(localStorage.getItem('${MOTION_KEY}')==='reduce')d.dataset.motion='reduce'}catch(e){document.documentElement.classList.add('dark')}})()`
