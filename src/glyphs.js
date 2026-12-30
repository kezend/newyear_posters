const d={
 plane:'M2.35 10.46 21 3.15c.64-.25 1.05.18.92.83l-3.37 16.08c-.12.59-.61.79-1.13.42L10 15.03l7.02-7.1L7.47 13.5l-5.12-1.73c-.78-.27-.75-1.01 0-1.31ZM10 15.03l-.17 4.48 3.05-2.35',
 outgoing:'M5 19 19 5M6 5h13v13',
 orbit:'M2 6l5 1.5v10L2 19zm20 0-5 1.5v10l5 1.5zM9.5 8h5v9h-5z',
 scenes:'M9.45 2.4c.7 5.26 2.1 7.07 7.03 7.7-4.93.74-6.33 2.34-7.03 7.59C8.7 12.45 7.22 10.8 2.4 10.1c4.82-.68 6.3-2.43 7.05-7.7zM18.6 12.9c.24 2.98 1.36 4.28 3.7 4.54-2.34.29-3.46 1.53-3.7 4.15-.33-2.62-1.37-3.86-3.79-4.15 2.42-.26 3.46-1.56 3.79-4.54zM18.2 2.54v4.28m-2.13-2.15h4.25',
 up:'M5 15.2 12 8l7 7.2',
 tick:'M4.8 12.6 9.6 17.2 19.4 6.9',
 festive:'M12 2l-1.8 3.4h3.6zM7 9h3v4H7zm7 0h3v4h-3zM3 17h3v4H3zm7.5 0h3v4h-3zm7.5 0h3v4h-3z',
 spruce:'M12 2l-5.5 7h3L4 15h3L2 20h20l-5-5h3l-5.5-6h3zM12 20v2',
 hand:'M7 12V5.4a1.5 1.5 0 0 1 3 0v5.2-7.1a1.5 1.5 0 1 1 3 0v7.1-5.8a1.5 1.5 0 0 1 3 0v6.4-4.6a1.5 1.5 0 0 1 3 0v7.8c0 4.4-2.5 7.1-6.5 7.1-3.1 0-4.5-1.3-6.3-3.7l-3.5-5c-1.1-1.8 1-3.4 2.4-2.1L7 13z',
 settings:'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
 full:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
 exitfull:'M9 3v6H3m12-6v6h6M3 15h6v6m6 0v-6h6',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 keyboard:'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2M6 9h.1M9 9h.1M12 9h.1M15 9h.1M18 9h.1M6 12h.1M9 12h.1M12 12h.1M15 12h.1M18 12h.1M8 15h8',
 prev:'M20 12H4m6.8-6.7L4 12l6.8 6.7',next:'M4 12h16m-6.8-6.7L20 12l-6.8 6.7',close:'M5 5l14 14M5 19 19 5',plus:'M4 12h16m-8-8v16',minus:'M4 12h16',
 flip:'M6 8V3h12v5M6 16v5h12v-5M3.3 9.6C2.4 10.2 2 10.8 2 11.5c0 2 4.4 3.6 10 3.6 5.5 0 10-1.6 10-3.6 0-.7-.5-1.4-1.5-2.1M9 12l3.25 3.1-3.25 3',
 fit:'M4 8V4h4m8 0h4v4M4 16v4h4m8 0h4v-4M9 8h6v8H9z',
 glass:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6M7 10h6m-3-3v6',
 turn:'M3 10a9 9 0 1 1 1.6 7M3 4v6h6',home:'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0M12 2v4m0 12v4M2 12h4m12 0h4M13 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
 eye:'M2 12Q12-2 22 12Q12 26 2 12zM15.4 12a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 0 1 6.8 0',
 face:'M3 8V5a2 2 0 0 1 2-2h3m8 0h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3M8 9v2m8-2v2m-7 4q3 3 6 0',
 play:'M6 3.7 20 12 6 20.3z',pause:'M8 5v14m8-14v14',
 walk:'M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4m12-8 4 4-4 4M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 room:'M12 2 21 7v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10',
 camera:'M4 6h4l1.5-2h5L16 6h4a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0'
};
export function icon(name){
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" class="ico" aria-hidden="true"><path d="'+d[name]+'"/></svg>';
}
export function addIcons(){
  for(const node of document.querySelectorAll('[data-icon]'))node.innerHTML=icon(node.dataset.icon);
}
