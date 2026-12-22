// Fixed artwork only. All labels and game data are supplied separately as text.
const art = {
  canister: '<path fill="#455665" d="M5 10 10 4h9v5l5 3 3 4v12H5z"/><path fill="#fff1d3" d="m9 10 3-3h4v3z"/><path fill="#f3ad42" d="m21 6 6 4-2 4-6-4z"/><path fill="#66c7b9" d="M16 14s-4 5-4 7a4 4 0 0 0 8 0c0-2-4-7-4-7z"/>',
  rats: '<path d="M9 17Q1 19 3 11m12 13q-12 8-12-1" fill="none" stroke="#dc939f"/><path fill="#918799" d="M7 15c0-8 9-10 13-4l5 4-6 3H9z"/><circle cx="17" cy="9" r="3" fill="#edabb0"/><path fill="#b3a5b1" d="M10 23c0-7 10-10 14-4l6 5-9 2h-7z"/><circle cx="22" cy="18" r="3" fill="#edabb0"/><path d="M26 22h.1"/>',
  trap: '<path fill="#75888a" d="m3 13 3-7 3 5 4-7 3 6 4-6 2 7 5-4 2 7-5 8H8z"/><ellipse cx="16" cy="18" rx="8" ry="5" fill="#efb44d"/><path fill="#b3c4bc" d="m3 17 6 4 1-5 5 6 3-6 4 5 6-7-2 11-11 4-10-5z"/>',
  nitro: '<g transform="rotate(18 16 16)"><path fill="#f3ad42" d="M7 3h6v5H7zm12 0h6v5h-6z"/><rect x="4" y="7" width="12" height="22" rx="5" fill="#3989e4"/><rect x="16" y="7" width="12" height="22" rx="5" fill="#3989e4"/><path fill="#bad2d0" d="M4 13h24v4H4z"/></g>',
  bolts: '<path fill="#a9c2c3" d="m6 3 7 1 4 6-4 4 10 10-4 4L9 17l-4 2-3-8z"/><path d="m14 21 5-3m-2 6 5-3"/><path fill="#f3ad42" fill-rule="evenodd" d="m23 10 6 4 1 7-6 4-7-3-1-8z M23 15l-3 3 3 3 3-3z"/>',
  slot: '<path d="M27 9v9h-3" fill="none"/><circle cx="27" cy="7" r="3" fill="#ffcc47"/><rect x="3" y="4" width="21" height="25" rx="3" fill="#d9385e"/><path fill="#fff1d3" d="M6 9h15v9H6z"/><path d="M11 9v9m5-9v9M9 24h9"/>',
  limo: '<path fill="#ffc545" d="m2 18 5-2 4-5h10l4 5 5 2v6H2z"/><path fill="#54798b" d="m8 16 3-4h10l3 4z"/><path d="M16 12v4"/><path fill="#ffd658" d="m10 4 4 2 2-4 3 4 3-2-2 6h-8z"/><g fill="#455153"><circle cx="8" cy="24" r="3"/><circle cx="25" cy="24" r="3"/></g>',
  sound: '<path fill="#ffca59" d="M3 12h6l8-7v22l-8-7H3z"/><path d="M21 11q5 5 0 10m4-15q9 10 0 20" fill="none"/>',
  mute: '<path fill="#adc8c3" d="M3 12h6l8-7v22l-8-7H3z"/><path d="m21 12 8 8m0-8-8 8" stroke="#d85a49" stroke-width="3"/>',
  wrench: '<path fill="#adc8c3" d="M22 4a8 8 0 0 0-10 10L3 23a3.5 3.5 0 0 0 5 5l10-10a8 8 0 0 0 10-10l-6 5-4-4z"/>',
  jack: '<path fill="#f3ad42" d="m5 17 10-10 11 10-11 9z"/><path fill="#fff1d3" d="m11 17 4-4 5 4-5 4z"/><path d="M9 6h13M5 27h21M3 17h24l3-6" fill="none"/>',
  scanner: '<path d="M12 24v3q0 4 7 3l6-3" fill="none"/><rect x="6" y="3" width="18" height="22" rx="3" fill="#627c80"/><path fill="#69dfcb" d="M9 7h12v8H9z"/><path d="M10 20h3m4 0h3"/>',
  oil: '<path fill="#ffc545" d="M6 9h12l3 5 6-4 3 3-7 9v5H4V12z"/><path d="M7 5h9v4H7z" fill="#eb6539"/><path d="M14 15s-4 4-4 6a4 4 0 0 0 8 0c0-2-4-6-4-6z" fill="#fff3b1"/>',
  wheel: '<circle cx="16" cy="16" r="13" fill="#455153"/><circle cx="16" cy="16" r="8" fill="#b9cfca"/><path d="m16 9 2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#fccc56"/>',
  engine: '<path fill="#ea7244" d="M3 11h6l3-4h9v4h4v4l4-2v12l-5-2-3 3H10l-4-5H3z"/><path d="M11 4h11m-6 0v3M2 14v7"/><path fill="#ffd569" d="m18 12-6 7h4l-1 4 7-8h-5z"/>',
  money: '<path d="m2 10 25-5 3 17-25 5z" fill="#57ce9e"/><circle cx="16" cy="16" r="4" fill="#ddf0b5"/><path d="m7 15 1 4m15-8 1 4"/>',
  star: '<path fill="#ffcc47" d="m16 2 4.3 8.6 9.5 1.5-7 6.7 1.6 9.6-8.4-4.6-8.4 4.6 1.6-9.6-7-6.7 9.5-1.5z"/>',
  clock: '<path d="M12 3h8m-4 0v4m9 2 2-2"/><circle cx="16" cy="18" r="11" fill="#ffe2a1"/><path d="M16 11v7l5 2" fill="none"/>',
  alarm: '<path fill="#fa7544" d="M7 24v-7a9 9 0 0 1 18 0v7z"/><path fill="#ffc244" d="M4 24h24v4H4z"/><path d="m4 6 3 3m9-7v3m12 1-3 3M12 17q0-4 3-5" fill="none"/>',
  lock: '<path d="M9 15V9a7 7 0 0 1 14 0v6" fill="none"/><rect x="5" y="13" width="22" height="16" rx="2" fill="#f4b94c"/><path d="M16 18v6"/>',
  camera: '<path d="M8 28v-7h7" fill="none"/><path fill="#fff1d3" d="m3 9 20-4 3 10-20 5z"/><path fill="#455153" d="m24 7 5-1 2 8-5 1z"/><circle cx="9" cy="13" r="1.6" fill="#fa4a34"/>',
  police: '<path fill="#4f8fee" d="M16 3l11 4v8q0 9-11 14Q5 24 5 15V7z"/><path fill="#ffcc47" d="m16 9 2 4.300 4.700.5-3.500 3.200 1 4.700-4.200-2.400-4.200 2.400 1-4.700-3.500-3.200 4.700-.5z"/>',
  safe: '<rect x="3" y="5" width="26" height="23" rx="4" fill="#75888a"/><rect x="6" y="8" width="20" height="17" rx="2" fill="#adc8c3"/><circle cx="15" cy="16" r="5" fill="#f3ad42"/><path d="m12 13 6 6m5-7v8"/>',
  bank: '<path fill="#62948d" d="M6 3h20v15l2 3v8H4v-8l2-3z"/><path fill="#78e4c9" d="M9 7h14v9H9z"/><path d="M9 21h14m-11 4h8"/>',
  phone: '<path fill="#db4951" d="M6 7l4-4h12l4 4v22H6z"/><path fill="#fff1d3" d="M9 7h14v4H9z"/><path fill="#76969e" d="M9 14h14v12H9z"/><path d="M13 16q-3 5 5 8l2-2-3-2-1 1-2-3 1-1z"/>',
  spray: '<g transform="rotate(12 16 16)"><path fill="#adc8c3" d="M13 3h6v4l3 3v17H9V10l4-3z"/><path fill="#ad64c4" d="M9 12h13v13H9z"/><path fill="#fff1d3" d="m16 14-3 5 3 2 3-2z"/></g><path d="m24 5 4-2m-4 5h5"/>',
  cracker: '<path d="M11 10q0-9 5-6t8-2" fill="none"/><path fill="#e15648" d="m4 10 6-2 7 19-6 2z m9-1 6-2 7 18-6 2z"/><path d="m8 20 13-5" stroke="#ffd368"/>',
  glue: '<path fill="#64c8b3" d="m6 4 19 3-6 16-8-1z"/><path fill="#fff1d3" d="m10 11 12 2-2 5-9-1z"/><path fill="#ac71b9" d="m11 23 8 1-1 5-8-1z"/>',
  skunk: '<path fill="#394554" d="M14 21C0 24 0 3 9 3c9-1 1 11 8 12q7-4 10 4l3 4-6 2-3 3H9z"/><path fill="#fff1d3" d="M7 5q5-2 4 5-1 6 5 9Q7 17 8 11z"/><circle cx="24" cy="20" r="1"/>',
  pick: '<circle cx="9" cy="9" r="5" fill="none"/><path d="m10 13 4 15 4-2m-5-14 12 12 3-4" fill="none" stroke="#adc8c3" stroke-width="3"/><path d="m10 13 2 7m1-8 5 5" stroke="#f3ad42" stroke-width="4"/>',
  box: '<path fill="#cd9458" d="m3 9 13-6 13 6v15l-13 6-13-6z"/><path d="m3 9 13 6 13-6m-13 6v15" fill="none"/><path fill="#f3d09a" d="m8 7 4-2 14 6-4 2z"/><path d="m6 15 7 3"/>',
  cash: '<path fill="#438565" d="m3 12 23-6 3 14v4L6 29z"/><path fill="#7ad6a4" d="m3 9 23-6 3 15-23 6z"/><path fill="#ffe2a1" d="m12 7 6-2 3 16-6 1z"/>',
  flag: '<path d="M5 29V4"/><path fill="#fff1d3" d="M6 5q6-4 12-1t10-1v15q-6 4-11 1T6 20z"/><path fill="#243546" stroke="none" d="M7 6l6-2v7l-6 2zm6 5 7 1v7l-7-2zm7-6 7-1v7l-7 1z"/>',
  vip: '<path fill="#35414b" d="m2 18 7-2 4-6h7l4 6 6 2v7H2z"/><path fill="#82bcc0" d="m10 16 4-5h5l3 5z"/><path d="M4 20h24" stroke="#ffc545"/><g fill="#ffc545"><circle cx="8" cy="24" r="3"/><circle cx="24" cy="24" r="3"/></g>',
  crown: '<path fill="#ffc545" d="m3 8 8 6 5-11 5 11 8-6-4 18H7z"/><path d="M8 21h16"/><circle cx="16" cy="18" r="2" fill="#ed7452"/>',
  moon: '<path fill="#ffe2a1" d="M21 3A13 13 0 1 0 29 21 12 12 0 0 1 21 3z"/><path fill="#9cd5d0" d="m25 5 1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/>',
  sun: '<path d="M16 2v4m0 20v4M2 16h4m20 0h4M6 6l3 3m14 14 3 3M6 26l3-3M23 9l3-3"/><circle cx="16" cy="16" r="8" fill="#ffc545"/>',
  rain: '<path fill="#9ebdc7" d="M7 20a5 5 0 0 1-1-10q4-10 12-4 6-3 8 5 8 7-1 9z"/><path d="m9 23-3 5m12-5-3 6m11-6-2 4" stroke="#65b7dc"/>',
  fog: '<path fill="#adc8c3" d="M5 16q-4-7 4-8 6-10 14 0 7 0 6 8z"/><path d="M4 20h16m4 0h4M8 25h18" stroke="#c3d6c9" stroke-width="3"/>',
  contract: '<path fill="#fff1d3" d="M6 3h16l5 5v21H6z"/><path d="M21 4v5h5M10 12h11m-11 5h7" fill="none"/><path d="m12 23 4-3 2 4 5-3" stroke="#469478" fill="none"/>',
  target: '<circle cx="16" cy="16" r="13" fill="#d9574d"/><circle cx="16" cy="16" r="9" fill="#fff1d3"/><circle cx="16" cy="16" r="4" fill="#f3ad42"/>',
  bolt: '<path fill="#ffd658" d="M17 2 5 18h9l-3 12 16-19h-9l5-9z"/>',
  bulb: '<path fill="#ffd658" d="M11 23c0-5-5-7-5-12a10 10 0 0 1 20 0c0 6-5 8-5 12z"/><path fill="#adc8c3" d="M11 23h10l-2 6h-6z"/><path d="m12 13 4 5 4-5m-4 5v5" fill="none"/>',
  garage: '<path fill="#d58d54" d="M3 12 16 3l13 9v16H3z"/><path fill="#adc8c3" d="M8 13h16v15H8z"/><path d="M9 17h14m-14 4h14m-14 4h14"/>',
  queue: '<path d="M4 4v24m24-24v24" stroke="#eec58a" stroke-dasharray="4 4"/><path fill="#71c7af" d="m10 5 2-2h8l2 2v8H10z"/><path fill="#eaa154" d="m10 21 2-3h8l2 3v8H10z"/><path d="M13 8h6m-6 15h6"/>',
  sign: '<path d="M9 22v7m14-7v7"/><rect x="2" y="5" width="28" height="18" rx="3" fill="#44636b"/><path fill="#ffd658" d="m5 14 5-5v3h9l3-2 4 3-4 4-3-2h-9v3z"/>',
  siren: '<path fill="#de4e51" d="M7 24v-9a9 9 0 0 1 18 0v9z"/><path fill="#adc8c3" d="M4 23h24v5H4z"/><path d="M11 16q0-5 4-5" fill="none" stroke="#ffe2a1"/><path d="m3 6 3 3m20 0 3-3"/>',
  generator: '<rect x="3" y="9" width="26" height="18" rx="3" fill="#e9a048"/><path d="M10 9V5h12v4M8 14v8m4-8v8" fill="none"/><circle cx="22" cy="18" r="4" fill="#91aaad"/>',
  gear: '<path fill="#92abad" d="m13 3 6 0 1 4 4-2 4 4-2 4 4 1v5l-4 1 2 4-4 4-4-2-1 4h-6l-1-4-4 2-4-4 2-4-4-1v-5l4-1-2-4 4-4 4 2z"/><circle cx="16" cy="16" r="6" fill="#ffc545"/>',
  motor: '<path fill="#75a6aa" d="M3 12h5V8h14v4h5v12h-5v3H9v-3H3z"/><path fill="#edac53" d="M8 5h15v4H8z"/><path d="M11 14v6m4-6v6m4-6v6m8-5h3v7h-3" fill="none"/>',
  armor: '<path fill="#7c979e" d="m3 7 13-4 13 4-2 12q-3 6-11 10Q6 24 5 19z"/><path fill="#bcd1cf" d="m16 7 9 3-2 8-7 6z"/><path d="m8 11 1 6"/>',
  tires: '<ellipse cx="12" cy="13" rx="9" ry="11" fill="#455153"/><ellipse cx="12" cy="13" rx="4" ry="6" fill="#a9c2c3"/><ellipse cx="20" cy="19" rx="9" ry="11" fill="#455153"/><ellipse cx="20" cy="19" rx="4" ry="6" fill="#b9cfca"/>',
  paint: '<path fill="#ad70bb" d="M3 11h20v9H13l-2 7H6l1-8H3z"/><path fill="#64cbb7" d="M9 5h8l2 6H7zm14 5h5v11h-5z"/><path d="M7 15h11"/>',
  magnet: '<path fill="#db514c" d="M4 5h7v13a5 5 0 0 0 10 0V5h7v13a12 12 0 0 1-24 0z"/><path fill="#bad2d0" d="M4 4h7v7H4zm17 0h7v7h-7z"/>',
  nails: '<path fill="#a9c2c3" d="m5 6 9-3 1 4-3 1 6 17-5-3-4-13-3 1zm13 3 10 3-1 4-3-1-5 15-1-6 3-10-4-1z"/>',
  market: '<path fill="#745385" d="m5 5 22 0 3 8H2z"/><path d="M5 14v12m22-12v12"/><path fill="#bf925f" d="M3 21h26v7H3z"/><path fill="#4a4358" d="M8 21q0-13 6-12 5 2 6 12z"/><circle cx="24" cy="15" r="3" fill="#ed9dee"/>',
  bot: '<path d="M16 4v5"/><circle cx="16" cy="4" r="2" fill="#f3ad42"/><rect x="3" y="9" width="26" height="18" rx="5" fill="#92abad"/><path fill="#344751" d="M7 13h18v7H7z"/><path d="M11 16h2m6 0h2" stroke="#6be2c0"/><path d="M12 23h8"/>',
  cuffs: '<path d="m11 10 4-4 5 3 2 5" stroke="#9ebdc7" stroke-width="4" fill="none"/><g fill="#97afb5" fill-rule="evenodd"><path d="M10 9a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm0 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"/><path d="M23 14a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm0 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/></g>',
} as const;

export type IconName = keyof typeof art;
export function icon(name: IconName, label?: string) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('stroke', '#192c30');
  svg.setAttribute('stroke-width', '2.2');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('focusable', 'false');
  if (label) {
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', label);
  } else svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = art[name];
  return svg;
}
