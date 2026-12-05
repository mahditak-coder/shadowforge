/* رابط کاربری: منوها، HUD و نتیجهٔ نبرد */
import { HEROES, ZONES, UPGRADES, VERSION } from './config.js';
import { save } from './save.js';
import { fa, clamp } from './utils.js';

const $ = id => document.getElementById(id);

export class UI {
  constructor(game) {
    this.game = game;
    this.current = 'screen-loading';
    this.toastTimer = null;
    this.bind();
    this.refreshSettings();
    this.refreshMenu();
  }
  bind() {
    const g = this.game;
    $('menu-new').onclick = () => { g.audio.init(); g.audio.play('ui'); this.show('screen-heroes'); };
    $('menu-continue').onclick = () => { g.audio.init(); g.audio.play('ui'); g.startLevel(Math.min(save.data.levelsCleared, ZONES.length-1)); };
    $('menu-heroes').onclick = () => { g.audio.play('ui'); this.buildHeroGrid(); this.show('screen-heroes'); };
    $('menu-levels').onclick = () => { g.audio.play('ui'); this.buildLevels(); this.show('screen-levels'); };
    $('menu-shop').onclick = () => { g.audio.play('ui'); this.buildShop(); this.show('screen-shop'); };
    $('menu-settings').onclick = () => { g.audio.play('ui'); this.refreshSettings(); this.show('screen-settings'); };
    $('menu-guide').onclick = () => { g.audio.play('ui'); this.show('screen-guide'); };
    document.querySelectorAll('[data-back]').forEach(b => b.onclick = () => { g.audio.play('ui'); this.show(b.dataset.back); });

    $('pause-resume').onclick = () => g.togglePause();
    $('pause-restart').onclick = () => { g.togglePause(); g.startLevel(g.zoneIndex); };
    $('pause-menu').onclick = () => { g.togglePause(); g.quit(); };
    $('result-retry').onclick = () => g.startLevel(g.zoneIndex);
    $('result-next').onclick = () => g.startLevel(Math.min(g.zoneIndex + 1, ZONES.length - 1));
    $('result-menu').onclick = () => g.quit();
    $('btn-reset').onclick = () => {
      if (!confirm('پاک کردن تمام پیشرفت؟')) return;
      save.reset(); this.refreshMenu(); this.refreshSettings(); this.toast('پیشرفت پاک شد');
    };
    const bindRange = (id, valId, key, fn) => {
      $(id).oninput = e => {
        const v = +e.target.value;
        $(valId).textContent = fa(v);
        save.set('settings.' + key, v);
        fn?.(v);
      };
    };
    bindRange('set-music','val-music','music', v => g.audio.setVolumes(v, save.data.settings.sfx));
    bindRange('set-sfx','val-sfx','sfx', v => g.audio.setVolumes(save.data.settings.music, v));
    bindRange('set-shake','val-shake','shake', v => g.shakeScale = v/100);
    bindRange('set-sens','val-sens','sensitivity', v => g.input.sensitivity = v/100);
    bindRange('set-size','val-size','size', v => g.input.setSize(v));
    bindRange('set-offset-x','val-offset-x','offsetX', v => this.applyOffsets());
    bindRange('set-offset-y','val-offset-y','offsetY', v => this.applyOffsets());
    bindRange('set-joy-x','val-joy-x','joyX', v => this.applyOffsets());
    bindRange('set-btn-size','val-btn-size','btnSize', v => g.input.setButtonStyle(v, save.data.settings.btnAlpha));
    bindRange('set-btn-alpha','val-btn-alpha','btnAlpha', v => g.input.setButtonStyle(save.data.settings.btnSize, v));
    $('btn-reset-layout').onclick = () => {
      for (const k of ['size','offsetX','offsetY','joyX','btnSize','btnAlpha','sensitivity','shake'])
        save.set('settings.' + k, { size:100, offsetX:0, offsetY:0, joyX:0, btnSize:100,
          btnAlpha:90, sensitivity:100, shake:100 }[k]);
      this.refreshSettings(); this.toast('چیدمان پیشفرض بازگردانده شد');
    };
    $('set-quality').onchange = e => { save.set('settings.quality', e.target.value); g.applyQuality(e.target.value); };
  }
  show(id) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    $(id)?.classList.add('active');
    this.current = id;
    if (id !== 'screen-menu' && id !== 'screen-loading') $('hud').classList.add('hidden');
  }
  hideScreens() {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    this.current = 'game';
    $('hud').classList.remove('hidden');
  }
  setLoading(pct, text) {
    $('load-bar').style.width = clamp(pct, 0, 100) + '%';
    if (text) $('load-text').textContent = text;
  }
  refreshMenu() {
    const d = save.data;
    const h = HEROES.find(x => x.id === d.hero) || HEROES[0];
    $('menu-stats').innerHTML = `قهرمان: <b>${h.name}</b> &nbsp;•&nbsp; روحها: <b>${fa(d.souls)}</b><br>` +
      `مراحل پاکشده: <b>${fa(d.levelsCleared)} / ۳</b> &nbsp;•&nbsp; دشمنان کشتهشده: <b>${fa(d.stats.kills)}</b>`;
    $('menu-continue').textContent = d.levelsCleared > 0 ? 'ادامهٔ نبرد' : 'آغاز نبرد';
  }
  applyOffsets() {
    const s = save.data.settings;
    const offsets = {};
    for (const id of ['btn-attack','btn-dodge','btn-jump','btn-special','btn-ult'])
      offsets[id] = { x: s.offsetX, y: s.offsetY };
    offsets['joy-zone'] = { x: s.joyX, y: s.joyY };
    this.game.input.applyLayout({ ...s, offsets });
  }
  refreshSettings() {
    const s = save.data.settings;
    $('set-quality').value = s.quality;
    for (const [id, key] of [['set-music','music'],['set-sfx','sfx'],['set-shake','shake'],
      ['set-sens','sensitivity'],['set-size','size'],['set-offset-x','offsetX'],
      ['set-offset-y','offsetY'],['set-joy-x','joyX'],
      ['set-btn-size','btnSize'],['set-btn-alpha','btnAlpha']]) {
      if ($(id)) $(id).value = s[key];
      if ($('val-' + id.slice(4))) $('val-' + id.slice(4)).textContent = fa(s[key]);
    }
    this.game.audio.setVolumes(s.music, s.sfx);
    this.game.input.sensitivity = s.sensitivity/100;
    this.game.shakeScale = s.shake/100;
    this.applyOffsets();
  }
  buildHeroGrid() {
    const grid = $('hero-grid');
    grid.innerHTML = '';
    for (const h of HEROES) {
      const locked = !save.data.unlocked.includes(h.id);
      const card = document.createElement('div');
      card.className = 'hero-card' + (locked ? ' locked' : '') + (save.data.hero === h.id ? ' selected' : '');
      card.style.setProperty('--hc', '#' + h.accent.toString(16).padStart(6,'0'));
      card.innerHTML = `
        <div class="hero-portrait"><span class="glyph">${h.latin[0]}</span></div>
        <div class="hero-name">${h.name}</div>
        <div class="hero-latin">${h.latin}</div>
        <div class="hero-role">${h.role}</div>
        <div class="hero-stats">
          <span>HP <b>${fa(h.stats.hp)}</b></span><span>DMG <b>${fa(h.stats.dmg)}</b></span>
          <span>SPD <b>${fa(h.stats.speed*10)}</b></span><span>CRIT <b>${fa(h.stats.crit*100)}%</b></span>
        </div>
        <div class="hero-ab">${h.special.name} • ${h.ultimate.name}</div>
        ${locked ? `<div class="hero-lock">🔒 باز میشود با ${fa(h.unlock)} روح</div>` : ''}`;
      if (!locked) card.onclick = () => {
        this.game.audio.play('ui');
        save.set('hero', h.id);
        this.buildHeroGrid(); this.refreshMenu();
        this.toast(h.name + ' انتخاب شد');
      };
      else card.onclick = () => {
        if (save.data.souls >= h.unlock) {
          save.spendSouls(h.unlock); save.unlock(h.id); save.set('hero', h.id);
          this.game.audio.play('win'); this.buildHeroGrid(); this.refreshMenu();
          this.toast(h.name + ' آزاد شد!');
        } else this.toast('روح کافی نیست');
      };
      grid.appendChild(card);
    }
  }
  buildLevels() {
    const grid = $('level-grid');
    grid.innerHTML = '';
    ZONES.forEach((z, i) => {
      const locked = i > save.data.levelsCleared;
      const card = document.createElement('div');
      card.className = 'level-card' + (locked ? ' locked' : '');
      card.style.setProperty('--zc', '#' + z.ground2.toString(16).padStart(6,'0'));
      card.innerHTML = `
        <span class="latin">${z.latin}</span>
        <h3>${z.name}</h3>
        <p>${z.mood}</p>
        <span class="enemy-list">دشمنان: ${z.enemies.slice(0,3).map(e => this.game.enemyName(e)).join('، ')}…</span>
        <span class="best">${locked ? '🔒 قفلشده' : 'بهترین موج: ' + fa(save.data.bestWave[i] || 0)}</span>`;
      if (!locked) card.onclick = () => { this.game.audio.play('ui'); this.game.startLevel(i); };
      grid.appendChild(card);
    });
  }
  buildShop() {
    $('shop-souls').textContent = fa(save.data.souls);
    const list = $('shop-list');
    list.innerHTML = '';
    for (const u of UPGRADES) {
      const lvl = save.data.upgrades[u.id] || 0;
      const cost = Math.round(u.base * Math.pow(1.55, lvl));
      const maxed = lvl >= u.max;
      const row = document.createElement('div');
      row.className = 'shop-row';
      row.innerHTML = `<div class="info"><b>${u.name}</b><span>${u.desc}</span></div>
        <span class="lvl">${fa(lvl)}/${fa(u.max)}</span>
        <button class="btn" ${maxed ? 'disabled' : ''}>${maxed ? 'کامل' : '◈ ' + fa(cost)}</button>`;
      if (!maxed) row.querySelector('button').onclick = () => {
        if (save.spendSouls(cost)) {
          save.set('upgrades.' + u.id, lvl + 1);
          this.game.audio.play('coin');
          this.buildShop();
          this.toast('ارتقا خریداری شد');
        } else this.toast('روح کافی نیست');
      };
      list.appendChild(row);
    }
  }
  updateHUD(g) {
    if (!g.player) return;
    const p = g.player;
    $('hp-bar').style.width = clamp(p.hp / p.maxHp * 100, 0, 100) + '%';
    $('hp-text').textContent = fa(p.hp) + ' / ' + fa(p.maxHp);
    $('charge-bar').style.width = p.charge + '%';
    $('hud-souls').textContent = fa(save.data.souls);
    $('hud-zone').textContent = ZONES[g.zoneIndex].name;
    $('hud-wave').textContent = 'موج ' + fa(g.wave + 1) + ' / ' + fa(ZONES[g.zoneIndex].waves.length + 1);
    const bossAlive = g.enemies.some(e => e.isBoss && e.alive);
    $('hud-objective').textContent = bossAlive ? 'هدف: شکست باس' :
      (g.enemies.some(e => e.alive) ? 'هدف: نابودی دشمنان' : 'هدف: آمادهٔ موج بعدی');
    $('hud-hero-glyph').textContent = p.def.latin[0];
    $('hud-combo').textContent = 'کمبو ' + fa(p.combo) + (p.attackState ? ' · ' + fa(p.attackTime * 100) + '%' : '');
    $('hud-jump').textContent = p.grounded ? 'پرش: آماده' : (p.vy > 0 ? 'پرش: صعود' : 'پرش: فرود');
    const boss = g.enemies.find(e => e.isBoss && e.alive);
    const wrap = $('boss-wrap');
    if (boss) {
      wrap.classList.remove('hidden');
      $('boss-name').textContent = boss.name;
      $('boss-bar').style.width = clamp(boss.hp / boss.maxHp * 100, 0, 100) + '%';
      $('boss-phase').textContent = 'فاز ' + fa(boss.phase + 1) + ' / ' + fa(boss.def.phases.length);
    } else wrap.classList.add('hidden');
    this.cd('btn-dodge', p.cooldowns.dodge, 1.5);
    this.cd('btn-special', p.cooldowns.special, p.def.special.cd);
    const ult = $('btn-ult');
    ult.classList.toggle('ready', p.ultimateReady);
    ult.querySelector('.cd').style.clipPath = `inset(${100 - p.charge}% 0 0 0)`;
  }
  cd(id, value, max) {
    const el = $(id);
    el.classList.toggle('cooling', value > 0.02);
    el.querySelector('.cd').style.clipPath = `inset(${clamp(100 - value / max * 100, 0, 100)}% 0 0 0)`;
  }
  showResults(win, data) {
    $('result-title').textContent = win ? 'پیروزی در آهنگاه' : 'شکست در نبرد';
    $('result-title').style.color = win ? 'var(--gold2)' : '#ff8a8a';
    $('result-sub').textContent = win ? 'سایهها عقب نشینی کردند' : 'آهنگاه سردتر شد…';
    $('result-stats').innerHTML = `
      <span>دشمنان کشتهشده: <b>${fa(data.kills)}</b></span>
      <span>روح بهدستآمده: <b>${fa(data.souls)}</b></span>
      <span>آسیب واردشده: <b>${fa(data.damage)}</b></span>
      <span>موج: <b>${fa(data.wave)}</b></span>`;
    $('result-next').style.display = win && data.zone < ZONES.length-1 ? '' : 'none';
    this.show('screen-results');
  }
  toast(text) {
    const el = $('toast');
    el.textContent = text; el.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.add('hidden'), 2200);
  }
}
