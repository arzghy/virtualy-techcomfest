// Chat contoh di landing dengan animasi spring asal pojok kanan bawah dan trap fokus dialog.
"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, ArrowUpRight, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { VirtyAvatar } from "../virty/VirtyAvatar";
import { VirtyGaze } from "./VirtyGaze";
import { getDemoReply } from "./virty-demo-reply";
import "./ask-virty.css";

const DEMO_CHOICES = ["Cari butik lokal", "Coba pakaian", "Ambil pesanan"] as const;

export default function AskVirty({ reduced }: { reduced: boolean }) {
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [belowHero, setBelowHero] = useState(false);
  const [hintDismissed, setHintDismissed] = useState(false);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<{ question: string; answer: string }[]>([]);

  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (open) input.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [open, messages]);

  useEffect(() => {
    const hero = document.getElementById("toko");
    if (!hero) return;
    const observer = new IntersectionObserver(([entry]) => {
      setBelowHero(entry.boundingClientRect.bottom <= 0);
    });
    observer.observe(hero);
    return () => observer.disconnect();
  }, []);

  // Sapaan hanya muncul sebentar agar tidak terus menutupi konten.
  useEffect(() => {
    if (!belowHero || hintDismissed) return;
    const timer = window.setTimeout(() => setHintDismissed(true), 9000);
    return () => window.clearTimeout(timer);
  }, [belowHero, hintDismissed]);

  function openChat() {
    setHintDismissed(true);
    setOpen(true);
  }

  function dismissHint() {
    setHintDismissed(true);
    trigger.current?.focus({ preventScroll: true });
  }

  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  function handleContainerKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape") {
      if (open) close();
      else if (belowHero && !hintDismissed) dismissHint();
      return;
    }
    if (event.key === "Tab" && open && panel.current) {
      const focusables = Array.from(
        panel.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  async function reply(text: string) {
    const question = text.trim();
    if (!question) return;
    setDraft("");
    const answer = await getDemoReply(question);
    setMessages((previous) => [...previous, { question, answer }]);
  }

  function send(event: FormEvent) {
    event.preventDefault();
    void reply(draft);
  }

  if (!mounted) return null;

  const hintSpring = reduced
    ? { duration: 0.01 }
    : { type: "spring" as const, duration: 0.34, bounce: 0.12 };
  const panelSpring = reduced
    ? { duration: 0.01 }
    : { type: "spring" as const, duration: 0.38, bounce: 0.08 };

  return createPortal(
    <aside className="ask-virty" onKeyDown={handleContainerKeyDown}>
      <AnimatePresence>
        {belowHero && !hintDismissed && !open && (
          <motion.div
            key="virty-hint"
            initial={{ opacity: 0, scale: 0.94, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 4 }}
            transition={hintSpring}
            className="ask-virty-hint origin-bottom-right"
          >
            <button type="button" className="ask-virty-invite" onClick={openChat}>
              <span className="ask-virty-invite-kicker">Lagi cari gaya apa?</span>
              <span className="ask-virty-invite-cta">
                Ngobrol sama Virty <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </span>
            </button>
            <button
              type="button"
              className="ask-virty-dismiss"
              aria-label="Tutup sapaan Virty"
              onClick={dismissHint}
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {open && (
          <motion.section
            ref={panel}
            key="virty-panel"
            id="ask-virty-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ask-virty-title"
            initial={{ opacity: 0, scale: 0.94, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={panelSpring}
            className="ask-virty-panel origin-bottom-right"
          >
            <header className="ask-virty-header">
              <div className="flex items-center gap-2.5">
                <span className="ask-virty-avatar-ring">
                  <VirtyAvatar className="size-8" />
                </span>
                <div>
                  <h2 id="ask-virty-title" className="text-[14.5px] font-bold leading-tight">
                    Tanya Virty
                  </h2>
                  <p className="ask-virty-status">
                    <span className="ask-virty-dot" aria-hidden="true" />
                    <span>Siap membantu · Demo</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="Tutup percakapan"
                className="ask-virty-close"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </header>

            <div ref={log} role="log" aria-live="polite" className="ask-virty-log">
              <div className="ask-virty-answer">Mau mulai dari mana?</div>
              {messages.length === 0 && (
                <div className="ask-virty-choices">
                  {DEMO_CHOICES.map((choice) => (
                    <button type="button" key={choice} onClick={() => void reply(choice)}>
                      <span>{choice}</span>
                      <ArrowUpRight className="size-3.5 shrink-0 opacity-70" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              )}
              {messages.map(({ question, answer }, index) => (
                <motion.div
                  key={index}
                  initial={reduced ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                >
                  <p className="ask-virty-question">{question}</p>
                  <p className="ask-virty-answer">{answer}</p>
                </motion.div>
              ))}
            </div>

            <form onSubmit={send} className="ask-virty-form">
              <input
                ref={input}
                aria-label="Pertanyaan untuk Virty"
                placeholder="Tanya Virty…"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={600}
                className="ask-virty-input"
              />
              <button
                type="submit"
                disabled={!draft.trim()}
                aria-label="Kirim pertanyaan"
                className="ask-virty-send"
              >
                <ArrowUp className="size-4" aria-hidden="true" />
              </button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>

      <button
        type="button"
        ref={trigger}
        onClick={open ? close : openChat}
        aria-expanded={open}
        aria-controls={open ? "ask-virty-panel" : undefined}
        aria-label={open ? "Tutup chat" : "Tanya Virty"}
        className="ask-virty-trigger"
        data-float={!reduced && !open}
      >
        <VirtyGaze reduced={reduced} />
        <span className="ask-virty-label">
          <span className="ask-virty-dot" aria-hidden="true" />
          <span>{open ? "Tutup chat" : "Tanya Virty"}</span>
        </span>
      </button>
    </aside>,
    document.body,
  );
}
