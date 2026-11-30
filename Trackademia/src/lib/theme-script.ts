export const THEME_KEY = "trackademia-theme"
export const SIDEBAR_KEY = "trackademia-sidebar"

/** Runs synchronously in <head> before first paint so the theme (and the collapsed sidebar) never flashes. */
export const themeInitScript = `(function(){try{var t=localStorage.getItem('${THEME_KEY}');if(t!=='light'&&t!=='dark'){t=window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'}var d=document.documentElement;d.classList.toggle('dark',t==='dark');d.style.colorScheme=t;if(localStorage.getItem('${SIDEBAR_KEY}')==='collapsed')d.dataset.sidebar='collapsed'}catch(e){document.documentElement.classList.add('dark')}})()`
