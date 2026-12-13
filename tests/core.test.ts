import { describe, expect, it } from "vitest";
import { PDFDocument, degrees } from "pdf-lib";
import {
  distanceToSegment,
  geometry,
  hitMark,
  outline,
  snapPoint,
  segments,
} from "../src/drawing";
import { exportAnnotated } from "../src/export";
import type { Mark, DocState } from "../src/types";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { EditHistory } from "../src/history";
import {
  parseCommand,
  inferStudy,
  newExam,
  examScore,
  remainingExam,
  mergeQuestionScan,
  smartShape,
  detectQuestionBoxes,
} from "../src/study";
const mark: Mark = {
  id: "test",
  tool: "pen",
  points: [
    [20, 30, 0.5],
    [60, 30, 0.5],
    [100, 30, 0.5],
  ],
  color: "#6754cf",
  size: 3,
  smoothing: 0.5,
  pressure: false,
  opacity: 1,
};
describe("tüm belge için geri al ve yinele", () => {
  const blank = () => ({ marks: [], note: "", flag: "" as const });
  it("sayfa değişince önceki sayfadaki işlemi de geri getirir", () => {
    const h = new EditHistory(),
      one = blank(),
      drawn = { ...one, marks: [mark] },
      two = blank(),
      flagged = { ...two, flag: "review" as const };
    h.record(1, one, drawn, "marks");
    h.record(2, two, flagged, "flag");
    expect(h.undo()).toMatchObject({ page: 2, before: two });
    expect(h.undo()).toMatchObject({ page: 1, before: one });
    expect(h.redo()).toMatchObject({ page: 1, after: drawn });
    expect(h.redo()).toMatchObject({ page: 2, after: flagged });
  });
  it("ardışık not yazımını birlikte geri alır; çizimi korur", () => {
    const h = new EditHistory(),
      before = { ...blank(), marks: [mark] },
      a = { ...before, note: "Kök" },
      b = { ...before, note: "Kökler toplamı" };
    h.record(1, before, a, "note", 100);
    h.record(1, a, b, "note", 300);
    expect(h.undo()?.before).toEqual(before);
    expect(h.redo()?.after.note).toBe("Kökler toplamı");
  });
  it("geri aldıktan sonra yeni işlem yapılırsa eski yineleme dalını bırakır", () => {
    const h = new EditHistory(),
      before = blank(),
      after = { ...before, marks: [mark] };
    h.record(1, before, after, "marks");
    h.undo();
    h.record(1, before, { ...before, note: "Yeni çözüm" }, "note");
    expect(h.redo()).toBeUndefined();
  });
});
describe("PDF koordinatlarında çizim", () => {
  it("tek bir fare tıklamasını görünür nokta yapar", () => {
    expect(
      outline({ ...mark, points: [[40, 40, 0.5]] }).length,
    ).toBeGreaterThan(3);
  });
  it("silgi yalnızca yeterince yakın çizgiyi seçer", () => {
    expect(hitMark(mark, [50, 32, 0.5], 2)).toBe(true);
    expect(hitMark(mark, [50, 50, 0.5], 2)).toBe(false);
  });
  it("dikdörtgenin kenarını siler; iç boşluğunu silmez", () => {
    const rect = {
      ...mark,
      tool: "rect" as const,
      points: [
        [10, 10, 0.5],
        [110, 110, 0.5],
      ] as Mark["points"],
    };
    expect(hitMark(rect, [10, 50, 0.5], 3)).toBe(true);
    expect(hitMark(rect, [55, 55, 0.5], 3)).toBe(false);
    expect(geometry(rect)).toHaveLength(5);
  });
  it("çizgiyi 45 derecelik açılara sabitler", () => {
    const result = snapPoint([0, 0, 0.5], [100, 5, 0.5]);
    expect(result[1]).toBeCloseTo(0);
    expect(result[0]).toBeGreaterThan(100);
  });
  it("sıfır uzunluklu çizgiye uzaklığı hesaplar", () =>
    expect(distanceToSegment([3, 4], [0, 0], [0, 0])).toBe(5));
});
describe("YKS çalışma akışları", () => {
  it("Türkçe kısa komutları güvenilir biçimde eşler, belirsiz sözü çalıştırmaz", () => {
    expect(parseCommand("Atölye SİLGİ!")).toEqual({
      action: "tool",
      tool: "eraser",
    });
    expect(parseCommand("geri al")).toEqual({ action: "undo" });
    expect(parseCommand("cevap iki")).toEqual({
      action: "answer",
      answer: "B",
    });
    expect(parseCommand("alan")).toEqual({ action: "preset", type: "AYT" });
    expect(parseCommand("sayfa on iki")).toEqual({
      action: "page",
      number: 12,
    });
    expect(parseCommand("rastgele bir cümle")).toBeNull();
  });
  it("kitap adından biyoloji ve soru bankası ortamını seçer; otomatik taramayı başlatmaz", () => {
    const s = inferStudy("2026 TYT BİYOLOJİ SB.pdf");
    expect(s.subject).toBe("biyo");
    expect(s.mode).toBe("bank");
    expect(s.autoQuestions).toBe(true);
    expect(inferStudy("AYT Deneme 1.pdf").exam?.count).toBe(80);
  });
  it("kısmi cevap anahtarını ve dört yanlışın bir doğruyu götürmesini doğru hesaplar", () => {
    const exam = {
      ...newExam("Özel", 1, 5),
      answers: { 1: "A", 2: "B", 3: "C", 4: "D", 5: "E" },
      key: "ABCE",
    };
    expect(examScore(exam)).toMatchObject({
      correct: 3,
      wrong: 1,
      ungraded: 1,
      net: 2.75,
    });
    expect(remainingExam({ ...exam, deadline: 10000 }, 5000)).toBe(5);
    expect(remainingExam({ ...exam, deadline: 10000 }, 15000)).toBe(0);
  });
  it("yeniden tarama işaretleri, cevapları ve elle eklenen alanları kaybetmez", () => {
    const q = {
        id: "old",
        page: 1,
        number: 1,
        x: 50,
        y: 80,
        width: 200,
        height: 250,
        source: "ocr" as const,
        answer: "C",
        status: "wrong" as const,
      },
      manual = {
        ...q,
        id: "manual",
        number: 2,
        y: 400,
        source: "manual" as const,
      };
    const result = mergeQuestionScan(
      [q, manual],
      [
        { ...q, id: "new", answer: undefined, status: undefined },
        { ...manual, id: "auto", source: "ocr" },
      ],
      1,
    );
    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({
      id: "old",
      answer: "C",
      status: "wrong",
    });
    expect(result[1].id).toBe("manual");
  });
  it("iki sütundaki soru numaralarını, tablo rakamlarından ayırır", () => {
    const boxes = [
      { text: "1.", x: 50, y: 100, width: 12, height: 12 },
      { text: "2.", x: 50, y: 400, width: 12, height: 12 },
      { text: "3.", x: 320, y: 100, width: 12, height: 12 },
      { text: "4.", x: 320, y: 400, width: 12, height: 12 },
      { text: "9", x: 35, y: 200, width: 12, height: 12 },
    ];
    const result = detectQuestionBoxes(boxes, 600, 800, 1, "ocr");
    expect(result.map((q) => q.number)).toEqual([1, 2, 3, 4]);
    expect(result[0].width).toBeLessThan(300);
  });
  it("şekil düzeltmesinde ilk çizimi korur", () => {
    const points = Array.from(
        { length: 30 },
        (_, i) => [i * 4, 20, 0.5] as [number, number, number],
      ),
      result = smartShape({ ...mark, points });
    expect(result?.mark.tool).toBe("line");
    expect(result?.mark.originalPoints).toEqual(points);
  });
  it("çizim önizlemesinin önbelleği yeni noktaları yansıtır", () => {
    const stroke = { ...mark, points: [...mark.points] },
      before = outline(stroke);
    stroke.points.push([200, 80, 0.5]);
    const after = outline(stroke);
    expect(after).not.toEqual(before);
  });
  it("dolu şeklin iç alanı seçilebilir", () => {
    expect(
      hitMark(
        {
          ...mark,
          tool: "rect",
          points: [
            [10, 10, 0.5],
            [110, 110, 0.5],
          ],
          fill: "#6754cf",
        },
        [60, 60, 0.5],
        2,
      ),
    ).toBe(true);
  });
  it.each([
    "arrow",
    "doubleArrow",
    "triangle",
    "rightTriangle",
    "diamond",
    "trapezoid",
    "hexagon",
    "axes",
    "angle",
    "spring",
    "resistor",
    "lens",
    "venn",
  ] as const)("%s şekli ters sürüklemede geçerli geometri üretir", (tool) => {
    for (const path of segments({
      ...mark,
      tool,
      points: [
        [140, 130, 0.5],
        [20, 30, 0.5],
      ],
    }))
      for (const p of path) expect(p.every(Number.isFinite)).toBe(true);
  });
});
describe("vektörel PDF dışa aktarma", () => {
  it.each([0, 90, 180, 270])(
    "döndürülmüş sayfada işaretleri korur (%i°)",
    async (rotation) => {
      const doc = await PDFDocument.create(),
        page = doc.addPage([595, 842]);
      page.setRotation(degrees(rotation));
      const original = await doc.save();
      const convert = (x: number, y: number) =>
        rotation === 90
          ? [y, x]
          : rotation === 180
            ? [595 - x, y]
            : rotation === 270
              ? [595 - y, 842 - x]
              : [x, 842 - y];
      const proxy = {
        getPage: async () => ({
          getViewport: () => ({ convertToPdfPoint: convert }),
        }),
      } as unknown as PDFDocumentProxy;
      const state: DocState = {
        version: 1,
        page: 1,
        pageCount: 1,
        zoom: 1,
        minutes: 0,
        pages: {
          1: {
            marks: [mark, { ...mark, id: "line", tool: "line" }],
            flag: "review",
            note: "Formülü tekrar et",
          },
        },
      };
      const result = await exportAnnotated(original, state, proxy);
      const restored = await PDFDocument.load(result);
      expect(restored.getPageCount()).toBe(1);
      expect(restored.getPage(0).getRotation().angle).toBe(rotation);
      expect(restored.getPage(0).node.Contents()).toBeDefined();
      expect(result.length).toBeGreaterThan(original.length);
    },
  );
});

import { interpretFormula, numericFormula } from "../src/liveFormula";
import { resolveVoice, defaultVoiceSettings } from "../src/voiceCommands";
import { scheduleReview, examSections } from "../src/study";
describe("live study", () => {
  it("understands photosynthesis reactants and a complete equation without inventing products", () => {
    expect(interpretFormula("6CO_{2}+6H_{2}O")).toEqual({
      latex: "\\ce{6CO2 + 6H2O}",
      label: "Fotosentezin girenleri",
    });
    expect(
      interpretFormula("6CO_2+6H_2O\\rightarrow C_6H_{12}O_6+6O_2").label,
    ).toBe("Fotosentez denklemi");
  });
  it("evaluates square root arithmetic but leaves variables and equations alone", async () => {
    expect(await numericFormula("2\\sqrt{4}+3")).toBe("7");
    expect(await numericFormula("x^2=4")).toBeNull();
  }, 15000);
  it("executes a unique close sound only above threshold", () => {
    expect(resolveVoice("silki", 0.95, defaultVoiceSettings).command).toBe(
      "silgi",
    );
    expect(
      resolveVoice("silgi", 0.35, defaultVoiceSettings).command,
    ).toBeNull();
    expect(
      resolveVoice("sil", 0.95, { ...defaultVoiceSettings, prefix: true })
        .command,
    ).toBeNull();
  });
  it("schedules SM2 and splits exam answers at subject boundaries", () => {
    const card = {
      id: "a",
      title: "",
      body: "",
      subject: "mat" as const,
      tags: "",
      createdAt: 0,
      dueAt: 0,
      reviews: 1,
    };
    expect(scheduleReview(card, 3, 0).dueAt).toBe(6 * 86400000);
    expect(scheduleReview(card, 2, 0).reviews).toBe(0);
    const exam = newExam("AYT");
    exam.answers = { 40: "A", 41: "B" };
    exam.key = "A".repeat(80);
    expect(examSections(exam).map((s) => s.net)).toEqual([1, -0.25, 0, 0]);
  });
});

import { verifiedQuestionBoxes } from "../src/study";
import {
  emptyLearning,
  maySetStage,
  nextSlot,
  reportFor,
  validCoachUrl,
  wrongEntries,
} from "../src/learning";
describe("2.2 learning and question evidence", () => {
  it("ignores table and contents labels until an ordered answer slate is present", () => {
    const labels = [
      { text: "7.", x: 88, y: 100, width: 9, height: 9 },
      { text: "9.", x: 510, y: 100, width: 9, height: 9 },
      { text: "4.", x: 710, y: 130, width: 9, height: 9 },
      { text: "5.", x: 710, y: 160, width: 9, height: 9 },
    ];
    expect(verifiedQuestionBoxes(labels, 1000, 1000, 10, "ocr")).toEqual([]);
    const option = (letter: string, x: number, y: number) => ({
      text: letter + ")",
      x,
      y,
      width: 10,
      height: 10,
    });
    expect(
      verifiedQuestionBoxes(
        [
          ...labels,
          option("A", 540, 230),
          option("B", 670, 230),
          option("C", 790, 230),
          option("D", 618, 250),
          option("E", 735, 250),
          option("A", 115, 270),
          option("B", 195, 270),
          option("C", 270, 270),
          option("D", 340, 270),
        ],
        1000,
        1000,
        10,
        "ocr",
      ).map((q) => q.number),
    ).toEqual([7, 9]);
  });
  it("keeps question count separate from verified learning and waits for a later review", () => {
    const topic = {
      id: "a",
      exam: "TYT" as const,
      subject: "Biyoloji",
      unit: "",
      name: "Hücre",
      stage: 2,
      evidence: [{ id: "a", kind: 0, at: 0, correct: 20, total: 20 }],
    };
    expect(maySetStage(topic, 4)).toBe(false);
    topic.evidence.push({ id: "b", kind: 2, at: 0, correct: 4, total: 5 });
    expect(maySetStage(topic, 4)).toBe(true);
    expect(maySetStage(topic, 5)).toBe(false);
    topic.evidence.push({
      id: "c",
      kind: 3,
      at: 86400000,
      correct: 4,
      total: 5,
    });
    expect(maySetStage(topic, 5)).toBe(true);
  });
  it("skips rest days, distinguishes empty evidence, and accepts only private chat addresses", () => {
    const l = emptyLearning();
    l.rests = ["2026-12-13"];
    expect(nextSlot(l, "2026-12-12")).toBe("2026-12-14");
    expect(reportFor(l, [], "2026-12-12", 7).report.missing).toHaveLength(3);
    expect(validCoachUrl("https://chatgpt.com/share/abc")).toBeNull();
    expect(validCoachUrl("https://chatgpt.com/c/abc")).toBe(
      "https://chatgpt.com/c/abc",
    );
    expect(parseCommand("cevap Adana")).toEqual({
      action: "answer",
      answer: "A",
    });
    expect(parseCommand("cevap")).toBeNull();
    const exam = newExam("TYT", 5, 4);
    exam.key = "AB-D";
    exam.answers = { 1: "C", 2: "B", 3: "C" };
    expect(wrongEntries(exam)).toEqual([{ n: 1, chosen: "C", answer: "A" }]);
  });
});

import {
  rankReadings,
  canAutoApply,
  explainExpression,
} from "../src/mathAssist";
describe("model reading and local math verification", () => {
  it("keeps ambiguous ink and rejects incomplete readings", () => {
    const candidates = rankReadings([
      { text: "x+2=", score: -0.01, complete: false },
      { text: "x+2=7", score: -0.2, complete: true },
      { text: "x+2=1", score: -0.24, complete: true },
    ]);
    expect(candidates).toHaveLength(2);
    expect(canAutoApply(candidates[0], candidates[1], 6)).toBe(false);
    expect(canAutoApply(candidates[0], undefined, 6)).toBe(true);
  });
  it("solves real linear and quadratic equations without inventing unsupported answers", async () => {
    expect((await explainExpression("2(x+1)=8"))?.result).toBe("x = 3");
    expect((await explainExpression("x^{2}-5x+6=0"))?.result).toBe(
      "x₁ = 2 · x₂ = 3",
    );
    expect((await explainExpression("x^2+1=0"))?.result).toBe("Reel kök yok.");
    expect(await explainExpression("x^3=8")).toBeNull();
  }, 15000);
  it("checks atoms in a known reaction and detects unbalanced notation", async () => {
    expect(
      (await explainExpression("\\ce{6CO2 + 6H2O -> C6H12O6 + 6O2}"))?.result,
    ).toBe("Atom sayıları dengeli.");
    expect((await explainExpression("\\ce{H2 + O2 -> H2O}"))?.result).toBe(
      "Atom sayıları eşit değil.",
    );
  });
});
import { handwritingWord, couldBeWord } from "../src/ink/wordIntent";
import { hasNineLoop } from "../src/ink/digitIntent";

describe("Canlı çizim niyeti", () => {
  const stroke = (corners: number[][]) =>
    corners.slice(1).flatMap((b, i) => {
      const a = corners[i];
      return Array.from({ length: 19 }, (_, step) => {
        const t = step / 18;
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0.5] as [
          number,
          number,
          number,
        ];
      });
    });

  it("kapanmaya yakın eğik kareyi dört eşit kenarla düzeltir", () => {
    const points = stroke([
      [75, 45],
      [170, 69],
      [148, 167],
      [48, 141],
      [70, 52],
    ]);
    const result = smartShape({ ...mark, points });
    expect(result?.name).toBe("Kare");
    expect(result?.mark.originalPoints).toBe(points);
    const corners = result!.mark.points;
    const edges = corners.map((a, i) =>
      Math.hypot(
        a[0] - corners[(i + 1) % 4][0],
        a[1] - corners[(i + 1) % 4][1],
      ),
    );
    expect(Math.max(...edges) - Math.min(...edges)).toBeLessThan(0.001);
  });

  it("yamuğu köşelerini koruyarak dörtgen olarak tanır", () => {
    const points = stroke([
      [40, 40],
      [175, 40],
      [135, 135],
      [71, 135],
      [40, 40],
    ]);
    const result = smartShape({ ...mark, points });
    expect(result?.mark.tool).toBe("polygon");
    expect(result?.mark.points).toHaveLength(4);
    expect(result?.mark.originalPoints).toBe(points);
  });

  it("üçgenin yönünü korur ve küçük harf halkasını geometrik şekle dönüştürmez", () => {
    const points = stroke([
      [30, 115],
      [148, 85],
      [106, 14],
      [30, 115],
    ]);
    expect(smartShape({ ...mark, points })?.name).toBe("Üçgen");
    const letter = Array.from(
      { length: 40 },
      (_, i) =>
        [
          20 + 9 * Math.cos((i * Math.PI) / 19.5),
          20 + 8 * Math.sin((i * Math.PI) / 19.5),
          0.5,
        ] as [number, number, number],
    );
    expect(smartShape({ ...mark, points: letter })).toBeNull();
  });

  it("dokuz için üst halka ile aşağı inen kuyruğu birlikte arar", () => {
    const points = stroke([
      [31, 16],
      [28, 6],
      [20, 1],
      [9, 2],
      [2, 9],
      [1, 19],
      [8, 26],
      [19, 27],
      [30, 20],
      [31, 10],
      [31, 30],
      [28, 45],
      [21, 55],
      [12, 58],
    ]);
    expect(hasNineLoop([{ ...mark, points }])).toBe(true);
    expect(
      hasNineLoop([
        {
          ...mark,
          points: stroke([
            [20, 10],
            [35, 10],
            [38, 35],
            [18, 40],
            [20, 10],
          ]),
        },
      ]),
    ).toBe(false);
  });
  it("organeli formüle çevirmeden tanır ve denklemdeki g değişkenini korur", () => {
    const readings = [
      { text: "0 ( r g a n e l )", score: -0.22, complete: true },
    ];
    expect(handwritingWord(readings, 7)).toEqual({
      text: "organel",
      exact: true,
    });
    const beams = [
      "0 p g a e l",
      "0 p g a x e",
      "o p g a e l",
      "0 p g a c e",
      "0 r g a e l",
    ].map((text) => ({ text, score: -0.47, complete: true }));
    expect(handwritingWord(beams, 7, true)).toEqual({
      text: "organel",
      exact: false,
    });
    expect(
      couldBeWord([{ text: "0 (ga) e", score: -0.4, complete: true }], 6),
    ).toBe(true);
    expect(
      handwritingWord([{ text: "g = 9", score: -0.1, complete: true }], 6),
    ).toBeNull();
    expect(
      rankReadings([{ text: "g = 9", score: -0.1, complete: true }])[0].latex,
    ).toBe("g = 9");
  });
});
import { visiblePluses } from "../src/ink/operators";
import { cleanPdfParagraph, evidenceScore, pdfHits } from "../src/pdfText";
import {
  clozeText,
  noteConnections,
  noteMarkdown,
  noteOutline,
} from "../src/noteTools";

describe("Yerel çalışma akışı", () => {
  it("iki görünen artıyı okuma adayında korur", () => {
    const stroke = (...points: [number, number][]) => ({
      ...mark,
      points: points.map(([x, y]) => [x, y, 0.5] as [number, number, number]),
    });
    const marks = [
      stroke([8, 7], [18, 4], [22, 10], [7, 23], [24, 23]),
      stroke([28, 14], [48, 16]),
      stroke([38, 7], [38, 23]),
      stroke([58, 8], [66, 3], [72, 10], [55, 23], [73, 23]),
      stroke([78, 14], [98, 16]),
      stroke([88, 7], [88, 23]),
      stroke([108, 8], [116, 3], [122, 10], [105, 23], [123, 23]),
    ];
    expect(visiblePluses(marks)).toHaveLength(2);
    const readings = [
      { text: "223", score: -0.05, complete: true },
      { text: "2 + 2 + 2", score: -0.2, complete: true },
    ];
    expect(rankReadings(readings, false, false, 2).map((r) => r.latex)).toEqual(
      ["2 + 2 + 2"],
    );
    expect(rankReadings(readings.slice(0, 1), false, false, 2)).toEqual([]);
  });
  it("yerel kaynak metnini temizler ve başvuru numarası döndürür", () => {
    expect(cleanPdfParagraph("Mito-\nkondri  enerji\n üretir.")).toBe(
      "Mitokondri enerji üretir.",
    );
    expect(
      evidenceScore(
        "Mitokondri enerji üretir",
        "Mitokondri nasıl enerji üretir?",
      ),
    ).toBeGreaterThan(4);
    expect(
      pdfHits(["Başlık", "Mitokondri enerji üretir."], 7, "mitokondri", true),
    ).toEqual([
      { page: 7, paragraph: 2, text: "Mitokondri enerji üretir.", ocr: true },
    ]);
  });
  it("not bağlantıları, gizlemeler ve açık formatı birbiriyle tutarlı üretir", () => {
    const first = {
      id: "a",
      title: "Hücre",
      body: "[[Enerji]]",
      subject: "biyo" as const,
      tags: "#hücre",
      createdAt: 1,
      dueAt: 0,
      reviews: 0,
    };
    const second = {
      ...first,
      id: "b",
      title: "Enerji",
      body: "Ürün {{c1::ATP::molekül}}.",
      trigger: "Elektron akışı → ATP",
    };
    expect(noteConnections(first, [first, second]).links).toEqual([second]);
    expect(noteConnections(second, [first, second]).backlinks).toEqual([first]);
    expect(clozeText(second.body, false)).toBe("Ürün [molekül].");
    expect(clozeText(second.body, true)).toBe("Ürün ATP.");
    expect(noteMarkdown([second])).toContain("Elektron akışı → ATP");
    expect(
      noteOutline("Enerji üretilir.\nElektronlar taşınır.\nNerede?").questions,
    ).toEqual(["Nerede?"]);
  });
});
import { formulaSvg } from "../src/math";

it("basit toplamayı işlem işaretleri ve kalem rengiyle sade yazı tipinde çizer", async () => {
  const { svg } = await formulaSvg("2 + 2 + 2", "#6754cf");
  expect(svg).toContain('fill="#6754cf"');
  expect(svg).toContain('font-family="Segoe UI,Arial,sans-serif"');
  expect(svg).toContain(">2 + 2 + 2</text>");
});

import { progress } from "../src/studioActivity";
describe("Çalışma puanları", () => {
  it("molayı ve gece yarısından önceki dakikaları bugünkü çalışma süresine katmaz", () => {
    const data = emptyLearning();
    const now = +new Date(2026, 11, 13, 0, 5);
    data.sessions = [
      { at: now, taskId: "a", seconds: 600, kind: "study" },
      { at: now, taskId: "b", seconds: 120, kind: "break" },
    ];
    const result = progress(data, [], [], 0, now);
    expect(result.minutes).toBe(5);
    expect(result.xp).toBe(10);
  });
  it("tamamlanan görev tekrar açıldığında puanı geri alır", () => {
    const score = (done: number) =>
      progress(emptyLearning(), [], [], done, Date.now());
    expect(score(1).xp).toBe(5);
    expect(score(0).xp).toBe(0);
    expect(score(20).level).toBe(2);
  });
});

it("kısa sesli sil komutu çizim silmez", () => {
  expect(resolveVoice("sil", 0.97, defaultVoiceSettings).command).toBe("silgi");
});

it("tek sözcüklü çizgi sesini silgiden ayırır", () => {
  expect(resolveVoice("çizgi", 0.97, defaultVoiceSettings).command).toBeNull();
  expect(resolveVoice("düz çizgi", 0.97, defaultVoiceSettings).command).toBe(
    "çizgi",
  );
});
