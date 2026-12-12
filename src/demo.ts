import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb } from "pdf-lib";

type Example = {
  exam: string;
  level: string;
  title: string;
  context: string;
  question: string;
  options: [string, string, string, string, string];
  answer: "A" | "B" | "C" | "D" | "E";
  explanation: string;
};

const examples: Example[] = [
  {
    exam: "TYT · Matematik",
    level: "Başlangıç",
    title: "Kütüphane atölyesi",
    context:
      "Bir kütüphane 80 kişilik salonunun %15’ini misafirlere ayırıyor. Kalan koltuklar öğrencilere dörder kişilik gruplar hâlinde veriliyor. Her grup için dört koltuk ayrılıyor.",
    question: "Bütün öğrenci koltukları kullanılırsa kaç grup salona alınır?",
    options: ["12", "15", "16", "17", "20"],
    answer: "D",
    explanation:
      "80’in %15’i 12’dir. Geriye 68 koltuk kalır. 68 ÷ 4 = 17 grup.",
  },
  {
    exam: "TYT · Türkçe",
    level: "Orta",
    title: "Bir sözcüğün izi",
    context:
      "Müzede aynı nesneye üç farklı etiket yazdık. İlk etiket ne olduğunu söylüyordu. İkincisi geçmişte kimin kullandığını, üçüncüsü de o nesneyle hangi işin yapılamayacağını anlatıyordu. Ziyaretçiler en çok son etiketin önünde durmuştu.",
    question:
      "Bu parçadan hareketle ziyaretçilerin ilgisini en çok ne çekmiştir?",
    options: [
      "Nesnenin üretim tarihi",
      "Nesnenin işlev sınırlarını gösteren bilgi",
      "Eski sahibinin hayatı",
      "Nesnenin müzedeki yeri",
      "Diğer nesnelerle benzerliği",
    ],
    answer: "B",
    explanation:
      "Son etiket nesnenin hangi işi yapamadığına odaklanır. Bu, işlevinin sınırını gösterir.",
  },
  {
    exam: "AYT · Fizik",
    level: "Orta",
    title: "Fırının iki ısıtıcısı",
    context:
      "Bir laboratuvarda özdeş iki direnç aynı ideal gerilim kaynağına önce seri, sonra paralel bağlanıyor. Her düzenek aynı süre çalıştırılıyor. Dirençlerin sıcaklıkla değişimi ihmal ediliyor.",
    question:
      "Paralel düzende açığa çıkan toplam enerjinin seri düzendeki toplam enerjiye oranı kaçtır?",
    options: ["1/4", "1/2", "1", "2", "4"],
    answer: "E",
    explanation:
      "Eşdeğer dirençler 2R ve R/2’dir. Gerilim ve süre sabit olduğundan enerji dirençle ters orantılıdır. Oran 4 olur.",
  },
  {
    exam: "AYT · Matematik",
    level: "İleri",
    title: "Dolapların yerleşimi",
    context:
      "Yan yana altı dolaptan üçü seçilecektir. En soldaki iki dolap aynı anda seçilemez. En sağdaki dolap seçilirse onun hemen solundaki dolap da seçilmelidir.",
    question: "Bu kurallarla kaç farklı üçlü oluşturulabilir?",
    options: ["8", "10", "11", "12", "14"],
    answer: "C",
    explanation:
      "Sağdaki dolap yoksa ilk beşten 10 üçlü vardır. İlk ikisini birlikte içeren 3 üçlüyü çıkarınca 7 kalır. Sağdaki dolap varsa beşinci ve altıncı sabittir. Üçüncü dolap için 4 seçenek vardır. Toplam 11.",
  },
  {
    exam: "AYT · Coğrafya",
    level: "İleri",
    title: "Kuraklık verisi",
    context:
      "Bir bölgede iki kent aynı yıllık yağış ortalamasına sahiptir. K kentinde yağış yıl boyunca düzenli, L kentinde ağırlıkla kış aylarındadır. Yaz sıcaklığı ve tarımsal ürün deseni iki kentte benzerdir.",
    question:
      "Yalnız bu bilgilere göre yazın sulama ihtiyacı için hangi çıkarım daha sağlamdır?",
    options: [
      "İki kentte her yıl eşittir.",
      "L kentinde daha yüksek olabilir.",
      "K kentinde kesinlikle yüksektir.",
      "L kentinde yazın hiç sulama gerekmez.",
      "Sulama miktarı yalnız yıllık yağışa bağlıdır.",
    ],
    answer: "B",
    explanation:
      "Yıllık toplam aynı olsa da yağışın mevsime dağılımı farklıdır. L’de yaz yağışı daha az olduğu için yaz sulama ihtiyacı artabilir.",
  },
  {
    exam: "YDT · English",
    level: "Orta",
    title: "The repair café",
    context:
      "A town library set up a repair café where volunteers help visitors fix household items. At first most visitors brought broken lamps. After the library started offering simple tool demonstrations, people began coming even when they had nothing to repair.",
    question: "Which conclusion is best supported by the passage?",
    options: [
      "The library stopped accepting broken lamps.",
      "Volunteers replaced all damaged items.",
      "Tool demonstrations discouraged newcomers.",
      "The café became a place to learn practical skills.",
      "Visitors were asked to buy tools before attending.",
    ],
    answer: "D",
    explanation:
      "People attended the demonstrations even without an item to repair, suggesting that learning itself became a reason to visit.",
  },
];

export function readQuestionPack(input: string) {
  const pack: unknown = JSON.parse(input);
  if (
    !pack ||
    typeof pack !== "object" ||
    !("version" in pack) ||
    pack.version !== 1 ||
    !("questions" in pack) ||
    !Array.isArray(pack.questions) ||
    !pack.questions.length ||
    pack.questions.length > 100
  )
    throw new Error("Soru paketi sürüm 1 olmalı ve 1–100 soru içermeli.");
  const validText = (value: unknown, max: number) =>
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= max &&
    !/[\r\n\t]/.test(value);
  return pack.questions.map((entry: unknown, i): Example => {
    const q = entry as Partial<Example> | null;
    if (
      !q ||
      !validText(q.exam, 40) ||
      !validText(q.level, 20) ||
      !validText(q.title, 48) ||
      !validText(q.context, 520) ||
      !validText(q.question, 180) ||
      !validText(q.explanation, 260) ||
      !Array.isArray(q.options) ||
      q.options.length !== 5 ||
      !q.options.every((option) => validText(option, 95)) ||
      typeof q.answer !== "string" ||
      !/^[A-E]$/.test(q.answer)
    )
      throw new Error(
        `${i + 1}. sorunun alanlarını örnek paketle karşılaştır.`,
      );
    return q as Example;
  });
}

export async function demoPdf(questions = examples) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const response = await fetch(
    import.meta.env.BASE_URL + "fonts/AtkinsonHyperlegible-Regular.ttf",
  );
  if (!response.ok) throw new Error("Örnek PDF yazı tipi yüklenemedi.");
  const font = await pdf.embedFont(await response.arrayBuffer(), {
    subset: true,
  });
  const ink = rgb(0.12, 0.16, 0.24);
  const accent = rgb(0.28, 0.22, 0.55);
  const rule = rgb(0.83, 0.85, 0.91);
  for (const [i, q] of questions.entries()) {
    const page = pdf.addPage([595, 842]);
    const text = (
      content: string,
      x: number,
      y: number,
      size: number,
      color = ink,
    ) =>
      page.drawText(content, {
        x,
        y,
        size,
        font,
        color,
        maxWidth: 495 - (x - 50),
        lineHeight: size * 1.45,
      });
    text("YKS ATÖLYE · ÖZGÜN SORULAR", 50, 790, 13, accent);
    text(q.exam + "  ·  " + q.level, 50, 753, 16);
    text(q.title, 50, 718, 24);
    text(`${i + 1}. ${q.context}`, 50, 663, 15);
    text(q.question, 76, 528, 15);
    q.options.forEach((option, n) =>
      text(`${"ABCDE"[n]}) ${option}`, 76, 480 - n * 29, 14),
    );
    text("Çözüm alanı", 50, 284, 11, accent);
    for (let y = 255; y > 80; y -= 28)
      page.drawLine({
        start: { x: 50, y },
        end: { x: 545, y },
        thickness: 0.6,
        color: rule,
      });
  }
  let key = pdf.addPage([595, 842]);
  const heading = () =>
    key.drawText("Cevap anahtarı ve kısa çözümler", {
      x: 50,
      y: 780,
      size: 24,
      color: accent,
      font,
    });
  for (const [i, q] of questions.entries()) {
    if (i % 6 === 0) {
      if (i) key = pdf.addPage([595, 842]);
      heading();
    }
    const y = 720 - (i % 6) * 105;
    key.drawText(`${i + 1} · ${q.answer}  ${q.title}`, {
      x: 50,
      y,
      size: 16,
      font,
      color: accent,
    });
    key.drawText(q.explanation, {
      x: 50,
      y: y - 26,
      size: 13,
      font,
      color: ink,
      maxWidth: 495,
      lineHeight: 19,
    });
  }
  return pdf.save();
}
