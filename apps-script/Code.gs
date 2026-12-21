/**
 * Üsküdar Üniversitesi Gençlik Kulübü · Vizyon Panosu — SUNUCU (Google Apps Script)
 * ---------------------------------------------------------------------------
 * • Mesajlar  → Google E-Tablo   ("Vizyon Panosu - Mesajlar")
 * • Görseller → Google Drive     ("Vizyon Panosu - Görseller" klasörü)
 * İkisi de bu scripti yayınlayan hesabın Drive'ında otomatik oluşturulur.
 *
 * Kurulum için KURULUM.md dosyasına bak.
 *
 * Moderasyon: E-Tabloda ilgili satırın "Durum" hücresini  gizli  yaparsan
 * mesaj panodan kalkar (silmene gerek yok). "yayında" yazarsan geri gelir.
 */

var COOLDOWN_SEC = 20;          // aynı takma ad için iki paylaşım arası
var GLOBAL_PER_MIN = 40;        // tüm site için dakikada en fazla paylaşım
var MAX_IMG_BYTES = 6 * 1024 * 1024;
var MAX_LIST = 400;             // panoda en fazla kaç paylaşım dönsün
var NICK_MIN = 2, NICK_MAX = 20, MSG_MIN = 3, MSG_MAX = 280;
var HEADERS = ['ID', 'Zaman', 'Takma Ad', 'Mesaj', 'Görsel (Drive linki)', 'Görsel ID', 'Durum', 'Takma ad panoda görünsün mü'];

/* ======================== Küfür filtresi (badwords.js ile aynı) ======================== */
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

/* ====================================================================================== */

/** İLK KURULUMDA bir kez elle çalıştır: izinleri ister, klasör ve tabloyu oluşturur. */
function setup() {
  var s = storage_();
  Logger.log('Klasör: ' + s.folder.getUrl());
  Logger.log('Tablo : ' + s.sheet.getParent().getUrl());
}

/* ------------------------------ HTTP uçları ------------------------------ */
function doGet(e) {
  try {
    var cache = CacheService.getScriptCache();
    var hit = cache.get('list');
    if (hit) return json_(JSON.parse(hit));
    var out = { ok: true, posts: readPosts_() };
    var str = JSON.stringify(out);
    if (str.length < 90000) cache.put('list', str, 20);
    return json_(out);
  } catch (err) {
    return json_({ ok: false, error: 'Sunucu hatası: ' + err });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var body = JSON.parse((e.postData && e.postData.contents) || '{}');

    // Bot tuzağı doluysa sessizce "başarılı" dön
    if (body.hp) return json_({ ok: true, post: { id: 'x', ts: Date.now(), nick: 'x', msg: '', img: '' } });

    var nick = String(body.nick || '').replace(/\s+/g, ' ').trim();
    var msg = String(body.msg || '').replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

    // --- doğrulama ---
    if (nick.length < NICK_MIN || nick.length > NICK_MAX) return fail_('Takma ad ' + NICK_MIN + '–' + NICK_MAX + ' karakter olmalı.');
    if (!/^[\u0030-\u0039A-Za-zÇĞİÖŞÜçğıöşüÂÎÛâîû][0-9A-Za-zÇĞİÖŞÜçğıöşüÂÎÛâîû ._\-]*$/.test(nick)) return fail_('Takma adda geçersiz karakter var.');
    if (msg.length < MSG_MIN) return fail_('Mesaj çok kısa.');
    if (msg.length > MSG_MAX) return fail_('Mesaj en fazla ' + MSG_MAX + ' karakter olabilir.');
    if (VBFilter.check(nick).bad) return fail_('Takma adında uygunsuz bir ifade var.');
    if (VBFilter.check(msg).bad) return fail_('Mesajında uygunsuz bir ifade tespit edildi. Lütfen kibar bir dil kullan.');
    if (VBFilter.hasLink(nick) || VBFilter.hasLink(msg)) return fail_('Bağlantı, e-posta ve telefon numarası paylaşımına izin verilmiyor.');

    // --- hız sınırı ---
    var cache = CacheService.getScriptCache();
    var ckey = 'cd_' + nick.toLowerCase();
    if (cache.get(ckey)) return fail_('Çok hızlı! Birkaç saniye bekleyip tekrar dene.');
    var minute = 'gm_' + Math.floor(Date.now() / 60000);
    var cnt = Number(cache.get(minute) || 0);
    if (cnt >= GLOBAL_PER_MIN) return fail_('Pano şu an çok yoğun, biraz sonra tekrar dene.');

    lock.waitLock(20000);
    var s = storage_();
    var id = Utilities.getUuid().slice(0, 8);
    var fileId = '', fileUrl = '';

    // --- isteğe bağlı görsel ---
    if (body.img && body.img.data) {
      var bytes = Utilities.base64Decode(body.img.data);
      if (bytes.length > MAX_IMG_BYTES) return fail_('Görsel çok büyük.');
      var kind = sniff_(bytes);
      if (!kind) return fail_('Desteklenmeyen görsel türü.');
      var blob = Utilities.newBlob(bytes, kind.mime, id + '.' + kind.ext);
      var file = s.folder.createFile(blob);
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      fileId = file.getId();
      fileUrl = file.getUrl();
    }

    // --- E-Tabloya yaz (metin olarak: =FORMUL gibi girişler çalışmasın) ---
    var now = new Date();
    var row = s.sheet.getLastRow() + 1;
    s.sheet.getRange(row, 1, 1, HEADERS.length).setNumberFormat('@');
    var showNick = !body.anon;   // ziyaretçi "anonim kalsın" dediyse takma ad panoya hiç gönderilmez
    s.sheet.getRange(row, 1, 1, HEADERS.length).setValues([[id, now, nick, msg, fileUrl, fileId, 'yayında', showNick ? 'evet' : 'hayır']]);
    s.sheet.getRange(row, 2).setNumberFormat('dd.MM.yyyy HH:mm:ss').setValue(now);

    cache.put(ckey, '1', COOLDOWN_SEC);
    cache.put(minute, String(cnt + 1), 90);
    cache.remove('list');

    return json_({ ok: true, post: { id: id, ts: now.getTime(), nick: showNick ? nick : '', msg: msg, img: fileId } });
  } catch (err) {
    return fail_('Sunucu hatası: ' + err);
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

/* ------------------------------ yardımcılar ------------------------------ */
function readPosts_() {
  var s = storage_();
  var last = s.sheet.getLastRow();
  if (last < 2) return [];
  var from = Math.max(2, last - 1000);                       // son 1000 satıra bak
  var vals = s.sheet.getRange(from, 1, last - from + 1, HEADERS.length).getValues();
  var out = [];
  for (var i = vals.length - 1; i >= 0 && out.length < MAX_LIST; i--) {
    var r = vals[i];
    var status = String(r[6] || '').toLowerCase().trim();
    if (status === 'gizli' || status === 'sil' || status === 'hidden') continue;
    if (!r[0] || !r[3]) continue;
    var t = r[1] instanceof Date ? r[1].getTime() : Date.parse(r[1]) || 0;
    var anon = String(r[7] || '').toLowerCase().trim() === 'hayır';
    out.push({ id: String(r[0]), ts: t, nick: anon ? '' : String(r[2]), msg: String(r[3]), img: String(r[5] || '') });
  }
  return out;
}

function storage_() {
  var props = PropertiesService.getScriptProperties();
  var folder = null, sheet = null;

  var fid = props.getProperty('FOLDER_ID');
  if (fid) { try { folder = DriveApp.getFolderById(fid); if (folder.isTrashed()) folder = null; } catch (e) { folder = null; } }
  if (!folder) { folder = DriveApp.createFolder('Vizyon Panosu - Görseller'); props.setProperty('FOLDER_ID', folder.getId()); }

  var sid = props.getProperty('SHEET_ID');
  if (sid) { try { sheet = SpreadsheetApp.openById(sid).getSheets()[0]; } catch (e) { sheet = null; } }
  if (!sheet) {
    var ss = SpreadsheetApp.create('Vizyon Panosu - Mesajlar');
    sheet = ss.getSheets()[0];
    sheet.setName('Mesajlar');
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold').setBackground('#0891b2').setFontColor('#ffffff');
    sheet.setFrozenRows(1);
    sheet.setColumnWidth(3, 140); sheet.setColumnWidth(4, 420); sheet.setColumnWidth(5, 220);
    sheet.getRange(2, 7, 999, 1).setDataValidation(
      SpreadsheetApp.newDataValidation().requireValueInList(['yayında', 'gizli'], true).build());
    sheet.getRange(2, 8, 999, 1).setDataValidation(
      SpreadsheetApp.newDataValidation().requireValueInList(['evet', 'hayır'], true).build());
    sheet.setColumnWidth(8, 190);
    props.setProperty('SHEET_ID', ss.getId());
  }
  return { folder: folder, sheet: sheet };
}

function sniff_(b) {
  function u(i) { return b[i] & 0xff; }
  if (b.length > 4 && u(0) === 0xff && u(1) === 0xd8 && u(2) === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (b.length > 8 && u(0) === 0x89 && u(1) === 0x50 && u(2) === 0x4e && u(3) === 0x47) return { mime: 'image/png', ext: 'png' };
  if (b.length > 12 && u(0) === 0x52 && u(1) === 0x49 && u(2) === 0x46 && u(3) === 0x46 && u(8) === 0x57 && u(9) === 0x45 && u(10) === 0x42 && u(11) === 0x50) return { mime: 'image/webp', ext: 'webp' };
  return null;
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function fail_(m) { return json_({ ok: false, error: m }); }
