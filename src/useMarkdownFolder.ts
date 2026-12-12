import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import type { NoteCard } from "./types";

export function useMarkdownFolder(
  ready: boolean,
  cards: NoteCard[],
  setCards: Dispatch<SetStateAction<NoteCard[]>>,
) {
  const [folder, setFolder] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const latest = useRef(cards);
  latest.current = cards;
  const binding = useRef<string | null>(null);
  const pending = useRef(false);
  const sync = async () => {
    const desktop = window.desktop;
    const directory = binding.current;
    if (!desktop || !directory || !ready || pending.current) return;
    pending.current = true;
    setBusy(true);
    const snapshot = new Map(
      latest.current.map(({ id, title, body, markdown }) => [
        id,
        { id, title, body, markdown },
      ]),
    );
    try {
      const result = await desktop.syncMarkdown(directory, [
        ...snapshot.values(),
      ]);
      if (binding.current !== directory) return;
      const updates = new Map(result.patches.map((patch) => [patch.id, patch]));
      if (updates.size || result.imports.length)
        setCards((old) => {
          const present = new Set(old.map((card) => card.id));
          const now = Date.now();
          const changed = old.map((card) => {
            const patch = updates.get(card.id),
              before = snapshot.get(card.id);
            if (!patch || !before) return card;
            if (before.title === card.title && before.body === card.body)
              return { ...card, ...patch };
            return patch.title === undefined
              ? { ...card, markdown: patch.markdown }
              : card;
          });
          const imports = result.imports
            .filter((note) => !present.has(note.id))
            .map((note): NoteCard => ({
              ...note,
              subject: "mat",
              tags: "",
              createdAt: now,
              dueAt: now,
              reviews: 0,
            }));
          return [...imports, ...changed];
        });
      setMessage((previous) =>
        result.conflicts
          ? "Çakışan düzenlemelerin iki sürümü de korundu."
          : previous.startsWith("Çakışan")
            ? previous
            : "Eşitlendi",
      );
    } catch (error) {
      if (binding.current === directory) setMessage((error as Error).message);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  useEffect(() => {
    let live = true;
    void window.desktop
      ?.markdownFolder()
      .then((value) => {
        if (live) {
          binding.current = value;
          setFolder(value);
        }
      })
      .catch((error) => {
        if (live) setMessage(error.message);
      });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!ready || !folder) return;
    const timer = setTimeout(() => void sync(), 700);
    const poll = setInterval(() => void sync(), 6000);
    return () => {
      clearTimeout(timer);
      clearInterval(poll);
    };
  }, [ready, folder, cards]);
  const choose = async () => {
    try {
      const chosen = (await window.desktop?.chooseMarkdownFolder()) ?? null;
      binding.current = chosen;
      setFolder(chosen);
      setMessage("");
    } catch (error) {
      setMessage((error as Error).message);
    }
  };
  const disconnect = async () => {
    try {
      await window.desktop?.disconnectMarkdownFolder();
      binding.current = null;
      setFolder(null);
      setMessage("");
    } catch (error) {
      setMessage((error as Error).message);
    }
  };
  return { folder, message, busy, sync, choose, disconnect };
}
