import { useEffect, useRef, useState } from "react";
import { AudioLines } from "lucide-react";
import type { NoteCard } from "./types";

export default function AudioNote({
  onNote,
}: {
  onNote: (note: Partial<NoteCard>) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const run = useRef<AbortController | null>(null);
  const [status, setStatus] = useState("");
  const [running, setRunning] = useState(false);
  useEffect(() => () => run.current?.abort(), []);
  const open = async (file?: File) => {
    if (!file || run.current) return;
    const controller = new AbortController();
    run.current = controller;
    setRunning(true);
    try {
      const { transcribeAudio } = await import("./transcribe");
      const text = await transcribeAudio(file, controller.signal, setStatus);
      if (!text) {
        setStatus("Anlaşılır konuşma bulunamadı.");
        return;
      }
      const name = file.name.replace(/\.[^.]+$/, "");
      onNote({
        title: "Ses · " + name,
        body: text,
        tags: "ses, transkripsiyon",
      });
      setStatus("Metin deftere eklendi.");
    } catch (error) {
      setStatus(
        controller.signal.aborted ? "Durduruldu" : (error as Error).message,
      );
    } finally {
      run.current = null;
      setRunning(false);
    }
  };
  return (
    <>
      <input
        ref={input}
        aria-label="Ses dosyası"
        type="file"
        accept="audio/*,.m4a,.wav,.ogg,.mp3"
        hidden
        onChange={(event) => {
          void open(event.currentTarget.files?.[0]);
          event.currentTarget.value = "";
        }}
      />
      <button
        onClick={() =>
          running ? run.current?.abort() : input.current?.click()
        }
      >
        <AudioLines size={14} /> {running ? "Durdur" : "Sesi yazıya çevir"}
      </button>
      {status && (
        <small className="note-local-status" role="status">
          {status}
        </small>
      )}
    </>
  );
}
