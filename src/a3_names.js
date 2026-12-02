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
  STEMS: 'raper raping raped rapes shit dildo orgasm masturb ejacul genital scrotum testicl clitor bukkake hentai milf handjob rimjob buttplug cumshot slut bastard asshole dickhead cocksuck jackoff jerkoff wank tranny retard chink wetback nazi holocaust pedo paedo molest incest necroph bestial suicid terrorist nutte ficken ficker gefickt fick schwuchtel spast kanake neger titten muschi schwanz kacke scheiss scheis arsch merda minchia coglion'.split(' '),
  WORDS: 'rape hure gook figa troia negro kike fag fags sex sexy anal anus ass arse tits tit titty boobs boob cum cock cocks dick dicks piss prick twat bih bihh hoe hoes thot coon spic dyke homo kkk kys isis killer murder murderer kill chud incel simp cuck nude nudes naked nips xxx bdsm fck fckn wtf stfu milfs bum lynch rapey boner balls nutsack jizz semen puta puto zorra mierda pute merde salope sau fotz nutten hodes'.split(' '),
  SAFE: /[uo]shit[aoi]\w*|scrap(?:e|er|es|ed|ing)|drap(?:e|er|es|ed|ing)|grape\w*|therapist|trapes|parape\w*|shitake|shiitake|montenegro|negroni|essex|sussex|middlesex|figaro|figat|spastik|chinko|trespast|marsch\w*|barsch|torpedo\w*|speedo\w*|pedometer|pedott\w*|hureb|swank\w*|penistone|scunthorpe|dickens|dickinson|cockpit|peacock|hancock|snazz\w*|ashkenazi|retardant/g,
  _n: null,
  norm(w) { return /[a-z]/.test(w) ? w.replace(/[013457$@!]/g, c => ({ 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', $: 's', '@': 'a', '!': 'i' })[c]).replace(/[^a-z]/g, '') : ''; },
  one(w) { return w.replace(/(.)\1+/g, '$1'); },
  bad(name) {
    const N = this._n || (this._n = { strong: this.STRONG.map(w => [w, this.one(w)]), stems: this.STEMS.map(w => [w, this.one(w)]), words: new Set(this.WORDS) });
    // Cyrillic and Greek letters that look Latin, accents, camel case
    const s = String(name || '').replace(/[аеорсухіκοαρτν]/gi, c => ({ а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', κ: 'k', ο: 'o', α: 'a', ρ: 'p', τ: 't', ν: 'v' })[c.toLowerCase()] || c)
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
      const j = words.join(''); for (const [a] of N.strong) if (a.length > 3 && j.replace(this.SAFE, '').includes(a)) return true;
    }
    return false;
  },
  tidy(v) { return String(v || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 18); }, // as the server keeps it
  clean(name, key) {
    if (!this.bad(name)) return name;
    let h = 7; for (const c of String(key || name)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return 'Driver ' + (10 + h % 90);
  },
};
if (typeof module !== 'undefined') module.exports = NAMES;
