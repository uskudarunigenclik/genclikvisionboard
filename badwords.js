/* ==========================================================================
   Küfür / hakaret filtresi  (Türkçe + İngilizce)
   --------------------------------------------------------------------------
   • Bu dosya tarayıcıda (anlık uyarı için) çalışır.
   • AYNI kod apps-script/Code.gs içinde de bulunur (asıl güvenlik orada,
     çünkü tarayıcı tarafı atlatılabilir). Kelime eklerken ikisini de güncelle.

   Nasıl yakalar?
   - Büyük/küçük harf, ı-i ş-s ç-c ğ-g ö-o ü-u farkını yok sayar
   - s1kt1r, @mk, $ik gibi rakam/sembol numaralarını harfe çevirir
   - siiiiktir gibi uzatmaları kısaltır
   - "s i k t i r" gibi harf harf yazımı birleştirir
   - "sıkıntı", "kayarak", "Amina" gibi masum kelimeleri YAKALAMAMAK için
     tam-eşleşme / önek listeleri ayrı tutulur
   ========================================================================== */
var VBFilter = (function () {
  'use strict';

  /* Orijinal yazımıyla (ö, ç, ı, ş korunarak) TAM eşleşenler.
     "sık sık" gibi masum kelimeleri korumak için ayrı tutuldu. */
  var RAW_EXACT = [
    'piç', 'piçler', 'piçlik', 'göt', 'götü', 'götün', 'götünü', 'götüne', 'götüm',
    'götler', 'götlek', 'götoş', 'oç',
    'sik', 'siki', 'sikin', 'sikim', 'sikik', 'sikiş', 'sikis', 'sikler', 'sikinde', 'sikinden'
  ];

  /* Normalize edilmiş (ascii'ye çevrilmiş) kelimenin BAŞLADIĞI kökler.
     Uzatmalar da yakalansın diye tekrar eden harfler tek harfe indirilerek de denenir. */
  var STEMS = [
    'orospu', 'oruspu', 'orosbu', 'siktir', 'sikeyim', 'sikerim', 'sikecem', 'sikicem',
    'yarrak', 'yarrag', 'dalyarrak', 'yavsak', 'yavsag', 'pezevenk', 'gavat', 'kavat', 'kahpe', 'ibne',
    'amcik', 'amcig', 'amcuk', 'aminako', 'gotver', 'gotlek', 'gotos', 'tasak', 'tasag',
    'surtuk', 'surtug', 'fahise', 'serefsiz', 'kancik', 'kancig', 'boktan', 'bokluk',
    'gerizekali', 'dangalak', 'salak', 'aptal', 'porno',
    'fuck', 'shit', 'bitch', 'asshole', 'bastard', 'cunt', 'whore', 'slut', 'faggot',
    'retard', 'dickhead', 'motherfuck', 'wanker'
  ];

  /* Tekrar-kısaltma uygulanmayan kökler (yanlış eşleşme riski olanlar) */
  var STEMS_NOSQ = ['nigger', 'nigga'];

  /* Normalize edilmiş kelimenin TAMAMEN eşit olması gerekenler */
  var EXACT = [
    'amk', 'amq', 'aq', 'amck', 'bok', 'boku', 'bokum', 'bokunu',
    'pust', 'pusht', 'pustlar', 'mongol', 'mongoloid', 'sktr', 'sktir', 'skm', 'skerim', 'skym', 'skeyim',
    'dick', 'cock', 'pussy', 'porn'
  ];

  /* Boşluklarla ayrılmış / bitişik yazımlarda aranan UZUN kökler (>= 5 harf) */
  var ROOTS = [
    'orospu', 'oruspu', 'siktir', 'sikeyim', 'sikerim', 'yarrak', 'amcik', 'aminakoy',
    'yavsak', 'pezevenk', 'gotveren', 'motherfuck', 'asshole', 'nigger', 'faggot'
  ];

  var FOLD = {
    'ı': 'i', 'ş': 's', 'ç': 'c', 'ğ': 'g', 'ö': 'o', 'ü': 'u', 'â': 'a', 'î': 'i', 'û': 'u',
    '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's', '!': 'i'
  };

  function trLower(s) {
    return String(s).replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase();
  }
  function fold(s) {
    var out = '';
    for (var i = 0; i < s.length; i++) out += (FOLD[s[i]] !== undefined ? FOLD[s[i]] : s[i]);
    return out;
  }
  function squeeze(s) { return s.replace(/(.)\1+/g, '$1'); }

  var STEMS_SQ = STEMS.map(squeeze);

  function startsWithAny(word, list) {
    for (var i = 0; i < list.length; i++) if (word.indexOf(list[i]) === 0) return list[i];
    return null;
  }
  function inList(word, list) { return list.indexOf(word) !== -1; }

  function wordIsBad(word) {
    if (!word) return false;
    var sq = squeeze(word);
    if (inList(word, EXACT) || inList(sq, EXACT.map(squeeze))) return true;
    if (startsWithAny(word, STEMS) || startsWithAny(sq, STEMS_SQ)) return true;
    if (startsWithAny(word, STEMS_NOSQ)) return true;
    return false;
  }

  /** @returns {{bad:boolean, word:string}} */
  function check(text) {
    var raw = trLower(text || '');

    // 1) Orijinal yazım (diakritik korunmuş)
    var rawTokens = raw.split(/[^a-zçğıöşüâîû]+/);
    for (var r = 0; r < rawTokens.length; r++) {
      if (rawTokens[r] && inList(rawTokens[r], RAW_EXACT)) return { bad: true, word: rawTokens[r] };
    }

    // 2) Normalize edilmiş kelimeler
    var norm = fold(raw);
    var tokens = norm.split(/[^a-z]+/).filter(Boolean);
    for (var i = 0; i < tokens.length; i++) {
      if (wordIsBad(tokens[i])) return { bad: true, word: tokens[i] };
    }

    // 3) "s i k t i r" gibi tek harflik dizileri birleştir
    var run = '';
    for (var j = 0; j <= tokens.length; j++) {
      var t = tokens[j];
      if (t && t.length === 1) { run += t; continue; }
      if (run.length >= 2 && wordIsBad(run)) return { bad: true, word: run };
      run = '';
    }

    // 4) Bitişik / kelime sınırı aşan uzun kökler  ("ananı s.i.k.t.i.r", "orospuçocugu")
    var joined = norm.replace(/[^a-z]+/g, '');
    for (var k = 0; k < ROOTS.length; k++) {
      if (joined.indexOf(ROOTS[k]) !== -1) return { bad: true, word: ROOTS[k] };
    }
    return { bad: false, word: '' };
  }

  /** Mesajda bağlantı / telefon / e-posta var mı? (spam önleme) */
  function hasLink(text) {
    var t = String(text || '');
    return /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|me|co|tr|ly|gg|xyz|info)\b|@[a-z0-9_.]+\.[a-z]{2,}|\b0?5\d{2}[\s.-]?\d{3}[\s.-]?\d{2}[\s.-]?\d{2}\b)/i.test(t);
  }

  return { check: check, hasLink: hasLink };
})();
