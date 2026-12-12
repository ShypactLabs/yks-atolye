# YKS Atölye 3.2 · Yerel soru asistanı

PDF aç, soru kutusunu seç ve **Soru asistanı** düğmesine tıkla. Tarama soru bulmadıysa aynı düğmeye tıklayıp PDF üzerinde soruyu ve şıkları çevrele. Yanlış bölge seçildiyse **Alanı yeniden seç** ile düzelt.

- **İpucu** ilk çözüm hamlesine odaklanır.
- **Adım adım çöz** modelin okuduğu veriye göre çözüm önerir.
- **Soruyu oku** modelin görselden çıkardığı metni gösterir.
- **Çözümümü kontrol et** yazdığın kısa çözüm notunu aynı görselle birlikte değerlendirir.
- Model yalnız x içeren basit bir denklem çıkardığında, **Denklem kontrolü** Atölye'nin yerel hesaplayıcısıyla o denklemi ayrı çözer. Önce transkripsiyonu kontrol et.
- **Deftere al** seçilen bölgeyi ve cevabı yerel deftere ekler. Model doğrudan optiği değiştirmez. Sınav disiplini açıkken panel kapalıdır.

Atölye yalnızca seçili kesiti Windows'taki yerel Ollama adresine verir. Modelde görsel okuma ve çözme hataları olabilir. Yanıtı PDF ve cevap anahtarıyla kontrol et. Motor çalışmıyorsa panelde **Ollama’yı başlat** seçeneği var. Model eksikse Ollama'yı kur ve `ollama pull qwen3-vl:4b` komutunu çalıştır. Model EXE içine gömülü değildir. İlk çağrı yükleme nedeniyle daha uzun sürebilir. Yüklü Qwen3‑VL 2B, 4B ve 8B modelleri listelenir. Şu anki uygulama için 4B doğrulandı.

## İncelenen kaynaklar

- [Ollama görsel girdileri](https://docs.ollama.com/capabilities/vision) ve [sohbet API’si](https://docs.ollama.com/api/chat). Mevcut kurulumdaki yerel HTTP entegrasyonu ve yapılandırılmış yanıt için seçildi.
- [Qwen3-VL kaynak deposu](https://github.com/QwenLM/Qwen3-VL) ve [Ollama model seçenekleri](https://ollama.com/library/qwen3-vl). Değerlendirilen görsel model ailesi.
- [llama.cpp çok kipli desteği](https://github.com/ggml-org/llama.cpp/blob/master/docs/multimodal.md). Ayrı yürütücü ve model ayarı gerektiren alternatif. Bu sürümün istemcisi Ollama API’sini kullanıyor.
