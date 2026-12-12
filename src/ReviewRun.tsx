import { useState } from "react";
import { ArrowUpRight, Layers3, X } from "lucide-react";
import { clozeText } from "./noteTools";
import { scheduleReview } from "./study";
import type { NoteCard } from "./types";

export default function ReviewRun({
  initial,
  onGrade,
  onClose,
  onSource,
}: {
  initial: NoteCard[];
  onGrade: (id: string, patch: Partial<NoteCard>) => void;
  onClose: () => void;
  onSource: (id: string, page?: number) => void;
}) {
  const [queue] = useState(initial),
    [index, setIndex] = useState(0),
    [shown, setShown] = useState(false);
  const card = queue[index];
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        className="review-run"
        role="dialog"
        aria-modal="true"
        aria-label="Hızlı tekrar"
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <div>
            <Layers3 size={18} /> <strong>Hızlı tekrar</strong>
          </div>
          <button
            className="icon-button"
            aria-label="Tekrarı kapat"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </header>
        {card ? (
          <>
            <p>
              {index + 1} / {queue.length}
            </p>
            <h2>{card.title}</h2>
            {card.image ? (
              <img src={card.image} alt="Tekrar sorusu" />
            ) : (
              <p>Kartın soru görseli yok.</p>
            )}
            {card.docId && (
              <button
                className="button secondary"
                onClick={() => onSource(card.docId!, card.page)}
              >
                <ArrowUpRight size={15} /> Kaynağı aç
              </button>
            )}
            {!shown && clozeText(card.body, false) !== card.body && (
              <p className="review-solution">{clozeText(card.body, false)}</p>
            )}
            {card.trigger && <p>Tetikleyici · {card.trigger}</p>}
            {shown ? (
              <>
                <div className="review-solution">
                  <p>
                    {clozeText(card.body, true) ||
                      (card.attempts?.at(-1)?.expected
                        ? "Cevap " + card.attempts.at(-1)!.expected
                        : "Çözüm notu kaydedilmemiş.")}
                  </p>
                  {card.docId && card.solutionPage && (
                    <button
                      className="button secondary"
                      onClick={() => onSource(card.docId!, card.solutionPage)}
                    >
                      Çözüm sayfasını aç
                    </button>
                  )}
                </div>
                <div className="review-grades">
                  {(
                    [
                      [2, "Zor"],
                      [3, "Orta"],
                      [5, "Kolay"],
                    ] as const
                  ).map(([grade, label]) => (
                    <button
                      key={grade}
                      className="button secondary"
                      onClick={() => {
                        onGrade(card.id, scheduleReview(card, grade));
                        setShown(false);
                        setIndex(index + 1);
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <button className="button primary" onClick={() => setShown(true)}>
                Cevabı göster
              </button>
            )}
            <button
              className="review-skip"
              onClick={() => {
                setShown(false);
                setIndex(index + 1);
              }}
            >
              Bu kartı geç
            </button>
          </>
        ) : (
          <>
            <h2>Bu oturum bitti</h2>
            <p>
              {queue.length
                ? "Atlanan kartlar kuyrukta kalır."
                : "Bekleyen kart yok."}
            </p>
            <button className="button primary" onClick={onClose}>
              Kapat
            </button>
          </>
        )}
      </section>
    </div>
  );
}
