/* ==========================================================================
   AYARLAR
   --------------------------------------------------------------------------
   API_URL: Google Apps Script "Web uygulaması" adresi (KURULUM.md → 3. adım).
            Boş bırakırsan site DEMO modunda çalışır: veriler sadece o
            tarayıcının içinde (localStorage) tutulur, kimseyle paylaşılmaz.
   ========================================================================== */
window.VB_CONFIG = {
  API_URL: 'https://script.google.com/macros/s/AKfycbwacVavz6_JtRO1DkoVzZQ3hNQdW8WogA6aIUasD7x2jOEqoy-wDgAKWPFKsI9EQiOH/exec',

  // Kulüp web sitesi (alt bilgideki "Kulüp sitesi" bağlantısı)
  MAIN_SITE: 'https://uskudarunigenclik.github.io/uskudarunigenclik/',

  // "Kulübe Katıl" butonlarının gideceği adres (yeni sekmede açılır)
  JOIN_URL: 'https://sks.uskudar.edu.tr/ogrenci-kulupleri/genclik-kulubu',

  // Sınırlar (sunucu tarafında da aynıları uygulanır)
  NICK_MIN: 2,
  NICK_MAX: 20,
  MSG_MIN: 3,
  MSG_MAX: 280,

  // Görsel: tarayıcıda küçültülüp sıkıştırılır, sonra yüklenir
  IMG_MAX_INPUT_MB: 15,
  IMG_MAX_SIDE: 1280,
  IMG_QUALITY: 0.82,

  // Panonun kendini yenileme sıklığı (sn). 0 = kapalı
  REFRESH_SEC: 45
};
