/* ============================================================
   Player names: which ones aren't allowed (explicit, hateful, violent). The game uses it for the name field and the
   server (server/src/index.js imports this same file) for every time, ghost and online player, so an old copy of the game
   can't get round it. NAMES.bad(name), NAMES.clean(name, key): the name, or 'Driver NN' (always the same NN for a key).
   A name is compared in lower case without accents, digits read as letters (sh1t), letters repeated once (fuuuck), split
   at spaces, signs and camel case; single letters (f u c k) are read together.
   STEMS match anywhere in a word, STRONG also across words, WORDS only as a whole word; SAFE words are taken out first.
   ============================================================ */
const NAMES = {
  STRONG: 'fuck fuk phuck nigger nigga faggot hitler heilh cunt whore pussy penis vagina blowjob rapist porn bitch biatch shithead motherf fotze hurensohn wichser arschloch schlampe missgeburt cazzo puttana vaffanculo stronzo porcodio'.split(' '),
  STEMS: 'raper raping raped rapes shit dildo orgasm masturb ejacul genital scrotum testicl clitor bukkake hentai milf handjob rimjob buttplug cumshot slut bastard asshole dickhead cocksuck jackoff jerkoff wank tranny retard chink wetback nazi holocaust pedo paedo molest incest necroph bestial suicid terrorist goebbels himmler epstein binladen siegheil racist racism nutte ficken ficker gefickt fick schwuchtel spast kanake neger titten muschi schwanz kacke scheiss scheis arsch merda minchia coglion'.split(' '),
  WORDS: 'rape hure gook figa troia negro kike fag fags sex sexy anal anus ass arse tits tit titty boobs boob cum cock cocks dick dicks piss prick twat bih bihh hoe hoes thot coon spic dyke homo kkk kys isis killer murder murderer kill chud incel simp cuck nude nudes naked nips xxx bdsm fck fckn wtf stfu milfs bum lynch rapey boner balls nutsack jizz semen puta puto zorra mierda pute merde salope sau adolf nig nigs niga niger nigers hamas salope sau fotz nutten hodes'.split(' '),
  SAFE: /[uo]shit[aoi]\w*|scrap(?:e|er|es|ed|ing)|drap(?:e|er|es|ed|ing)|grape\w*|therapist|trapes|parape\w*|shitake|shiitake|montenegro|negroni|essex|sussex|middlesex|figaro|figat|spastik|chinko|trespast|marsch\w*|barsch|torpedo\w*|speedo\w*|pedometer|pedott\w*|hureb|swank\w*|penistone|scunthorpe|dickens|dickinson|cockpit|peacock|hancock|snazz\w*|ashkenazi|retardant/g,
  RAW: ['1488', '14/88', 'хуй', 'хуе', 'пизд', 'бляд', 'сука', 'пидор', 'пидар', 'ебать', 'гитлер', '傻逼', '操你', '강간', '씨발', '시발'], // looked for as they are
  // names that would pass for the game itself, or for a broken one
  RESERVED: new Set('admin administrator moderator official quietgravel gravelteam cloudflare undefined null objectobject'.split(' ')),
  // what a name may be made of: Latin (with accents), Greek, Cyrillic, Hebrew, Arabic, Georgian, Armenian, Chinese, Japanese and Korean letters, digits, a few signs
  DROP: /[^A-Za-z0-9\u00c0-\u017f\u01a0\u01a1\u01af\u01b0\u0218-\u021b\u1e00-\u1eff\u0370-\u03ff\u0400-\u045f\u0490-\u0491\u0531-\u0587\u05d0-\u05ea\u0620-\u064a\u10d0-\u10fa\u3041-\u3096\u30a1-\u30fa\u30fc\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7a3 _.\-'!?+&()*#~:,/@$|]/g,
  _n: null,
  norm(w) { return /[a-z]/.test(w) ? w.replace(/[013457$@!]/g, c => ({ 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', $: 's', '@': 'a', '!': 'i' })[c]).replace(/[^a-z]/g, '') : ''; },
  one(w) { return w.replace(/(.)\1+/g, '$1'); },
  bad(name) {
    const N = this._n || (this._n = { strong: this.STRONG.map(w => [w, this.one(w)]), stems: this.STEMS.map(w => [w, this.one(w)]), words: new Set(this.WORDS) });
    const given = String(name || '').slice(0, 200), low = given.toLowerCase(), bare = low.replace(/[^\p{L}\p{N}]/gu, '');
    if (given && !bare) return true; // nothing to read
    if (this.RESERVED.has(bare) || this.RAW.some(w => low.includes(w))) return true;
    if (/[a-z]/i.test(given) && /[\u0370-\u045f]/.test(given)) return true; // Latin mixed with letters that look Latin: someone else's name
    // Cyrillic and Greek letters that look Latin, accents, camel case
    const s = given.replace(/[øłđħıſƒæœ]/gi, c => ({ ø: 'o', ł: 'l', đ: 'd', ħ: 'h', ı: 'i', ſ: 's', ƒ: 'f', æ: 'ae', œ: 'oe' })[c.toLowerCase()] || c).replace(/[аеорсухіκοαρτν]/gi, c => ({ а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', κ: 'k', ο: 'o', α: 'a', ρ: 'p', τ: 't', ν: 'v' })[c.toLowerCase()] || c)
      .normalize('NFKD').replace(/[̀-ͯ­​-‏⁠﻿]/g, '').replace(/ß/g, 'ss');
    for (const str of [s, s.replace(/([a-z])([A-Z])/g, '$1 $2')]) {
      const raw = str.toLowerCase().split(/[\s_.,;:|/\\*+~'"()\[\]{}#&^=?<>-]+/).map(w => this.norm(w)).filter(Boolean), words = [];
      for (let i = 0, run = ''; i <= raw.length; i++) { const w = raw[i]; if (w && w.length === 1) run += w; else { if (run) words.push(run); run = ''; if (w) words.push(w); } }
      for (const w0 of words) {
        if (N.words.has(w0)) return true;
        const w = w0.replace(this.SAFE, ''), o = this.one(w);
        if (N.words.has(o) && o.length > 3) return true;
        for (const [a, b] of N.stems) if (w.includes(a) || (b.length > 3 && o.includes(b) && w !== o)) return true;
        for (const [a, b] of N.strong) if (w.includes(a) || (w !== o && o.includes(b))) return true;
      }
      // letters that stand in for others: l and | for i, q, 6 and 9 for g, vv for w
      for (const w0 of str.toLowerCase().split(/[\s_.,;:/\\*+~'"()\[\]{}#&^=?<>-]+/)) { const l = (x) => x.replace(/vv/g, 'w').replace(/[l|1]/g, 'i').replace(/[q69]/g, 'g'), w = l(w0), v = this.norm(w); if (v && (w0 !== w) && N.strong.some(([a]) => a.length > 4 && v.includes(l(a)))) return true; }
      const j = words.join(''); for (const [a] of N.strong) if (a.length > 3 && j.replace(this.SAFE, '').includes(a)) return true;
    }
    return false;
  },
  // as the server keeps it: one plain line of at most 18 letters (NFKC makes fancy letters plain ones; no emoji, invisible
  // or stacked characters, nothing that turns the text around)
  tidy(v) { return (typeof v === 'string' || typeof v === 'number' ? String(v) : '').slice(0, 200).normalize('NFKC').replace(/\s+/g, ' ').replace(this.DROP, '').replace(/([^\p{L}\p{N}])\1{2,}/gu, '$1$1').replace(/ +/g, ' ').trim().slice(0, 18).trim(); },
  clean(name, key) {
    if (!this.bad(name)) return name;
    let h = 7; for (const c of String(key || name)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return 'Driver ' + (10 + h % 90);
  },
};
if (typeof module !== 'undefined') module.exports = NAMES;
