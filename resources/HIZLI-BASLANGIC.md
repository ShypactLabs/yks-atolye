# YKS Atölye 2.0 — Hızlı başlangıç

Eski pencereyi kapatıp `release/YKS-Atolye-2.0.0.exe` dosyasını aç. Mevcut PDF kütüphanen ve çizimlerin aynı yerde kalır. Kurulum, hesap ve internet bağlantısı gerekmez.

## Soru bankası çözmek

1. **PDF aç** ile kitabını seç. Dosya adından ders ve çalışma türü önerilir; üstteki ders listesinden değiştirebilirsin.
2. **Kitap → YKS → Soru → Tara** ile bulunduğun sayfadaki soruları bul. Metin katmanı yeterli değilse yerel OCR çalışır. İlk tarama birkaç saniye sürebilir.
3. Soru numaralarını kontrol et. Yanlış numarayı düzenleyebilir, eksik soruyu elle kutu çizerek ekleyebilirsin. İleri/geri düğmeleri sorular arasında ilerler ve soruyu ekrana sığdırır.
4. Cevabını, tekrar/yanlış/tamam durumunu kaydet. **Deftere al** sorunun görüntüsünü ve kaynak bağlantısını ortak deftere ekler.

Tarama etkin sayfada yapılır. Kitap modunda otomatik taramayı açabilirsin. Düzenlenebilir sonuçlar her yayınevinin farklı sayfa düzeninde kusursuz tanıma garantisi taşımaz.

## Çizim, matematik ve ders araçları

- **Şekil:** Ok, çift ok, üçgen, dik üçgen, eşkenar dörtgen, yamuk, altıgen, eksen, açı, yay, direnç, mercek, Venn ve temel şekiller. Dolgu, kesikli çizgi, renk ve kalınlık ayarlanır.
- **Seç:** Nesneyi taşı; sağ alt tutamacından boyutlandır. **Kopya**, **Sil** ve **Simge** seçili nesne üzerinde çalışır. Simge olarak kaydedilen çizimi başka sayfada tekrar kullanabilirsin.
- **Akıllı şekil:** İsteğe bağlı çizgi/daire/dikdörtgen düzeltmesi. **Özgün** düğmesi tanınan şeklin elle çizilmiş hâline döner.
- **Formül:** Kesir, kök, integral, türev, limit, matris ve ders şablonları; düzenlenebilir LaTeX girişi. Kimyada `\ce{2H2 + O2 -> 2H2O}` gibi tepkimeler kullanılabilir.
- **Rakam:** Fareyle tek bir 0–9 rakamı çiz. Yerel modelin önerisini seç veya sonucu düzelt, ardından PDF’ye yerleştir. Bu araç bütün el yazısı ifadeleri otomatik matematik formülüne çevirmez.
- **Grafik:** `sin(x)`, `x^2` gibi fonksiyonları seçtiğin aralıkta çizip PDF’ye ekle. **Metin** ile klavyeden yazı ekle.
- **Araç** sekmesi seçili derse göre fizik şekillerini, kimya/element şablonlarını, biyoloji çaprazlama ve Venn araçlarını, Türkçe öge etiketlerini gösterir.

Formül ve görselleri yerleştirmek için oluşturduktan sonra sayfada istediğin yere tıkla. **Esc** yerleştirmeyi iptal eder.

## Defter ve tekrar

**Notlar** açık PDF’nin sayfasına ait kenar notudur. **Defter**, tüm kitaplarında ortak kullanılan not, soru ve simge kartlarını tutar. Başlık, etiket, ders ve metinle arayabilir; kaynak sayfaya dönebilir; kartları 1/3/7/14/30 günlük tekrar aralıklarına alabilirsin.

**Kes** ile PDF’de istediğin alanı seçerek çizimlerinle birlikte deftere kaydet. Formül veya şekli **Simge** olarak sakla ve tekrar yerleştir. Kaynak kitabı açabilmek için kitabın kütüphanede bulunması gerekir.

## Deneme

**Deneme → TYT / AYT** hazır ayarlarından birini seç. TYT 120 soru / 165 dakika, AYT **SAY** 80 soru / 180 dakika önerilir; süre ve soru sayısını düzenleyebilirsin. Tam AYT kitapçığı ile SAY’da çözülecek testlerin sayıları farklıdır.

**Başlat/Devam**, **Dur** ve **Bitir** ile oturumu yönet. Optikte A–E yanıtlarını işaretle, cevap anahtarını girerek netini hesapla. Dört yanlış bir doğruyu götürür. Anahtarı bulunmayan sorular değerlendirilmez. Program doğru cevapları kendiliğinden üretmez. Sonuçlar belgeyle birlikte saklanır.

## Sesli komut ve klavye

**F8** veya **Dinle** mikrofonu açar; tekrar F8 ya da **sus** kapatır. Konuşma tanıma bilgisayarında çalışır. İlk açılışta Türkçe model yüklenir. Sessiz ortam ve anlaşılır konuşma sonucu etkiler; algılanan sözü Ses sekmesinde görebilirsin.

| Söyle | İşlem |
|---|---|
| kalem, silgi, fosfor, seç, taşı | Araç değiştir |
| ok, üçgen, daire, eksen, direnç, venn | Şekil seç |
| geri, yinele | Geri al / yinele |
| ileri, önceki | Sonraki / önceki soru veya sayfa |
| formül, metin, rakam, grafik | Ekleme penceresi |
| kitap, deneme, serbest | Çalışma türü |
| temel, alan | TYT / AYT deneme ayarı |
| devam, dur | Deneme sayacı |
| cevap a, cevap be, cevap ce, cevap de, cevap e | Yanıt işaretle |
| tara, kes, defter, not, sorular | Çalışma araçları |
| tekrar, yanlış, tamam | Soru durumu |
| yakın, uzak, odak, gece | Görünüm |
| sayfa on, fizik, kimya, biyoloji, matematik, türkçe | Sayfa / ders |
| kopya, sil, simge, kapat, sus | Seçim / pencere / mikrofon |

**Ctrl+K** komutları yazarak kullanır. **Ctrl+Z** geri alır; **Ctrl+Y / Ctrl+Shift+Z** yineler. **Delete** seçili nesneyi siler; **Ctrl+D** çoğaltır. **F11** tam ekran; **Boşluk+sürükle** taşıma; **Ctrl+tekerlek** yakınlaştırma. Metin kutularında normal yazı düzenleme kısayolları korunur.

## Kayıt, çıktı ve görünüm

Çalışmalar otomatik kaydedilir. Koyu sayfa ve koyu arayüz varsayılandır. **Görünüm** ile parlaklık/kontrast/sıcaklık ve kontrol boyutunu ayarla. **Özgün renkler**, renkli grafiklerin asıl hâlini geçici gösterir.

**PDF dışa aktar** kaynak PDF’yi korur; çizgi ve şekilleri vektör, formül/metin/grafik/görselleri yüksek çözünürlüklü resim olarak ekler. Gece görünümü çıktının renklerini değiştirmez. Kenar notları, defter kartları ve deneme verileri PDF çıktısına gömülmez.

**.yks yedeği** bir PDF’yi çizimleri, notları, soru ve deneme verileriyle saklar. Ortak defter için Defter sekmesindeki **Yedek** düğmesini kullan: **.yksdefter** ayrı tutulur ve kaynak PDF kitaplarını içermez. Kitapları da korumak için `.yks` yedeklerini ayrıca al. Veriler normal Windows kullanımında `%APPDATA%\YKS Atolye` altında yereldir.
