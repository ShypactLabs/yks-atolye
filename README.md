# Yaprak

PDF, not ve görevlerini aynı pencerede düzenleyebileceğin yerel Windows uygulaması. Önceki adı YKS Atölye olan uygulama eski kitaplık dizinini kullanır.

[Windows x64 · Yaprak 4 beta 4](../../releases/tag/v4.0.0-beta.4) · [Katkı rehberi](CONTRIBUTING.md)

![Yaprak 4 üzerinde enzim grafiği, PDF ve ortak not](docs/assets/yaprak-4.png)

## Geniş okuma alanı

PDF açıldığında yan paneller kapalıdır. **Sayfalar** ile arama ve küçük resimlere, **Diğer araçlar** ile kâğıt, dışa aktarma, şekil ve kalem ayarlarına ulaşabilirsin. **F6** odak görünümüne geçer. Tekrar F6 veya Esc ile çık. **Ctrl+0** sayfayı genişliğe, **Ctrl+9** pencereye sığdırır.

## İlk kullanım

1. **Belgeler** üzerinden PDF aç. Kalemle yaz veya **Metin** aracını seçip metni sayfaya yerleştir. El yazısı otomatik olarak bir formüle çevrilmez.
2. **Ctrl+Z** son çizimi geri alır, **Ctrl+Y** yineler. Şekil açılır listesinden çizgi, ok, üçgen, elips veya dörtgen seçebilirsin.
3. **Defter** kayıtlı notlarını açar. PDF üstündeki defter simgesiyle **Ortak not** ve **Sayfa notu** arasında geçiş yapabilirsin. PDF içinden oluşturduğun görev seni kaynağına geri götürür. Görevler ekranından eklenen bağımsız işler açık belgeye bağlanmaz. **Görevler** içinde notlardaki `- [ ]` satırlarını takip edebilirsin.
4. **Ctrl+S** ile çalışmanı kaydet. Kayıt beklerken pencereyi kapatırsan kaydetme, vazgeçme ve iptal seçenekleri çıkar. PDF içe aktarma, ayarlar ve hedef tercihleri ayrı tutulur. Markdown klasörü eşitlemesi elle başlatılır.
5. **Pomodoro** ekranında süreyi ayarla. Yağmur ve kuş sesleri çevrimdışı çalışır. Başlangıçta ses kapalıdır.

6. **Menü → Sayfa düzenleyici** içinde sayfaları taşı, döndür ve **Seçimi PDF yap** ile seçtiklerini yeni dosyaya aktar. **Birleştir ve Kaydet** tüm sayfaları içerir.

## Boş kâğıtta çalışma

**Ctrl+N** ile PDF seçmeden defter aç. Düz, çizgili, kareli, noktalı veya izometrik zemin seç. A4, yatay A4, A5 ve kare boyutları var. **Kâğıt** yalnızca açık sayfanın desenini değiştirir. **+ Sayfa** belgenin sonuna ekler. **Ctrl+S** ile çalışmayı sakla. Desenleri de içeren bir kopya için **PDF dışa aktar** seçeneğini kullan.

**F8** sesli komutları açıp kapatır. “Sil” silgiyi seçer. Çizgi için “düz çizgi” de. Kısa sözcükler karışabildiğinden seçilen aracı kontrol et.

### Geliştirici testleri

Windows üzerinde derlemeden sonra Pillow ile `python tests/scan-fixture.py "$env:TEMP\leaf-240.pdf"` çalıştırıp `node tests/field.cjs` ile defter, ekran boyutları, sayfa geçişi ve ilk OCR eşleşmesini sına. `node tests/devices.cjs --hardware` mikrofon giriş seviyesini ölçer. Sanal giriş için LEAF_WAV değişkenine “silgi, kalem” komutlarını içeren WAV yolunu verip aynı testi --hardware olmadan çalıştır.

Windows paketi dijital olarak imzalanmamıştır. İndirme özetini sürümdeki `Yaprak.exe.sha256` dosyasında bulabilirsin. `npm run test:reader` geçici bir profilde PDF ve kayıt akışını sınar.

## Önceki sürümlerin özellikleri ve görselleri

Aşağıdaki görseller önceki sürümlere aittir. Menü konumları ve çalışma ekranı 4. sürümde değişti.

## Çalışma masası ve bağlı kesitler

Pencere başlığındaki sekmelerle ekranlar arasında geçiş yap. PDF açıkken **Kesiti nota al** komutunu seçip bir bölge çiz. Notun içine `- [ ] Yeniden çöz` yaz. Çalışma masasındaki görev başlığı seni aynı kesite geri götürür. Çalışma masası gün planını, tekrar kuyruğunu, son PDF’leri ve not görevlerini gösterir.

![Çalışma masasında sol menü, kaynaklar ve bağlı görevler](docs/assets/calisma-masasi-37.png)

**Kes** aracıyla aldığın yeni PDF kesitleri sayfa içindeki konumu saklar. Kesit görseline veya o nottaki açık göreve tıkla. PDF ilgili konuma kayar ve kesit çerçevelenir.

![Not bağlantısıyla açılan PDF kesitinin çerçevesi](docs/assets/pdf-kesit-baglantisi.png)

## Kalem ve çalışma masası

Kalem çizgilerini olduğu gibi saklar. Yazı, formül veya şekil yerleştirmek için ilgili aracı seç. Ctrl+Z ile geri alabilirsin.

Defterde `- [ ] Tekrar çöz` gibi görevler **Not görevleri** bölümünde görünür. Görevi defterden tamamladığında Markdown metni de güncellenir. Görevin yanındaki başlık ilgili notu açar.

![Yeşil gece temasında PDF çalışma masası ve Markdown görevleri](docs/assets/pdf-not-gorev.png)

## PDF’ten deftere

| Belge asistanı                                                                                                                                                                  | Anlamla arama                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ![Hücre fizyolojisi PDF’inde yerel modelin yanıtı ve sayfa-paragraf kaynak düğmeleri](docs/assets/belge-asistani.png)                                                           | ![Enerji dönüşümü sorgusunun belge içindeki ilgili metin bölümleri](docs/assets/anlamla-arama.png)                                                     |
| **Belgeye sor** yanıtı ilgili metin parçalarından üretir. Her yanıta bağlı **s.** düğmesi PDF sayfasını açar. **§** numarası Atölye’nin o sayfada çıkardığı paragrafı gösterir. | **Anlamla ara** sonuçları anlam benzerliğine göre sıralar. **Taranmış sayfaları da oku** ile yalnızca görsel içeren sayfalarda yerel OCR çalıştırılır. |

| Markdown defteri                                                                                                                                                                                             | Konuşmadan nota                                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ![PDF yanında bağlı Markdown klasörü, denklemin önizlemesi ve notlar](docs/assets/defter-markdown.png)                                                                                                       | ![Türkçe ses dosyasından oluşturulan, düzenlenebilir çalışma notu](docs/assets/ses-notu.png)                                                               |
| **Defter → Yerel dosyalar → Markdown klasörü** ile kendi klasörünü bağla. Üst klasördeki `.md` dosyalarını başka bir editörde de düzenleyebilirsin. İki tarafta düzenlenen bir notun iki sürümü de saklanır. | **Sesi yazıya çevir** Türkçe ses kayıtlarından düzenlenebilir not oluşturur. Dosyalar en fazla 10 dakika ve 50 MB olabilir. Kayıtlar yerel olarak işlenir. |

## Başlangıç

Yaprak özgün PDF’yi olduğu gibi saklar. Çizimler ve çalışma verileri ayrı tutulur. PDF dışa aktarma yeni dosya oluşturur ve var olan çıktı yolunun üzerine yazmaz.

## Yerel modeller

Temel kullanım, çizim, OCR, notlar, Markdown eşitleme ve Türkçe ses dosyası transkripsiyonu modelleri ayrıca kurmadan çalışır. Belgeye soru sormak, anlamla aramak veya görüntülü soru asistanını kullanmak için [Windows Ollama’yı](https://ollama.com/download/windows) başlat ve istediğin özellik için ilgili modeli indir.

```powershell
ollama pull qwen2.5:3b                # Metinden kaynaklı belge yanıtı
ollama pull paraphrase-multilingual   # Anlamla arama
ollama pull qwen3-vl:4b               # Görüntülü soru asistanı ve isteğe bağlı el yazısı okuma
```

İlk semantik arama belgeyi dizinler. Sonraki aramalarda sayfa vektörleri bilgisayarındaki dizinden alınır. Uygulama yerel belge asistanına yalnızca ilgili parçaları gönderir. OCR ve model yorumları hata içerebilir. Yanıtı kontrol ederken sayfa ve paragraf kaynaklarını kullan. [Ollama anlamsal model bilgisi](https://ollama.com/library/paraphrase-multilingual)

Markdown eşitleme seçilen klasördeki metin notlarını yazar. Görseller, tekrar geçmişi ve notların yapılandırılmış çalışma verileri için JSON ve şifreli defter yedeğini kullan. Eşitleme dosyaları şifrelenmemiş düz metindir.

## İçerik ve katkı

**Bugün → Soru paketi** ile [JSON örneğini](examples/soru-paketi.json) temel alan özgün TYT, AYT veya İngilizce YDT içeriğini ekle. Her soru beş şık ve bir doğru cevap içerir. Atölye çözüm boşlukları, cevap anahtarı ve açıklama sayfalarını PDF olarak üretir. Projede paylaşılan içerikleri kullanmadan önce [katkı rehberindeki](CONTRIBUTING.md) içerik koşullarına bak.

Windows ve Node.js 24 ile kaynaktan çalışma:

```powershell
npm ci
npm test
npm run build
npm start
npm run package
```

`npm run test:local` PDF koruması, OCR ve not eşitlemesini sınar. Yerel modeller kuruluysa `npm run test:local -- --rag` komutu model kaynaklarını ve anlam aramasını da sınar. `YKS_AUDIO_FIXTURE` ortam değişkenine Türkçe bir WAV dosyası vererek ses akışını çalıştırabilirsin.

## Lisans

Atölye’nin kodu ve özgün örnekleri [PolyForm Noncommercial 1.0.0](LICENSE) koşulları altında ticari olmayan kullanıma, değişikliğe ve dağıtıma açıktır. [Geliştirici atfı](NOTICE) ve lisans metni kopyalarla birlikte korunur. Bağımlılık lisansları [üçüncü taraf bildirimlerinde](resources/SOURCES.md) bulunur. Atölye bağımsız bir öğrenci çalışma aracıdır.
