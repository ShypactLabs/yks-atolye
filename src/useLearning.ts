import { useEffect, useRef, useState } from "react";
import {
  dayKey,
  emptyLearning,
  type Learning,
  type ExamSummary,
} from "./learning";
export function useLearning(notify: (message: string) => void) {
  const [data, set] = useState(emptyLearning),
    [ready, setReady] = useState(false);
  const [running, setRunning] = useState<{
    taskId: string;
    kind: "study" | "break";
    start: number;
    limit: number;
  } | null>(null);
  const [now, setNow] = useState(Date.now());
  const pendingSave = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const current = useRef(data),
    timer = useRef(running),
    loaded = useRef(ready);
  current.current = data;
  timer.current = running;
  loaded.current = ready;
  useEffect(() => {
    let active = true;
    window.desktop
      ?.loadLearning()
      .then((value) => {
        if (!active) return;
        if (value && value.version !== 1)
          throw new Error(
            "Bu öğrenme verisi daha yeni bir sürüm gerektiriyor.",
          );
        if (value) set({ ...emptyLearning(), ...value });
        setReady(true);
      })
      .catch((e) => notify("Öğrenme açılmadı. " + e.message));
    return () => {
      active = false;
    };
  }, []);
  const flush = async () => {
    clearTimeout(pendingSave.current);
    if (loaded.current && window.desktop) {
      const active = timer.current,
        t = Date.now();
      const session = active
        ? {
            taskId: active.taskId,
            kind: active.kind,
            at: t,
            seconds: Math.min(
              Math.floor(active.limit),
              Math.max(0, Math.floor((t - active.start) / 1000)),
            ),
          }
        : null;
      await window.desktop.saveLearning(
        session && session.seconds > 0
          ? {
              ...current.current,
              sessions: [...current.current.sessions, session],
            }
          : current.current,
      );
    }
  };
  useEffect(() => {
    if (!ready) return;
    pendingSave.current = setTimeout(
      () =>
        window.desktop
          ?.saveLearning(data)
          .catch((e) => notify("Öğrenme kaydedilemedi. " + e.message)),
      350,
    );
    return () => clearTimeout(pendingSave.current);
  }, [data, ready]);
  const stop = () => {
    const active = timer.current;
    if (!active) return;
    const at = Date.now(),
      seconds = Math.min(
        Math.floor(active.limit),
        Math.max(0, Math.floor((at - active.start) / 1000)),
      );
    timer.current = null;
    setRunning(null);
    if (seconds > 0)
      set((s) => ({
        ...s,
        sessions: [
          ...s.sessions,
          { taskId: active.taskId, kind: active.kind, at, seconds },
        ],
      }));
  };
  const start = (taskId: string, kind: "study" | "break", limit: number) => {
    stop();
    const time = Date.now();
    const value = { taskId, kind, start: time, limit: limit * 60 };
    timer.current = value;
    setRunning(value);
    setNow(time);
  };
  useEffect(() => {
    const t = setInterval(
      () => {
        const time = Date.now();
        setNow(time);
        if (
          timer.current &&
          time - timer.current.start >= timer.current.limit * 1000
        )
          stop();
      },
      running ? 1000 : 15000,
    );
    return () => clearInterval(t);
  }, [running]);
  const recordExam = (exam: ExamSummary) =>
    set((s) => {
      const previous = s.exams.find((e) => e.id === exam.id);
      return JSON.stringify(previous) === JSON.stringify(exam)
        ? s
        : { ...s, exams: [...s.exams.filter((e) => e.id !== exam.id), exam] };
    });
  return {
    data,
    set,
    ready,
    flush,
    running,
    now,
    start,
    stop,
    recordExam,
    today: dayKey(new Date(now)),
  };
}
export type LearningDesk = ReturnType<typeof useLearning>;
