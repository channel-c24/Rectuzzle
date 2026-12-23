/* global __dirname */
// Captures raw store screenshots from the web build (npx expo export -p web,
// served on :8088). Usage: OUT=dir node capture.js <tr|en> 430 800 (iPad: DPR=2 ... 1032 1376)
// Seeds progress to level 264, a 12-day streak, hints, best times and an
// Endless best, drags real solutions, opens Statistics, and plays Endless.
// The web build has no ads: for the ▶ buttons to appear, export with
// ADS_SUPPORTED = true in src/ads/adsSdk.web.ts (do not commit that).
const { chromium } = require('playwright');
const fs = require('fs');
const puzzles = JSON.parse(fs.readFileSync(require('path').join(__dirname, '../../src/data/puzzles/classic.json')));
const CUR = 264;
(async () => {
  const lang = process.argv[2] || 'tr';
  const W = +(process.argv[3]||440), H = +(process.argv[4]||956);
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: +(process.env.DPR || 3), locale: lang === 'tr' ? 'tr-TR' : 'en-US' });
  const p = await ctx.newPage();
  const completed = Array.from({length: CUR-1}, (_, i) => 'c-' + String(i+1).padStart(3,'0'));
  const stars = {}; completed.forEach((id,i)=> stars[id] = [3,3,2,3,3,1,3,2,3,3,3,2][i%12]);
  const times = {}; completed.forEach((id,i)=> times[id] = 25000 + ((i*7919) % 240000));
  await p.addInitScript(([lang, completed, stars, cur, times]) => {
    if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded','1');
    localStorage.clear();
    const key = (d) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    const today = new Date(); const yesterday = new Date(Date.now() - 864e5);
    localStorage.setItem('rectpuzzle.settings.v1', JSON.stringify({version:1,hapticsEnabled:true,classicTutorialCompleted:true,language:lang,theme:'dark',seenModeIntros:{classic:true,endless:true}}));
    localStorage.setItem('rectpuzzle.classic.progress.v1', JSON.stringify({version:1,unlockedPuzzleIds:[...completed,cur],completedPuzzleIds:completed,bestStarsByPuzzleId:stars}));
    localStorage.setItem('rectpuzzle.dailyStreak.v1', JSON.stringify({version:1,dayKey:key(today),todayStars:9,currentStreak:12,longestStreak:21,lastGoalDay:key(yesterday),lastRescueDay:null}));
    localStorage.setItem('rectpuzzle.hints.balance.v1', JSON.stringify({version:1,hints:2}));
    localStorage.setItem('rectpuzzle.classic.bestTimes.v1', JSON.stringify({version:1,bestMsByPuzzleId:times}));
    localStorage.setItem('rectpuzzle.endless.personalBest.v1', JSON.stringify({version:1,bestScore:4820}));
  }, [lang, completed, stars, 'c-' + String(CUR).padStart(3,'0'), times]);
  const out = (n) => p.screenshot({ path: `${process.env.OUT || 'raw'}/${lang}-${W}-${n}.png` });
  await p.goto('http://localhost:8088/');
  await p.waitForTimeout(2000);
  await out('1-mode');
  await p.getByTestId('mode-stats-button').click();
  await p.waitForTimeout(2000);
  await out('6-stats');
  await p.goto('http://localhost:8088/'); await p.waitForTimeout(1500);
  await p.getByTestId('mode-classic-card').click();
  await p.waitForTimeout(3500);
  await out('2-levels');
  await p.addStyleTag({content:'*{user-select:none!important;-webkit-user-select:none!important}'});
  await p.getByTestId(`level-tile-${CUR}`).click();
  await p.waitForTimeout(1500);
  const sol = puzzles[CUR-1].solution;
  const drag = async (r) => {
    const a = await p.getByTestId(`board-cell-${r.row}-${r.col}`).boundingBox();
    const z = await p.getByTestId(`board-cell-${r.row+r.height-1}-${r.col+r.width-1}`).boundingBox();
    await p.mouse.move(a.x+a.width/2, a.y+a.height/2); await p.mouse.down();
    await p.mouse.move((a.x+z.x)/2+z.width/2, (a.y+z.y)/2+z.height/2, {steps:4});
    await p.mouse.move(z.x+z.width/2, z.y+z.height/2, {steps:4}); await p.mouse.up();
    await p.waitForTimeout(350);
  };
  const order = [...sol].sort((x,y)=> (x.row-y.row)||(x.col-y.col));
  const keep = Math.round(order.length*0.6);
  for (let i=0;i<keep;i++) await drag(order[i]);
  await p.waitForTimeout(800);
  await out('3-play');
  for (let i=keep;i<order.length;i++) await drag(order[i]);
  await p.waitForTimeout(2500);
  await out('4-solved');
  await p.goto('http://localhost:8088/'); await p.waitForTimeout(1500);
  await p.addStyleTag({content:'*{user-select:none!important;-webkit-user-select:none!important}'});
  await p.getByTestId('mode-endless-card').click(); await p.waitForTimeout(2500);
  for (let k=0;k<3;k++) {
    // The Endless screen does not show the puzzle id: find the puzzle by its clues.
    const cells = await p.locator('[data-testid^="board-cell-"]').evaluateAll(els => els.map(e => [e.getAttribute('data-testid'), e.innerText.trim()]));
    const size = Math.round(Math.sqrt(cells.length));
    const sig = cells.filter(([, t]) => /^\d+$/.test(t)).map(([id, t]) => id.replace('board-cell-', '') + ':' + t).sort().join(',');
    const pz = puzzles.find(q => q.size === size && q.clues.map(c => `${c.row}-${c.col}:${c.value}`).sort().join(',') === sig);
    const ord = [...pz.solution].sort((x,y)=> (x.row-y.row)||(x.col-y.col));
    const n = k<2 ? ord.length : Math.ceil(ord.length/2);
    for (let i=0;i<n;i++) await drag(ord[i]);
    await p.waitForTimeout(k<2 ? 2500 : 800);
    if (k<2) { await p.getByTestId('puzzle-complete-next-button').click(); await p.waitForTimeout(1500); }
  }
  await out('5-endless');
  console.log((await p.locator('[data-testid]').evaluateAll(els => els.map(e => e.getAttribute('data-testid')))).filter(x=>!x.startsWith('board-cell')).join(' '));
  await b.close();
})();
