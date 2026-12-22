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
