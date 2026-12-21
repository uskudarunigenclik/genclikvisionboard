# Vizyon Panosu — Kurulum (≈ 10 dakika)

Site tamamen **HTML + CSS + JavaScript**. Sunucu yok; mesajlar ve görseller senin
kişisel Google hesabına (Drive + E-Tablo) **Google Apps Script** ile kaydedilir. Ücretsiz.

```
vision board/
├─ index.html        sayfa
├─ style.css         tasarım (ana siteyle aynı turkuaz/koyu tema)
├─ app.js            uygulama mantığı
├─ badwords.js       küfür filtresi (tarayıcı tarafı)
├─ config.js         ← API_URL'i buraya yapıştıracaksın
├─ assets/logo.jpg   kulüp logosu
└─ apps-script/Code.gs   ← Google'a yapıştırılacak sunucu kodu
```

> `config.js` içindeki `API_URL` boşken site **demo modunda** çalışır (veriler sadece
> o tarayıcıda durur). Aşağıdaki adımlar bunu gerçek ortak panoya çevirir.

## 1) Apps Script projesi oluştur
1. Kişisel Gmail hesabınla giriş yap → <https://script.google.com> → **Yeni proje**.
2. Soldaki `Kod.gs` dosyasının içindeki her şeyi sil, [`apps-script/Code.gs`](apps-script/Code.gs)
   dosyasının **tamamını** yapıştır. Projeye "Vizyon Panosu" adını ver, **Kaydet**.

## 2) İzinleri ver ve depolamayı oluştur
1. Üstteki fonksiyon listesinden **`setup`** seç → **Çalıştır**.
2. "Yetkilendirme gerekli" çıkar → hesabını seç. *"Google bu uygulamayı doğrulamadı"*
   uyarısı normaldir (script senin kendi scriptin): **Gelişmiş → Vizyon Panosu'na git (güvenli değil) → İzin ver**.
3. Drive'ında şunlar otomatik oluşur:
   - 📁 **Vizyon Panosu - Görseller** (yüklenen fotoğraflar buraya düşer)
   - 📊 **Vizyon Panosu - Mesajlar** (her paylaşım bir satır)

## 3) Web uygulaması olarak yayınla
1. Sağ üst **Dağıt → Yeni dağıtım** → ⚙️ **Web uygulaması**.
2. **Şu kullanıcı olarak yürüt:** `Ben` · **Erişimi olan kişiler:** `Herkes`.
3. **Dağıt** → çıkan **Web uygulaması URL'sini** kopyala (`https://script.google.com/macros/s/…/exec`).

## 4) Siteye bağla
[`config.js`](config.js) dosyasını aç:

```js
API_URL: 'https://script.google.com/macros/s/XXXXXXXX/exec',
```

Sayfayı yenile: sarı "Demo modu" uyarısı kaybolur. Bir deneme paylaşımı yap; mesaj
E-Tabloda, görsel Drive klasöründe görünmeli.

## 5) Yayınla (GitHub Pages)
Ana siteyle aynı yerde durması için en kolayı: bu klasördeki dosyaları (`apps-script/` hariç
olabilir) kulüp reposuna `vizyon-panosu/` alt klasörü olarak yükle →
`https://uskudarunigenclik.github.io/uskudarunigenclik/vizyon-panosu/`
Ana sitenin menüsüne bu adrese bir bağlantı eklemen yeterli.

---

## Moderasyon (silme / gizleme)
E-Tabloda ilgili satırın **Durum** sütununu `gizli` yap → mesaj ve görseli panodan kalkar
(en geç ~20 sn içinde). Geri getirmek için `yayında` yaz. Kalıcı silmek istersen satırı sil,
görseli de Drive klasöründen sil.

## Anonim paylaşım
Formda ziyaretçiye **"Takma adın panoda görünsün mü?"** diye sorulur. "Hayır, anonim kalsın"
seçilirse kartta **Anonim** yazar ve takma ad sunucudan panoya **hiç gönderilmez**; sadece
sen E-Tabloda ("Takma Ad" sütunu) görürsün — kötüye kullanım olursa kimin yazdığını bilebilmen için.
Son sütun ("Takma ad panoda görünsün mü") `evet` / `hayır` değerini tutar; istersen elle değiştirebilirsin.

## Küfür filtresi nasıl çalışır?
Filtre **iki yerde** çalışır: tarayıcıda (anlık uyarı) ve sunucuda (`Code.gs`, atlatılamaz).
Takma ad ve mesaj ikisi de kontrol edilir. Yakaladıkları:
`s1kt1r`, `@mk`, `siiiiktir`, `s i k t i r`, büyük/küçük harf, Türkçe karakter farkı…
Masum kelimeler (*sık sık, sıkıntı, kayarak, Amina*) geçer. Ayrıca bağlantı (`http`, `www`, `.com`),
e-posta ve telefon numarası da engellenir (spam önlemi).

**Kelime eklemek için** `badwords.js` içindeki listelere ekle (`STEMS` = kelime bu ile başlıyorsa,
`EXACT` = kelimenin tamamı bu ise), sonra **aynı kodu** `Code.gs` içindeki filtre bölümüne de kopyala.

## Kod değiştirirsen (Code.gs)
Apps Script'te kodu güncelledikten sonra **Dağıt → Dağıtımları yönet → ✏️ → Sürüm: Yeni sürüm → Dağıt**
yapmalısın; URL aynı kalır.

## Bilmen gerekenler
- Yüklenen görseller "bağlantıya sahip herkes görüntüleyebilir" olarak ayarlanır
  (panoda gösterilebilmesi için şart). Klasörün kendisi herkese açık değildir, listelenmez.
- Görseller tarayıcıda en fazla 1280 px'e küçültülüp sıkıştırılır (~150–400 KB); 15 GB'lık
  ücretsiz Drive alanına on binlerce fotoğraf sığar.
- Hız sınırı: aynı takma ad 20 sn'de bir, tüm site dakikada 40 paylaşım. `Code.gs` başındaki
  `COOLDOWN_SEC` / `GLOBAL_PER_MIN` ile değiştirilir.
- Kayıt/şifre olmadığı için kimse kendi paylaşımını silemez; silme işi senin E-Tablodan yaptığın moderasyondur.
