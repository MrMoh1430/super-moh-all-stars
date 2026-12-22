'use strict';
// Original vector scenery, drawn from each game's four theme colours. No game artwork is used.
const Scenes = (() => {
  const W = 1600, H = 900;
  const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const mix = (a, b, t) => '#' + hex(a).map((x, i) => Math.round(x + (hex(b)[i] - x) * t).toString(16).padStart(2, '0')).join('');
  const full = (c) => (/^#[0-9a-f]{3}$/i.test(c) ? '#' + [...c.slice(1)].map((x) => x + x).join('') : c);
  const rng = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const circle = (x, y, r, f, o = 1, cls = '') => `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${r.toFixed(1)}" fill="${f}" opacity="${o}"${cls ? ` class="${cls}"` : ''}/>`;
  const star = (x, y, r, f, o = 1, cls = '') => {
    const p = [...Array(10)].map((_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.52 : r; return `${(x + q * Math.cos(a)).toFixed(1)},${(y + q * Math.sin(a)).toFixed(1)}`; }).join(' ');
    return `<polygon points="${p}" fill="${f}" stroke="${f}" stroke-width="${r * 0.28}" stroke-linejoin="round" opacity="${o}"${cls ? ` class="${cls}"` : ''}/>`;
  };
  const wave = (y, amp, n, f, seed = 0, o = 1, cls = '') => {
    const s = W / n; let d = `M-${s} ${H}V${y}`;
    for (let i = -1; i <= n; i++) d += `q${s / 4} ${-amp - ((i * 7 + seed) % 3) * amp * 0.2} ${s / 2} 0t${s / 2} 0`;
    return `<path d="${d}V${H}Z" fill="${f}" opacity="${o}"${cls ? ` class="${cls}"` : ''}/>`;
  };
  const hill = (x, w, h, f, base = H) => `<path d="M${x - w} ${base}C${x - w * 0.6} ${base - h * 0.2} ${x - w * 0.5} ${base - h} ${x} ${base - h}S${x + w * 0.6} ${base - h * 0.2} ${x + w} ${base}Z" fill="${f}"/>`;
  const cloud = (x, y, s, f, o, cls = 'drift') => `<g class="${cls}" opacity="${o}"><path transform="translate(${x} ${y}) scale(${s})" d="M0 60h210a38 38 0 0 0 4-75 58 58 0 0 0-104-28 44 44 0 0 0-76 30A37 37 0 0 0 0 60Z" fill="${f}"/></g>`;

  const kinds = {
    castle(c, R) {
      const w = mix(c.b, '#ffffff', 0.55), d = mix(c.a, '#141433', 0.35);
      const tower = (x, y, tw, th) => `<rect x="${x - tw / 2}" y="${y}" width="${tw}" height="${th}" fill="${w}"/><rect x="${x}" y="${y}" width="${tw / 2}" height="${th}" fill="${d}" opacity=".14"/><path d="M${x - tw * 0.72} ${y}L${x} ${y - tw * 1.5}L${x + tw * 0.72} ${y}Z" fill="${mix(c.accent, '#e2432f', 0.72)}"/><path d="M${x} ${y - tw * 1.5}L${x + tw * 0.72} ${y}H${x}Z" fill="${d}" opacity=".2"/><rect x="${x - tw * 0.13}" y="${y + tw * 0.4}" width="${tw * 0.26}" height="${tw * 0.5}" rx="${tw * 0.13}" fill="${d}"/>`;
      return cloud(160, 210, 1.3, '#fff', 0.75) + cloud(1180, 150, 1, '#fff', 0.55) + hill(260, 620, 330, mix(c.ground, c.b, 0.45)) + hill(1420, 700, 380, mix(c.ground, c.b, 0.32))
        + `<g transform="translate(330 0)">` + tower(560, 420, 76, 330) + tower(1000, 420, 76, 330) + tower(780, 270, 118, 480) + `<path d="M500 540h560v240H500Z" fill="${mix(w, c.a, 0.12)}"/>` + [...Array(9)].map((_, i) => `<rect x="${506 + i * 63}" y="514" width="38" height="30" fill="${mix(w, c.a, 0.12)}"/>`).join('') + star(780, 440, 34, c.accent) + `<path d="M715 780V650a65 65 0 0 1 130 0v130Z" fill="${d}"/></g>`
        + hill(1120, 1250, 170, c.ground) + hill(200, 900, 130, mix(c.ground, '#0d2b20', 0.25));
    },
    sea(c) {
      const sun = mix(c.b, '#ffffff', 0.5);
      return circle(1130, 430, 330, sun, 0.22, 'pulse') + circle(1130, 430, 235, sun, 0.4) + circle(1130, 430, 160, '#fff', 0.85) + cloud(220, 250, 1.1, '#fff', 0.6)
        + `<path d="M900 640c70-130 150-210 250-210s150 60 200 110 130 50 180 100Z" fill="${mix(c.ground, '#0c2f3f', 0.35)}"/>` + wave(640, 16, 9, mix(c.ground, '#ffffff', 0.3), 1, 1, 'swell') + wave(695, 22, 7, mix(c.ground, '#ffffff', 0.12), 2, 1, 'swell b')
        + `<g transform="translate(1390 760) rotate(5)"><path d="M-14 0C-30-150-10-270 40-360l22 8C22-260 10-140 22 0Z" fill="${mix(c.a, '#3a1d10', 0.62)}"/>${[-150, -105, -60, -15, 30].map((a) => `<path transform="translate(52 -360) rotate(${a})" d="M0 0C70-55 170-50 220 20 150 0 70 15 0 22Z" fill="${mix(c.ground, '#0f5132', 0.5)}"/>`).join('')}</g>`
        + wave(770, 26, 5, c.ground, 0, 1, 'swell') + wave(835, 20, 6, mix(c.ground, '#06323b', 0.4), 1);
    },
    space(c, R) {
      let s = ''; for (let i = 0; i < 130; i++) s += circle(R() * W, R() * H, R() * 2.4 + 0.6, '#fff', 0.35 + R() * 0.65, i % 5 ? '' : 'twinkle');
      const p = (x, y, r, f, ring) => `<g class="float">${ring ? `<ellipse cx="${x}" cy="${y}" rx="${r * 1.75}" ry="${r * 0.42}" fill="none" stroke="${mix(f, '#ffffff', 0.4)}" stroke-width="${r * 0.13}" opacity=".7" transform="rotate(-18 ${x} ${y})"/>` : ''}${circle(x, y, r, f)}<path d="M${x - r * 0.2} ${y + r * 0.98}A${r} ${r} 0 0 0 ${x + r * 0.55} ${y - r * 0.83}A${r * 1.15} ${r * 1.15} 0 0 1 ${x - r * 0.2} ${y + r * 0.98}Z" fill="#0b0a2a" opacity=".28"/>${circle(x - r * 0.35, y - r * 0.3, r * 0.16, '#fff', 0.22)}${ring ? `<path d="M${x - r * 1.66} ${y + r * 0.54}A${r * 1.75} ${r * 0.42} -18 0 0 ${x + r * 1.66} ${y - r * 0.54}" fill="none" stroke="${mix(f, '#ffffff', 0.55)}" stroke-width="${r * 0.13}"/>` : ''}</g>`;
      return `<ellipse cx="1050" cy="380" rx="760" ry="250" fill="${c.b}" opacity=".32" transform="rotate(-20 1050 380)" filter="url(#soft)"/>` + s + p(1130, 370, 170, c.ground, true) + p(700, 210, 54, mix(c.b, '#ff8fb1', 0.6)) + p(1450, 640, 88, mix(c.a, '#48d1cc', 0.6)) + star(880, 520, 26, c.accent, 1, 'twinkle') + star(1390, 190, 18, c.accent, 1, 'twinkle')
        + `<path d="M-100 ${H}A1300 1300 0 0 1 1700 ${H}Z" fill="${mix(c.a, c.b, 0.5)}"/><path d="M-100 ${H + 55}A1300 1300 0 0 1 1700 ${H + 55}Z" fill="${mix(c.a, '#0b0a2a', 0.3)}"/>`;
    },
    space2(c, R) {
      let s = ''; for (let i = 0; i < 90; i++) s += circle(R() * W, R() * H * 0.8, R() * 2.2 + 0.6, '#fff', 0.4 + R() * 0.6, i % 5 ? '' : 'twinkle');
      let road = ''; for (let i = 0; i < 15; i++) { const t = i / 14, x = 640 + 700 * Math.sin(t * 3.6) * (1 - t * 0.35) + t * 330, y = 780 - t * 620, r = 60 * (1 - t) + 9; road += `<ellipse cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" rx="${r}" ry="${(r * 0.36).toFixed(1)}" fill="${i % 2 ? c.accent : mix(c.accent, c.ground, 0.7)}"/><ellipse cx="${x.toFixed(0)}" cy="${(y + r * 0.2).toFixed(0)}" rx="${r}" ry="${(r * 0.36).toFixed(1)}" fill="#06182b" opacity=".25"/>`; }
      return circle(1240, 250, 420, c.b, 0.3, 'pulse') + s + `<g class="float">${circle(1240, 270, 190, c.ground)}${[[1170, 200, 40], [1300, 320, 54], [1190, 370, 24], [1330, 180, 22]].map(([x, y, r]) => circle(x, y, r, mix(c.ground, '#ffffff', 0.32))).join('')}<path d="M1200 456A190 190 0 0 0 1345 113A215 215 0 0 1 1200 456Z" fill="#06182b" opacity=".25"/></g>` + road + star(560, 220, 30, c.accent, 1, 'twinkle') + wave(850, 30, 4, mix(c.a, '#04121f', 0.35));
    },
    hills(c) {
      const eye = (x, y, s) => `<g fill="#fff">${[-1, 1].map((k) => `<rect x="${x + k * 15 * s - 7 * s}" y="${y}" width="${14 * s}" height="${38 * s}" rx="${7 * s}" opacity=".5"/>`).join('')}</g>`;
      return cloud(200, 200, 1.2, '#fff', 0.9) + cloud(760, 130, 0.8, '#fff', 0.7) + cloud(1230, 230, 1.35, '#fff', 0.85) + hill(1130, 470, 480, mix(c.ground, c.b, 0.42)) + hill(420, 520, 360, mix(c.ground, c.b, 0.3)) + eye(1130, 510, 1.3) + hill(1450, 380, 350, mix(c.ground, '#ffffff', 0.12)) + hill(820, 360, 240, c.ground) + eye(1450, 610, 1)
        + `<path d="M0 780H${W}V${H}H0Z" fill="${mix(c.ground, '#7a4a22', 0.72)}"/><path d="M0 780H${W}v34q-25 22-50 0t-50 0-50 0-50 0-50 0-50 0-50 0-50 0-50 0-50 0-50 0-50 0-50 0-50 0-50 0-50 0-50 0-50 0-50 0-50 0-50 0-50 0-50 0-50 0-50 0-50 0-50 0-50 0-50 0-50 0-50 0-50 0Z" fill="${mix(c.ground, '#ffffff', 0.15)}"/>`
        + [[980, 4], [1240, 2]].map(([x, n]) => [...Array(n)].map((_, i) => circle(x + i * 46, 560 - (n - 2) * 20, 15, c.accent, 1, 'bob')).join('')).join('');
    },
    flower(c) {
      const bloom = (x, y, r, f, k) => `<g class="spin" style="transform-origin:${x}px ${y}px">${[...Array(k)].map((_, i) => `<ellipse cx="${x}" cy="${y - r * 0.72}" rx="${r * 0.4}" ry="${r * 0.6}" fill="${f}" transform="rotate(${(i * 360) / k} ${x} ${y})"/>`).join('')}${circle(x, y, r * 0.42, c.accent)}${circle(x, y, r * 0.2, mix(c.accent, c.a, 0.4))}</g>`;
      return [520, 400, 290].map((r, i) => circle(1130, 400, r, i % 2 ? c.a : c.b, 0.22, 'pulse')).join('') + `<path d="M1118 420C1090 600 1160 700 1120 900h26c30-190-30-310-4-480Z" fill="${mix(c.ground, '#083d2d', 0.3)}"/>` + bloom(1130, 390, 230, mix(c.b, '#ffffff', 0.35), 8) + bloom(640, 640, 84, mix(c.a, '#ff7ab8', 0.6), 6) + bloom(1450, 640, 110, mix(c.accent, '#ff6b3d', 0.6), 7)
        + wave(790, 44, 5, c.ground, 1) + wave(840, 30, 7, mix(c.ground, '#083d2d', 0.42), 2);
    },
    dino(c) {
      const mesa = (x, w, h, f) => `<path d="M${x - w} 800C${x - w * 0.8} 800 ${x - w * 0.75} ${800 - h} ${x - w * 0.6} ${800 - h}H${x + w * 0.6}C${x + w * 0.75} ${800 - h} ${x + w * 0.8} 800 ${x + w} 800Z" fill="${f}"/><path d="M${x - w * 0.66} ${800 - h}h${w * 1.32}q-10 40-${w * 0.2} 24t-${w * 0.24} 6-${w * 0.24}-6-${w * 0.24} 6-${w * 0.24}-6-${w * 0.16}-24Z" fill="${mix(c.accent, '#2a7d4f', 0.35)}"/>`;
      const egg = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" class="bob"><ellipse rx="42" ry="54" fill="#fff"/><circle cx="-14" cy="-16" r="13" fill="${c.accent}"/><circle cx="20" cy="4" r="15" fill="${c.accent}"/><circle cx="-10" cy="28" r="10" fill="${c.accent}"/></g>`;
      return circle(1180, 260, 120, '#fff', 0.6) + cloud(240, 220, 1.1, '#fff', 0.7) + cloud(1290, 330, 0.9, '#fff', 0.7) + mesa(1330, 330, 380, mix(c.ground, c.b, 0.4)) + mesa(620, 300, 230, mix(c.ground, c.b, 0.3)) + mesa(1010, 260, 300, c.ground) + `<rect y="795" width="${W}" height="110" fill="${mix(c.ground, '#4a1f0d', 0.4)}"/><rect y="795" width="${W}" height="22" fill="${c.accent}"/>` + egg(1010, 446, 1) + egg(1390, 742, 0.95);
    },
    stage(c) {
      const curtain = (x, w, flip) => `<g transform="translate(${x} 0)${flip ? ' scale(-1 1)' : ''}">${[...Array(5)].map((_, i) => `<path d="M${(i * w) / 5} 0h${w / 5}v${860 - i * 40}q-${w / 10} 34-${w / 5} 0Z" fill="${mix(c.a, '#3a0610', i % 2 ? 0.35 : 0.05)}"/>`).join('')}</g>`;
      const flat = (x, y, w, h, f) => `<rect x="${x + 14}" y="${y + 14}" width="${w}" height="${h}" fill="#000" opacity=".3"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${f}"/>${[[14, 14], [w - 14, 14], [14, h - 14], [w - 14, h - 14]].map(([a, b]) => circle(x + a, y + b, 5, '#000', 0.35)).join('')}`;
      return `<rect width="${W}" height="${H}" fill="${mix(c.b, '#5fa8e8', 0.6)}"/>` + cloud(700, 210, 1, '#fff', 0.9) + cloud(1120, 160, 0.8, '#fff', 0.8) + flat(720, 520, 170, 290, mix(c.accent, '#ffffff', 0.35)) + flat(900, 400, 220, 410, mix(c.a, '#ffffff', 0.45)) + flat(1130, 590, 180, 220, mix('#4caf7d', '#ffffff', 0.2)) + star(1010, 320, 40, c.accent, 1, 'bob')
        + `<g>${[...Array(20)].map((_, i) => `<rect x="${i * 80}" y="800" width="80" height="100" fill="${i % 2 ? c.ground : mix(c.ground, '#ffffff', 0.82)}"/><rect x="${i * 80}" y="850" width="80" height="50" fill="${i % 2 ? mix(c.ground, '#ffffff', 0.82) : c.ground}"/>`).join('')}</g>` + curtain(0, 380) + curtain(W, 230, true) + `<path d="M0 0h${W}v90q-80 60-160 0t-160 0-160 0-160 0-160 0-160 0-160 0-160 0-160 0-160 0Z" fill="${mix(c.a, '#3a0610', 0.2)}"/>`;
    },
    blocks(c) {
      const u = 50, px = (x, y, w, h, f, o = 1) => `<rect x="${x * u}" y="${y * u}" width="${w * u}" height="${h * u}" fill="${f}" opacity="${o}"/>`;
      const g = mix(c.ground, '#58b947', 0.85), brick = (x, y) => px(x, y, 1, 1, c.ground) + px(x, y + 0.44, 1, 0.1, '#000', 0.55) + px(x + 0.46, y, 0.1, 0.44, '#000', 0.55) + px(x + 0.2, y + 0.54, 0.1, 0.46, '#000', 0.55);
      const q = (x, y) => `<g class="bob">${px(x, y, 1, 1, c.accent)}${px(x + 0.36, y + 0.2, 0.28, 0.6, mix(c.ground, '#000000', 0.25))}${px(x + 0.08, y + 0.08, 0.1, 0.1, '#000', 0.5)}${px(x + 0.82, y + 0.08, 0.1, 0.1, '#000', 0.5)}</g>`;
      const cl = (x, y) => px(x + 1, y, 3, 1, '#fff', 0.95) + px(x, y + 1, 5, 1, '#fff', 0.95), step = (x, n) => [...Array(n)].map((_, i) => px(x + i, 16 - i - 1, n - i, 1, i % 2 ? mix(c.ground, '#ffffff', 0.12) : c.ground)).join('');
      return cl(4, 3) + cl(17, 2) + cl(26, 5) + [0, 1, 2, 3].map((i) => px(14 + i, 15 - i, 9 - i * 2, 1, g)).join('') + [19, 21, 23].map((x) => brick(x, 9)).join('') + q(20, 9) + q(22, 9) + q(21, 5) + step(26, 6) + [...Array(32)].map((_, i) => brick(i, 16) + brick(i, 17)).join('');
    },
    track(c) {
      return circle(1080, 420, 240, mix(c.b, '#ffffff', 0.5), 0.7) + hill(1420, 520, 330, mix(c.ground, c.a, 0.45), 640) + hill(640, 620, 230, mix(c.ground, c.a, 0.3), 640) + `<rect y="630" width="${W}" height="280" fill="${mix('#4caf7d', c.ground, 0.35)}"/>`
        + [0, 1, 2, 3, 4, 5].map((i) => `<path d="M${-260 + i * 74} 900C500 ${780 - i * 6} 1420 800 1210 ${690 - i * 3}S900 640 1090 628h${22 - i * 2}C960 ${646 + i} 1250 660 1400 ${700 + i * 4}S1250 ${900 - i * 2} ${1120 - i * 74} 900Z" fill="${['#e8453c', '#f7941d', '#ffe14d', '#4cd07d', '#3b9cf0', '#7b52e0'][i]}" opacity=".94"/>`).join('')
        + `<g transform="translate(1010 470)"><rect x="0" y="0" width="12" height="190" fill="${c.ground}"/><rect x="330" y="0" width="12" height="200" fill="${c.ground}"/>${[...Array(22)].map((_, i) => `<rect x="${(i % 11) * 31}" y="${Math.floor(i / 11) * 31}" width="31" height="31" fill="${(i + Math.floor(i / 11)) % 2 ? '#15151f' : '#fff'}"/>`).join('')}</g>`;
    },
    paper(c) {
      const sh = 'filter="url(#cut)"', tree = (x, y, s, f) => `<g transform="translate(${x} ${y}) scale(${s})" ${sh}><path d="M-12 0h24v-90h-24Z" fill="#8d5a3b"/><path d="M0-260 82-70H-82Z" fill="${f}"/><path d="M0-260V-70H-82Z" fill="#fff" opacity=".16"/></g>`;
      return `<g ${sh}>${circle(1190, 280, 120, mix(c.a, '#ffcf4d', 0.75))}</g><g ${sh}>${hill(1220, 640, 390, mix(c.ground, '#ffffff', 0.5))}</g><g ${sh}>${hill(480, 680, 300, mix(c.ground, '#ffffff', 0.3))}</g>` + tree(800, 690, 1, mix(c.ground, '#1c5a3a', 0.35)) + tree(1420, 720, 1.25, mix(c.ground, '#1c5a3a', 0.2)) + `<g transform="translate(1100 730)" ${sh}><path d="M-95 0V-130H95V0Z" fill="#fff8ec"/><path d="M-125-125 0-235 125-125Z" fill="${c.a}"/><path d="M-26 0v-72h52V0Z" fill="${mix(c.a, '#3a1d10', 0.6)}"/></g><g ${sh}>${hill(900, 1300, 180, c.ground)}</g><g ${sh}>${cloud(260, 190, 1.1, '#fff', 1, '')}</g>`;
    },
    party(c, R) {
      let conf = ''; for (let i = 0; i < 46; i++) conf += `<rect x="${(R() * W).toFixed(0)}" y="${(R() * 620).toFixed(0)}" width="16" height="9" rx="2" fill="${[c.accent, '#fff', c.b, '#6df0c2'][i % 4]}" transform="rotate(${(R() * 180).toFixed(0)} ${W / 2} 300)" opacity=".85"/>`;
      let board = ''; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, x = 1090 + 420 * Math.cos(a), y = 690 + 128 * Math.sin(a), s = 0.75 + 0.3 * Math.sin(a); board += `<ellipse cx="${x.toFixed(0)}" cy="${(y + 9 * s).toFixed(0)}" rx="${56 * s}" ry="${25 * s}" fill="#120b2a" opacity=".5"/><ellipse cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" rx="${56 * s}" ry="${25 * s}" fill="${i % 4 === 1 ? '#ef4a5f' : i % 4 === 3 ? c.accent : '#3f8cff'}" stroke="#fff" stroke-width="5"/>`; }
      return circle(1090, 420, 460, c.b, 0.22, 'pulse') + conf + wave(720, 26, 5, mix(c.a, c.ground, 0.55)) + `<ellipse cx="1090" cy="700" rx="520" ry="172" fill="${c.ground}"/><ellipse cx="1090" cy="684" rx="520" ry="172" fill="${mix(c.a, '#ffffff', 0.12)}"/>` + board + `<g class="bob"><g transform="translate(1090 455) rotate(12)"><path d="M0-150 125-85V60L0 128-125 60V-85Z" fill="#fff"/><path d="M0-20 125-85V60L0 128Z" fill="${mix(c.b, '#ffffff', 0.35)}"/><path d="M0-20-125-85V60L0 128Z" fill="${mix(c.b, '#ffffff', 0.7)}"/><g fill="${c.ground}"><ellipse cx="0" cy="-85" rx="22" ry="12"/><ellipse cx="-62" cy="20" rx="15" ry="20"/><ellipse cx="38" cy="58" rx="13" ry="19"/><ellipse cx="88" cy="-12" rx="13" ry="19"/></g></g></g>`;
    }
  };
  let n = 0;
  return {
    mix, full,
    draw(kind, theme) {
      const c = Object.fromEntries(Object.entries(theme).map(([k, v]) => [k, full(v)])), id = 's' + ++n;
      const body = kinds[kind](c, rng(kind.length * 977 + 13)).replaceAll('url(#', `url(#${id}`);
      return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" focusable="false"><defs><linearGradient id="${id}sky" x2="0" y2="1"><stop stop-color="${c.a}"/><stop offset=".85" stop-color="${c.b}"/></linearGradient><filter id="${id}soft"><feGaussianBlur stdDeviation="50"/></filter><filter id="${id}cut" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="10" stdDeviation="9" flood-opacity=".28"/></filter></defs><rect width="${W}" height="${H}" fill="url(#${id}sky)"/>${body}</svg>`;
    }
  };
})();
