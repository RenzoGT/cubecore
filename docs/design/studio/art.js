const icons = {
  home: "M3 10 12 3l9 7v9a2 2 0 0 1-2 2h-5v-7h-4v7H5a2 2 0 0 1-2-2Z",
  members:
    "M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM16 8l-2.5 5.5L8 16l2.5-5.5Z",
  timer: "M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM12 6V2M9 2h6m3 6 2-2m-8 8 3-3",
  learn: "M12 6C9 4 6 4 2 5v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1v14",
  profile:
    "M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2",
  plus: "M5 12h14M12 5v14",
  send: "M21 3 3 10l8 3 3 8 7-18Zm0 0L11 13",
  bell: "M5 10a7 7 0 0 1 14 0q0 5 2 7H3q2-2 2-7M10 21h4",
  heart:
    "M20.8 5.8a5 5 0 0 0-7 0L12 7.6l-1.8-1.8a5 5 0 0 0-7 7L12 21l8.8-8.2a5 5 0 0 0 0-7Z",
  save: "M6 4q0-1 1-1h10q1 0 1 1v17l-6-4-6 4Z",
  comment:
    "M21 11.5a9 9 0 0 1-9 9 9 9 0 0 1-4-.9L3 21l1.4-5A9 9 0 1 1 21 11.5Z",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  back: "M20 12H4m7-7-7 7 7 7",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  right: "m10 6 6 6-6 6",
  down: "m6 9 6 6 6-6",
  play: "M7 4.5v15L19 12Z",
  next: "M5 5v14l10-7ZM19 5v14",
  prev: "M19 5v14L9 12ZM5 5v14",
  restart: "M3 4v6h6M3 10a9 9 0 1 1 2 8",
  shuffle:
    "M3 6h2c6 0 8 12 14 12h2m-3-3 3 3-3 3M3 18h2c2 0 3-1 4-3m6-6c1-2 2-3 4-3h2m-3-3 3 3-3 3",
  check: "m5 12 4 4L19 6",
  close: "M6 6l12 12M18 6 6 18",
  share: "M12 15V3m-4 4 4-4 4 4M5 10H4v9q0 2 2 2h12q2 0 2-2v-9h-1",
  cup: "M7 4h10v5a5 5 0 0 1-10 0Zm0 1H3v2a4 4 0 0 0 4 4m10-6h4v2a4 4 0 0 1-4 4m-5 3v6m-4 0h8",
  settings:
    "M3 6h5m4 0h9M3 18h10m4 0h4M12 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm5 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z",
  lock: "M5 10h14v11H5Zm3 0V7a4 4 0 0 1 8 0v3m-4 5v2",
  globe:
    "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM3 12h18m-9-9q-8 9 0 18 8-9 0-18Z",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6",
  mail: "M3 5h18v14H3ZM3 6l9 7 9-7",
  eye: "M2 12Q12-3 22 12 12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
  cube: "M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5m-9 5v10",
  expand: "M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6",
  mute: "M11 4 5 9H2v6h3l6 5ZM16 9l6 6m-6 0 6-6",
  cloud: "M7 18a5 5 0 0 1-1-10 7 7 0 0 1 13 2 4 4 0 0 1-1 8M9 16l3 3 5-6",
  chart: "M4 20V10m8 10V4m8 16v-7",
  people:
    "M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 20a7 6 0 0 1 14 0M17 5q5 3 0 6m1 4q4 1 4 5",
  history: "M3 4v6h6M3 10a9 9 0 1 1 2 8M12 7v6l3 2",
};
function icon(key, size = 22) {
  return `<svg class="i ${key}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${key === "more" ? 3.5 : 1.85}" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[key]}"/></svg>`;
}
const people = [
  ["Lu Martins", "lumartins", "#ffcd8c", "#ad5637", "#351d28", "#f46126"],
  ["Rafa Lima", "rafacube", "#b0dbec", "#e29a67", "#132a40", "#00699d"],
  ["Ada Cuber", "ada", "#ffd15a", "#f4ad79", "#512e2d", "#00699d"],
  ["Mio Santos", "mio", "#afdacf", "#945741", "#211d28", "#1a786e"],
  ["Bia Costa", "biacosta", "#f4b9b7", "#d59061", "#362542", "#923c66"],
];
function avatar(i, size = 44) {
  const [name, , bg, skin, hair, shirt] = people[i],
    long = i % 2 === 0;
  return `<svg class="avatar" width="${size}" height="${size}" viewBox="0 0 80 80" role="img" aria-label="${name}"><path fill="${bg}" d="M0 0h80v80H0z"/>
<g transform="rotate(${long ? 6 : -6} 40 40)"><path fill="${hair}" d="${long ? "M13 69Q19 51 16 33C11 0 61-4 63 29Q65 45 70 65Z" : "M20 41Q7 8 29 11Q34 3 46 8Q62 3 64 19Q70 23 60 40Z"}"/>
<path fill="${shirt}" d="M4 86Q8 61 32 59H48Q73 60 78 86Z"/><path fill="${skin}" d="M33 49H47L50 61Q40 73 30 61Z"/><path opacity=".2" d="M32 51L48 53 33 61Z"/>
<path fill="${skin}" d="M22 33Q11 29 18 43L23 44Q27 56 42 57Q57 55 58 43Q67 39 62 32L59 33V26Q38 5 22 30Z"/>
<path fill="${hair}" d="${long ? "M18 37Q12 11 36 12Q62 8 62 37Q53 32 45 19Q38 30 18 37" : "M19 32Q18 15 42 14L62 20L59 36L54 24Q38 31 27 23Z"}"/>
<g fill="#211a21"><ellipse cx="33" cy="37" rx="1.7" ry="2.5"/><ellipse cx="50" cy="37" rx="1.7" ry="2.5"/></g>
<path d="M29 32q3-2 7-1m10 0q4-1 7 1M37 47q5 4 10-1" fill="none" stroke="#2b1a20" stroke-width="1.8" stroke-linecap="round"/>
${i === 1 || i === 2 ? '<path d="M24 34h14v8H25Zm14 2h5m0-2h14l-1 8H43Z" fill="none" stroke="#162438" stroke-width="2"/>' : ""}
${long ? '<circle fill="#ffe175" cx="20" cy="44" r="2.7"/>' : ""}<path d="M31 63Q40 72 50 63" fill="none" stroke="#fff" stroke-width="2.5"/></g></svg>`;
}
function banner() {
  return `<svg class="art" viewBox="0 0 700 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<defs><linearGradient id="ocean" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#07325e"/><stop offset=".54" stop-color="#006fa9"/><stop offset="1" stop-color="#122952"/></linearGradient><pattern id="dots" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.7" fill="#fff" opacity=".33"/></pattern></defs>
<path fill="url(#ocean)" d="M0 0h700v420H0Z"/><path fill="#0b99cb" d="M-50 244 464-44H324L-50 95ZM71 448 738 86v92L286 448Z"/><path fill="#50cae8" d="M-30 238 540-35H410L-30 152Z"/><path fill="#045685" d="M-40 422 648-20h67L200 420Z"/><path fill="url(#dots)" d="M-30 0h400L0 206ZM442 420l258-208v208Z"/>
<g transform="rotate(-27 350 210)"><rect fill="#ffbd19" x="-135" y="153" width="404" height="62" rx="31"/><rect fill="#fa5b1c" x="466" y="170" width="442" height="63" rx="31"/><rect fill="#ffcb3f" x="536" y="143" width="360" height="16" rx="8"/><path stroke="#fff" stroke-width="3" d="M-30 228H92m364-100h250M0 137h250M534 248h220"/><path stroke="#62cfe9" stroke-width="12" d="M10 307h278m130-240h350"/></g>
<g fill="#fff"><path d="m132 187 5 18 18 5-18 5-5 18-5-18-18-5 18-5zm407 63 4 13 13 4-13 4-4 13-4-13-13-4 13-4zM483 33l3 10 10 3-10 3-3 10-3-10-10-3 10-3Z"/></g></svg>`;
}
