# YKS Atölye

PDF soru bankalarıyla çalışmak için Türkçe, Windows odaklı bir masaüstü uygulaması. Kendi kitabını aç, PDF üzerinde fareyle çöz, şıklarını işaretle ve yanlışlarını tekrar kuyruğuna taşı.

[Windows sürümünü indir](../../releases/latest) · [Katkı rehberi](CONTRIBUTING.md) · [Örnek soru paketi](examples/soru-paketi.json)

![Atölye’de özgün bir matematik sorusu ve PDF çalışma alanı](docs/assets/pdf-calisma.png)

## Başlangıç

1. Windows x64 sürümünün `yks-atolye.exe` dosyasını indirip aç.
2. **PDF aç** ile bir soru bankası seç veya **Bugün → Özgün örnek PDF’yi aç** ile dene. Örnekler başlangıçtan ileriye doğru özgün TYT, AYT ve İngilizce YDT soruları içerir.
3. **YKS → Soru → Kitap veya sayfa aralığı tara** ile bir bölümü veya kitabın tamamını sırayla tara. Taranmış sayfalar atlanır. İşlemi durdurup daha sonra aynı aralıkla sürdürebilirsin.
4. **Soru asistanı** ile bir soru seç. Yerel Ollama ve Qwen3‑VL modeli kuruluysa ipucu, adım adım çözüm veya çözüm kontrolü iste. Yanıt dili varsayılan olarak Türkçedir ve İngilizce seçilebilir.

Kalem, silgi, vurgulayıcı, şekiller, geri alma, optik form, cevap anahtarıyla net hesabı, defter, günlük tekrar ve haftalık plan model olmadan çalışır. Deneme disiplini açıkken çözüm yardımı devre dışıdır. Öğrenme ekranı Markdown ve JSON çalışma raporu üretir. Raporu inceleyip paylaşacağın kişiyi veya hizmeti sen seçersin.

## Kendi içeriklerini ekle

[Örnek JSON paketini](examples/soru-paketi.json) kopyala ve sorularını yaz. **Bugün → Soru paketi** ile içe aktar. Her soru beş şık ve bir doğru cevap içerir. Atölye her soru için çözüm alanı, paketin sonunda da cevap anahtarı ve kısa açıklamalar oluşturur. İçe aktarılan pakete normal PDF gibi çizim ve not eklenebilir.

Örnekler bu proje için yazılmıştır. PDF’leri ve soru paketlerini paylaşırken yalnız paylaşma hakkına sahip olduğun içeriği kullan.

## Yerel yapay zekâ

Model kurulumu isteğe bağlıdır. [Ollama’yı kur](https://ollama.com/download/windows) ve `ollama pull qwen3-vl:4b` ile modeli indir. Atölye, seçilen kesiti bilgisayarındaki Ollama sunucusuna gönderir. Dosyaların tamamı yerel modelin isteklerine eklenmez. İlk model yanıtı yükleme nedeniyle daha uzun sürebilir. OCR sonuçları soru adayıdır ve modelin cevabı değişebilir. Yanıtı cevap anahtarıyla karşılaştır.

## Kaynaktan çalıştır

Windows, Node.js 24 ve npm ile:

```powershell
npm ci
npm test
npm run build
npm start
npm run package
```

Yalnız model dosyalarını yeniden indirmek gerektiğinde Python 3 ile `npm run models` çalıştırılabilir. Qwen modeli bu indirmeye dahil değildir.

## Lisans

Atölye’nin kendi kodu ve özgün örnekleri, [PolyForm Noncommercial 1.0.0](LICENSE) koşulları altında ticari olmayan kullanıma, değişikliğe ve dağıtıma açıktır. Telif bildirimi ve lisans metni kopyalarla birlikte korunur. Bağımlılıkların ayrı lisansları [üçüncü taraf bildirimlerinde](resources/SOURCES.md) ve [lisans klasöründe](resources/licenses) bulunur.

Atölye bağımsız bir öğrenci çalışma aracıdır. Resmî ÖSYM ürünü değildir.

### Canlı çizim ve seçim

Kalemle çizdiğin belirgin geometrik şekil, fareyi bırakmadan önce önizlenir. Şekil yardımını **YKS → Araç** sekmesinden açıp kapatabilirsin. Ctrl+Z işlemi geri alır ve **Seç → Özgün** tanınan çizimin ham noktalarını geri getirir.

Açık PDF’de **Ctrl+A** o sayfayı ve çizimlerini seçer. **Ctrl+C** sayfanın kopyalanabilir metnini alır. Metin girişlerinde bu kısayollar yazı alanıyla sınırlı kalır. El yazısı ayarı yaygın Türkçe ders sözcüklerini formüllerden ayırır. Seçilen yerel görsel model çalışıyorsa belirsiz bir sözcük için ayrıca öneri üretebilir.

Geliştirici atfı [NOTICE](NOTICE) dosyasında bulunur.

## 3.4 · Yerel çalışma masası

- Sayfa üstündeki sade sayı dizgisi kalemin rengini izler. Görünen artı işaretleri korunur. Emin olunmayan bir okuma, özgün çizimin üzerine kendiliğinden yazılmaz.
- Defterde Markdown ve JSON çıktı, parola ile şifrelenmiş yedek, `[[Not başlığı]]` ile çift yönlü not bağlantıları, formül ve kod önizlemesi, tetikleyici kuralları ve `{{yanıt}}` gizleme bulunur. Şifreli yedek ayrı bir dosyadır. Defterin yerel çalışma kopyası JSON olarak saklanır.
- PDF aramada **Taranmış sayfaları da oku** seçeneği yerel OCR’ı kullanır. PDF sayfa numarası ve uygulamanın oluşturduğu bölüm numarası ile metni gösterir. **Belgeye sor** seçeneği isteğe bağlı yerel modele yalnız ilgili metin parçalarını verir.
- **YKS → Araç → İşaretleme katmanları** altında ilk geçiş, tekrar 1 ve tekrar 2 arasında seç. Tekrar ve yanlış işaretli sayfaları yeni bir PDF olarak çıkar. **Alt+Sol/Sağ** ile belge içi sayfa geçmişinde ilerle. PDF dışa aktarımı yeni dosya oluşturur.

Belgeye sor yanıtı, kaynak başvurusu gösterse bile metni yanlış yorumlayabilir. Bölüm numarası arama sırasında oluşturulan metin bloklarını gösterir.
