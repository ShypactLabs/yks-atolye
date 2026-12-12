import { useEffect, useRef, useState } from "react";
import { CircleHelp, Scan, X } from "lucide-react";
import { explainExpression, type Explanation } from "./mathAssist";
import type { TutorMode, TutorReply } from "./types";
export type TutorSelection = {
  docId: string;
  page: number;
  number?: number;
  question?: string;
  image: string;
};
const modes: [TutorMode, string][] = [
  ["hint", "İpucu"],
  ["solve", "Adım adım çöz"],
  ["check", "Çözümümü kontrol et"],
  ["read", "Soruyu oku"],
];
export default function TutorPanel({
  selection,
  onClose,
  onReselect,
  onSave,
}: {
  selection: TutorSelection;
  onClose: () => void;
  onReselect: () => void;
  onSave: (reply: TutorReply) => void;
}) {
  const [models, setModels] = useState<string[]>([]),
    [model, setModel] = useState("qwen3-vl:4b"),
    [state, setState] = useState<"checking" | "ready" | "offline">("checking");
  const [language, setLanguage] = useState<"tr" | "en">("tr");
  const [mode, setMode] = useState<TutorMode>("hint"),
    [note, setNote] = useState(""),
    [error, setError] = useState(""),
    [reply, setReply] = useState<TutorReply | null>(null),
    [busy, setBusy] = useState(false);
  const [verification, setVerification] = useState<Explanation | null>(null);
  useEffect(() => {
    let active = true;
    setVerification(null);
    if (reply?.equation)
      void explainExpression(reply.equation).then((result) => {
        if (active) setVerification(result);
      });
    return () => {
      active = false;
    };
  }, [reply?.equation]);
  const job = useRef<string | null>(null),
    alive = useRef(false);
  const status = async (start = false) => {
    setState("checking");
    setError("");
    try {
      const list = await (start
        ? window.desktop!.tutorStart()
        : window.desktop!.tutorStatus());
      if (!alive.current) return;
      setModels(list);
      setModel((old) => (list.includes(old) ? old : list[0] || "qwen3-vl:4b"));
      setState("ready");
    } catch (e) {
      if (alive.current) {
        setError(
          (e as Error).message.replace(
            /^Error invoking remote method .*?: Error: /,
            "",
          ),
        );
        setState("offline");
      }
    }
  };
  const cancel = () => {
    const id = job.current;
    job.current = null;
    if (id) void window.desktop?.tutorCancel(id).catch(() => {});
  };
  useEffect(() => {
    alive.current = true;
    void status();
    return () => {
      alive.current = false;
      cancel();
    };
  }, []);
  const ask = async (next: TutorMode) => {
    if (busy || !models.includes(model)) return;
    const id = crypto.randomUUID();
    job.current = id;
    setBusy(true);
    setMode(next);
    setReply(null);
    setError("");
    try {
      const result = await window.desktop!.tutorAsk(id, {
        image: selection.image,
        model,
        mode: next,
        note,
        language,
      });
      if (alive.current && job.current === id) setReply(result);
    } catch (e) {
      if (alive.current && job.current === id)
        setError(
          (e as Error).message.replace(
            /^Error invoking remote method .*?: Error: /,
            "",
          ),
        );
    } finally {
      if (alive.current && job.current === id) {
        job.current = null;
        setBusy(false);
      }
    }
  };
  return (
    <div className="tutor-backdrop" onClick={onClose}>
      <section
        className="tutor-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Soru asistanı"
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <div>
            <CircleHelp size={21} />
            <h2>Soru asistanı</h2>
            <small>
              {selection.number ? "Soru " + selection.number + " · " : ""}Sayfa{" "}
              {selection.page}
            </small>
          </div>
          <button
            className="icon-button"
            aria-label="Soru asistanını kapat"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </header>
        <div className="tutor-columns">
          <div>
            <img src={selection.image} alt="Asistanın okuyacağı soru" />
            <button className="button secondary" onClick={onReselect}>
              <Scan size={16} /> Alanı yeniden seç
            </button>
          </div>
          <div>
            {state === "checking" && (
              <p role="status">Yerel motor kontrol ediliyor…</p>
            )}
            {state !== "checking" && !models.length && (
              <div className="tutor-empty">
                <strong>
                  {state === "offline"
                    ? "Ollama çalışmıyor"
                    : "Görsel model yüklü değil"}
                </strong>
                <p>
                  Ollama’yı aç. İlk kurulum için{" "}
                  <code>ollama pull qwen3-vl:4b</code> komutunu çalıştır.
                </p>
                {state === "offline" && (
                  <button
                    className="button primary"
                    onClick={() => void status(true)}
                  >
                    Ollama’yı başlat
                  </button>
                )}
                <button
                  className="button secondary"
                  onClick={() => void status()}
                >
                  Tekrar kontrol et
                </button>
              </div>
            )}
            {!!models.length && (
              <>
                <label className="field-label">
                  Yerel model
                  <select
                    aria-label="Görsel model"
                    value={model}
                    disabled={busy}
                    onChange={(e) => setModel(e.target.value)}
                  >
                    {models.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </label>
                <label className="field-label">
                  Yanıt dili
                  <select
                    value={language}
                    disabled={busy}
                    onChange={(e) =>
                      setLanguage(e.target.value === "en" ? "en" : "tr")
                    }
                  >
                    <option value="tr">Türkçe</option>
                    <option value="en">English</option>
                  </select>
                </label>
                <label className="field-label">
                  Nasıl düşündün?
                  <textarea
                    aria-label="Çözüm notun"
                    maxLength={500}
                    rows={2}
                    placeholder="İstersen kendi adımını veya takıldığın yeri yaz."
                    value={note}
                    disabled={busy}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </label>
                <div className="tutor-actions">
                  {modes.map(([key, label]) => (
                    <button
                      key={key}
                      className={
                        key === mode ? "button primary" : "button secondary"
                      }
                      onClick={() => void ask(key)}
                      disabled={busy || (key === "check" && !note.trim())}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </>
            )}
            {busy && (
              <div className="tutor-actions">
                <span role="status">Yerel model soruyu inceliyor…</span>
                <button className="button secondary" onClick={onClose}>
                  İptal et
                </button>
              </div>
            )}
            {error && (
              <p role="alert" className="error-text">
                {error}
              </p>
            )}
            {reply && (
              <article className="tutor-response" aria-label="Asistan yanıtı">
                {!reply.readable && (
                  <strong>Model bu alanı güvenle okuyamadı.</strong>
                )}
                {reply.reading && (
                  <details open={mode === "read"}>
                    <summary>Modelin okuduğu soru</summary>
                    <p>{reply.reading}</p>
                  </details>
                )}
                {reply.readable && (
                  <>
                    <ol>
                      {reply.steps.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                    {reply.answer && (
                      <p>
                        <strong>{reply.answer}</strong>
                      </p>
                    )}
                  </>
                )}
                {verification && (
                  <div className="tutor-check">
                    <strong>Denklem kontrolü</strong>
                    <p>
                      <code>{reply.equation}</code> → {verification.result}
                    </p>
                    <small>
                      Hesap bu okunan denklem içindir. Görseldeki ifadeyi
                      karşılaştır.
                    </small>
                  </div>
                )}
                {reply.caveat && <p>{reply.caveat}</p>}
                <small>Yanıtı soruyla ve cevap anahtarıyla karşılaştır.</small>
                {reply.readable && !!(reply.steps.length || reply.answer) && (
                  <button
                    className="button secondary"
                    onClick={() => onSave(reply)}
                  >
                    Deftere al
                  </button>
                )}
              </article>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
