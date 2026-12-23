import { plates } from './plates.mjs'

const num = i => String(i + 1).padStart(2, '0')
const slug = p => p.title.toLowerCase().replaceAll(' ', '-')
export const filename = p => num(plates.indexOf(p)) + '-' + slug(p) + '.webp'

function pointer([x, y, edge, row, label], index) {
  const left = edge === 'left'
  const px = Math.round(x * 12.68), py = Math.round(y * 9.3)
  const w = 93 + label.length * 14
  const sx = left ? 30 : 1238 - w, sy = Math.round(row * 9.3)
  const end = left ? sx + w : sx
  const path = 'M ' + px + ' ' + py + ' L ' + (end + (left ? 38 : -38)) + ' ' + sy + ' H ' + end
  return `<g>
    <path d="${path}" fill="none" stroke="#fffaf0" stroke-width="5"/>
    <path d="${path}" fill="none" stroke="#292928" stroke-width="2"/>
    <circle cx="${px}" cy="${py}" r="9" fill="#a53a24" stroke="#fffaf0" stroke-width="4"/>
    <rect x="${sx}" y="${sy-23}" width="${w}" height="46" fill="#fbf9f2"/>
    <text x="${sx + 14}" y="${sy+8}"><tspan fill="#a53a24">${num(index)}</tspan><tspan dx="16">${label}</tspan></text>
  </g>`
}

const style = `
* { box-sizing:border-box; margin:0 }
:root { --oxide:#9d3523; --ink:#252522; --paper:#f5f3ec; --mono:'SFMono-Regular',Menlo,Consolas,'Liberation Mono',monospace }
body { background:var(--paper); color:var(--ink); width:2400px; height:1600px; padding:48px 80px 0;
  font-family:'Helvetica Neue',Arial,sans-serif; -webkit-font-smoothing:antialiased }
nav, footer, header, .line { display:flex; justify-content:space-between; align-items:center }
nav, footer, h2 { font:600 22px var(--mono); letter-spacing:2px; text-transform:uppercase }
nav { height:54px; padding-bottom:18px; border-bottom:2px solid }
.brand {display:flex;align-items:center;gap:22px}
.brand:before {content:''; width:28px; height:28px; background:var(--oxide); border-radius:50%}
.brand span, small, article p {color:#56554f}
b, h2, .index {color:var(--oxide)}
header { height:136px; gap:26px }
h1 { font-size:76px; font-weight:560; letter-spacing:-3px; white-space:nowrap }
header p { font-size:32px; max-width:825px; text-align:right; line-height:1.15; letter-spacing:-.5px }
main {display:grid;grid-template-columns:1268px 936px;gap:36px;height:930px}
figure {position:relative}
figure img, svg {position:absolute;inset:0;width:100%;height:100%}
text { font:600 22px var(--mono);letter-spacing:0.5px }
.palette {position:absolute;bottom:30px;left:30px;display:flex;border:5px solid var(--paper)}
.palette i {width:60px;height:42px}
aside { display:grid; grid-template-columns:1fr 1fr; gap:28px 24px; grid-auto-rows:451px }
article img { width:456px; height:334px; display:block; object-fit:cover }
article.phone img {object-fit:contain;background:#dfddd6}
article.phone {position:relative}
article.phone:before,article.phone:after {
  position:absolute;top:155px;transform:rotate(-90deg);
  font:600 20px var(--mono);letter-spacing:1px;color:#534f48
}
article.phone:before {content:'390 × 844';left:20px}
article.phone:after {content:'VIEW 0';right:36px}
article {border-bottom:1px solid #bcb9b0}
h3 { display:flex;gap:16px;align-items:baseline; font-size:28px; letter-spacing:-.5px;
  font-weight:600; margin:17px 0 7px }
h3 b {font:600 22px var(--mono)}
article p {font-size:23px; line-height:1.18; letter-spacing:-.3px}
.six {grid-auto-rows:294px; row-gap:24px}
.six img {height:226px}
.six h3 {margin-top:13px}
section {display:grid;grid-template-columns:1fr 1fr 0.98fr; gap:44px;
  margin-top:40px; height:298px; padding-top:31px; border-top:2px solid}
section div {padding-right:38px;height:211px}
section div:not(:last-child) { border-right:1px solid #bcb9b0 }
h2 {margin-bottom:18px}
section p {font-size:30px;line-height:1.29;letter-spacing:-.36px}
.line {font:24px/1.55 var(--mono);letter-spacing:-.5px}
small {font:inherit}
footer { border-top:1px solid #bcb9b0; height:80px; font-size:20px; letter-spacing:1px }
footer span {white-space:pre}
`

export function layout(plate, images) {
  const i = num(plates.indexOf(plate))
  const figures = plate.details.map(([name, title, text], j) =>
    `<article class="${name}"><img src="${images[name]}"><h3><b>${'ABCDEF'[j]}</b>${title}</h3>${text ? '<p>'+text+'</p>' : ''}</article>`).join('')
  return `<!doctype html><html lang="en"><meta charset="utf-8"><style>${style}</style>
    <nav><div class="brand">Minoky <span>/</span> Design book</div>
    <div>${plate.section}</div><div>Plate <b>${i}</b> / ${plates.length}</div></nav>
    <header><h1>${plate.title}</h1><p>${plate.subtitle}</p></header>
    <main><figure><img src="${images[plate.hero]}">
    <svg viewBox="0 0 1268 930">${plate.pins.map(pointer).join('')}</svg>
    ${plate.palette ? '<div class="palette">'+plate.palette.map(c=>'<i style="background:'+c+'"></i>').join('')+'</div>' : ''}
    </figure><aside class="${plate.details.length === 6 ? 'six' : ''}">${figures}</aside></main>
    <section><div><h2>What works</h2><p>${plate.works}</p></div>
    <div><h2>Watch out</h2><p>${plate.watch}</p></div>
    <div><h2>Source map</h2>${plate.code.map(key=>{
      const [file, symbol] = key.split('.')
      return '<p class="line"><small>'+file+'.js</small>'+symbol+'</p>'
    }).join('')}</div></section>
    <footer><span>MINOKY    /    FIELD NOTES     ${i}</span><span>${plate.value}</span></footer></html>`
}

export function index() {
  const links = plates.map((p, i) => {
    const file = filename(p)
    const sources = p.code.map(k => {
      const [module, symbol] = k.split('.')
      return '[`'+symbol+'`](../src/'+module+'.js)'
    })
    return '| [![Plate '+num(i)+'](thumbs/'+file+')]('+file+') | **['+num(i)+' · '+p.title+']('+file+')**<br>'+p.subtitle+'.<br><br>'+sources.join(' · ')+' |'
  })
  return `# Minoky design book

Open a thumbnail for the full 2400 × 1600 plate. The numbered leaders point to features in the main view. Lettered frames show alternative angles, stages of a movement or a failure case. Each code link opens the source file for the named symbol.

| Contact sheet | Study and source |
| --- | --- |
${links.join('\n')}

## Reproduce a study

From the project root, install the locked dependencies with \`npm ci\`. Install Chromium with \`npx playwright install chromium\` or set \`CHROME_PATH\` to a local executable. The script can also use the standard macOS Chrome installation.

- \`npm run design:book\` rebuilds all plates, thumbnails and this index.
- \`npm run design:book -- 08\` rebuilds one plate and the index. Pass several numbers together for a group.
- \`npm run design:book -- --webgl 09\` uses the fallback renderer. Run the default command again to restore the standard export.
- \`npm run design:book -- --proof\` saves unlabelled camera studies to \`.test-results/book/\` for lining up the pointers. Append \`--summer\` for the Solarium, \`--theatre\` for the Cube approach and Winter, \`--spring\` for the watercourse, \`--fall\` for the oak and the lunar chamber, \`--sky\` for the tower and the sun room or \`--basin\` for the experimental pool.
- \`npm run design:book -- --measure\` samples six fixed views. It reports median CPU submission time over 40 frames and a draw count. It does not measure GPU frame time.

The [camera](../tools/book/camera.js) loads the game stage, cat, movement tracks and portal renderer in a local Vite page. [Shot definitions](../tools/book/shots.mjs) set world, node, bearing, vertical span, mechanism values and walking fraction. The portrait study uses the aspect ratio of a 390 × 844 viewport. The lens is framed for each study. The game HUD is omitted. Fonts and antialiasing may differ by platform.

Edit the [plate notes and pointers](../tools/book/plates.mjs) and [page layout](../tools/book/layout.mjs) at their source. Check both the thumbnail and the full plate after regeneration. Keep the WebP files and index together in Git.

The [archived wheel stop](reference/wheel-before.webp) is the sole historical frame. It records the old depth transfer at 77% of the walk from wheel to rim in view 1, with stair 3 and dial 2. Preserve it when updating plate 08. All other views render from the checkout. No private concept art is needed.
`
}
