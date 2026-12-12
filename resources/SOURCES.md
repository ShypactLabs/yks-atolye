# Araştırma ve açık kaynak

## 2.0 ek bileşenleri

| Bileşen | Kaynak | Lisans | Kullanım |
| --- | --- | --- | --- |
| MathJax | https://github.com/mathjax/MathJax-src | Apache-2.0 | Yerel TeX/AMS/mhchem formül dizgisi |
| mathjs | https://github.com/josdejong/mathjs | Apache-2.0 | Fonksiyon grafikleri |
| Vosk / vosk-browser | https://github.com/alphacep/vosk-api · https://github.com/ccoreilly/vosk-browser | Apache-2.0 | Çevrimdışı Türkçe sesli komut |
| Türkçe Vosk küçük model | https://alphacephei.com/vosk/models | Apache-2.0 | small-tr-0.3 |
| Tesseract.js / tessdata_fast | https://github.com/naptha/tesseract.js · https://github.com/tesseract-ocr/tessdata_fast | Apache-2.0 | Türkçe/İngilizce yerel OCR |
| ONNX Runtime Web | https://github.com/microsoft/onnxruntime | MIT | Tek rakam tanıma |
| MNIST-12 | https://huggingface.co/onnxmodelzoo/mnist-12 | Apache-2.0 | 0–9 sınıflandırması |

Model indirme adresleri ve SHA-256 özetleri `resources/MODELS.json` içindedir. `scripts/download_models.py` ham modelleri indirip Türkçe Vosk arşivini dizin girdileriyle yeniden paketler. Ses AudioWorklet üzerinden yerel işçiye aktarılır. Vite eklentisi vosk-browser'ın gömülü işçisini ayrı dosyaya çıkarır; dağıtılan model için IDBFS kopyasını kaldırıp bellek dosya sistemi kullanır ve tanıyıcı hazır olayını ekler. Bu uyarlamalar uygulama kaynaklarındadır. Lisans kopyaları `resources/licenses` altında dağıtılır.

Formül, OCR, konuşma ve rakam motorları ihtiyaç olduğunda yüklenir. Bu uygulama çevrimiçi bir LLM hizmeti kullanmaz; çok basamaklı el yazısı formül tanıma veya otomatik doğru cevap üretme iddiası yoktur.

11 Aralık 2026 tarihinde resmi repolar ve API belgeleri incelendi.

| Bileşen | Kaynak | Lisans | Kullanım |
| --- | --- | --- | --- |
| PDF.js | https://github.com/mozilla/pdf.js | Apache-2.0 | PDF ayrıştırma, sayfa önizleme, metin araması ve viewport koordinat dönüşümü |
| perfect-freehand | https://github.com/steveruizok/perfect-freehand | MIT | Serbest çizgiyi yumuşatılmış, doldurulabilir çizgi konturuna dönüştürme |
| pdf-lib | https://github.com/Hopding/pdf-lib | MIT | PDF üzerine vektör çizim ekleme ve örnek PDF oluşturma |
| Electron | https://github.com/electron/electron | MIT | Yerel dosya diyalogları ve masaüstü penceresi |
| React | https://github.com/facebook/react | MIT | Arayüz |
| Lucide | https://github.com/lucide-icons/lucide | ISC | Arayüz simgeleri |

perfect-freehand reposu kullanıcının isteğiyle `references/perfect-freehand` klasörüne shallow clone olarak indirildi. İncelenen commit: `176e00f2399f4969e1b0965c5921d96a3e50ce9f`. Uygulama motoru npm paketini kullanır; indirilen repo referans kaynağı olarak saklanır. Upstream kodu değiştirilmedi.

Repo temelinin üzerine burada geliştirilenler: PDF üzerinde üç katmanlı canvas; sabit kalınlık ve fare hızıyla kalınlık seçenekleri; coalesced pointer olayları; alt piksel kayıt; zoom bağımsız koordinatlar; grouped eraser history; sağ tuşla silme; Shift ile geometri sabitleme; tembel önizlemeler; ters PDF viewport dönüşümüyle kırpma/döndürme uyumlu vektör çıktı; seri ve atomik dosya kaydı; SHA-256 temelli belge kütüphanesi; düzenlenebilir proje yedeği; sayfa notları/işaretleri; çalışma sayacı; kapanış öncesi kayıt el sıkışması ve gerçek masaüstü testleri.

API başvuruları:

- https://pdf-lib.js.org/docs/api/classes/pdfpage
- https://mozilla.github.io/pdf.js/api/
- https://github.com/steveruizok/perfect-freehand#documentation

Kesin bağımlılık sürümleri `package-lock.json` içinde kilitlidir. Paketlerin lisans dosyaları `node_modules` altında, dağıtılan Electron/Chromium bildirimleri `release/win-unpacked` içinde bulunur. Açık kaynak bildirimleri paketlenmiş uygulamada `resources/SOURCES.md` üzerinden de korunur.

## 2.1 el yazısı ve konuşma

CoMER el yazısı modeli ve ink-on ONNX dışa aktarımı, sabitlenmiş ink-on 2585994ee11fe2ed98065c555c4aae8ee9096209 sürümünden alınmıştır. [Model ve ön işleme kaynağı](https://github.com/kimseungdae/ink-on). ink-on Apache-2.0 lisansı resources/licenses altındadır. Model bildirimi ve URL’ler resources/MODELS.json içindedir.

Türkçe komut sözlüğü Vosk’un dinamik tanıma grafiğini kullanır. [Vosk sözlük uyarlaması](https://alphacephei.com/vosk/adaptation).
