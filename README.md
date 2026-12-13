# YKS Atölye

**Türkçe, yerel PDF çalışma masası ve Markdown defteri.** PDF kitabını aç, fareyle üzerinde çalış, işaretlerini tekrar için sakla ve notlarını kendi klasöründe tut.

[3.9.2 beta 1 · PDF, notlar ve günlük hedefler](../../releases/tag/v3.9.2-beta.1) · [Windows x64 kararlı sürümünü indir](../../releases/latest) · [Katkı rehberi](CONTRIBUTING.md) · [Örnek soru paketi](examples/soru-paketi.json)

![YKS Atölye’de PDF çalışma masası ve kaynak gösteren yerel belge asistanı](docs/assets/github-onizleme.png)

![YKS Atölye stüdyo bannerı](public/stitch/banner.jpg)

## Stüdyo çalışma alanı

Uygulama Stitch çalışma masasıyla açılır. PDF kütüphanesi yerel belgeleri gösterir. Günlük hedefler defterdeki görevleri okur ve tamamlanma durumunu notla birlikte kaydeder. PDF ekranı gerçek kalem katmanını, Pomodoro gerçek sayacı kullanır. Sayfa düzenleyici eklenen PDF’lerden yeni bir dosya çıkarır ve özgünleri değiştirmez.

PDF ekranında küçük resimlerden sayfa seç, yer imi ekle veya yalnızca çizim bulunan sayfaları göster. Sağda not alırken boşluktan sonra `/` yazarak komutları aç. Alıntı Kırp ile kaydettiğin kesitin bağlantısı doğrudan kaynak bölgeye döner.

**Günlük hedefler** ekranı tamamlanan PDF sayfalarını, bugün oluşturulan notları ve günlük odak süresini gösterir. Her tamamlanan sayfa 2, işaretli görev 5, metin notu 3 ve kaydedilmiş çalışma dakikası 1 XP kazandırır. Her 100 XP bir seviyedir. Görev tekrar açıldığında puanı düşer. Molalar sayılmaz. Puanları Ayarlar üzerinden gizleyebilirsin.

![Görev listesi ve çalışma süresi](docs/assets/gunluk-hedefler-392.png)

**Test kapsamı** ve bilinen sınırlar [sürüm notlarında](docs/3.9.2-beta.md).

## Çalışma masası ve bağlı kesitler

Pencere başlığındaki **Menü** ile ekranlar arasında geçiş yap. PDF açıkken **Kesiti nota al** komutunu seçip bir bölge çiz. Notun içine `- [ ] Yeniden çöz` yaz. Çalışma masasındaki görev başlığı seni aynı kesite geri götürür. Çalışma masası gün planını, tekrar kuyruğunu, son PDF’leri ve not görevlerini gösterir.

![Çalışma masasında sol menü, kaynaklar ve bağlı görevler](docs/assets/calisma-masasi-37.png)

**Kes** aracıyla aldığın yeni PDF kesitleri sayfa içindeki konumu saklar. Kesit görseline veya o nottaki açık göreve tıkla. PDF ilgili konuma kayar ve kesit çerçevelenir.

![Not bağlantısıyla açılan PDF kesitinin çerçevesi](docs/assets/pdf-kesit-baglantisi.png)

## Kalem ve çalışma masası

Kalem varsayılan olarak serbest çizim yapar. Şekil yardımı, yumuşatma ve el yazısı önerileri isteğe bağlıdır. El yazısı önerisi üst çubukta görünür. **Yazımı yumuşat** kendi çizgini kullanır. **Metne dönüştür** ve **Formüle dönüştür** seçtiğin okumayı sayfaya yerleştirir. Bu işlemleri Ctrl+Z ile geri alabilirsin.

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

1. [Windows sürümünden](../../releases/latest) `yks-atolye.exe` dosyasını indir. Paket taşınabilirdir. İndirmenin SHA‑256 özetini sürümdeki `SHA256SUMS.txt` dosyasında bulabilirsin.
2. **PDF aç** ile kendi belgeni aç. Kalem, silgi, fosforlu kalem, serbest ve otomatik şekil çizimi, Ctrl+Z ve Ctrl+Y model kurulmadan çalışır.
3. **YKS → Soru** bölümünde kitap veya sayfa aralığını tara. PDF üzerinde çalışırken sorulara ilerle, A–E cevaplarını takip et ve yanlışları tekrar kuyruğuna ekle.
4. **Deneme** bölümünde süre, optik form, cevap anahtarı ve net hesabını kullan. Öğrenme görünümünde haftalık planını ve konu ilerlemeni izle.

Atölye özgün PDF’yi olduğu gibi saklar. Çizimler ve çalışma verileri ayrı tutulur. PDF dışa aktarma yeni dosya oluşturur ve var olan çıktı yolunun üzerine yazmaz.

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
