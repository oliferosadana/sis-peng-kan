"use client";

import React, { useRef, useState } from "react";
import {
  Sparkles,
  X,
  Send,
  Paperclip,
  Check,
  Loader2,
  FileText,
  Image as ImageIcon,
} from "lucide-react";
import { AttachmentItem } from "@/types/procurement";
import { formatRupiah } from "@/lib/format";
import { AiProcurementSuggestion } from "@/app/api/ai/assist/route";
import AttachmentUploader from "./AttachmentUploader";

interface ChatMessageItem {
  id: string;
  role: "user" | "assistant";
  content: string;
  suggestion?: AiProcurementSuggestion;
  applied?: boolean;
}

interface AiAssistantChatDrawerProps {
  open: boolean;
  onClose: () => void;
  attachments: AttachmentItem[];
  onChangeAttachments: (next: AttachmentItem[]) => void;
  currentContext: {
    title: string;
    division: string;
    requesterName: string;
    recipientName: string;
    recipientTitle: string;
    openingGreeting: string;
    introParagraph: string;
    closingParagraph: string;
    items: {
      name: string;
      quantity: number;
      unit: string;
      estimatedPrice: number;
    }[];
  };
  onApplySuggestion: (suggestion: AiProcurementSuggestion) => void;
}

export default function AiAssistantChatDrawer({
  open,
  onClose,
  attachments,
  onChangeAttachments,
  currentContext,
  onApplySuggestion,
}: AiAssistantChatDrawerProps) {
  const [messages, setMessages] = useState<ChatMessageItem[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Halo! Upload lampiran gambar/PDF penawaran (atau gunakan lampiran yang sudah ada), lalu ketik perintah Anda. Contoh: \"Bacakan lampiran ini dan buatkan surat pengajuan untuk Outlet Rapak.\"",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAttachPanel, setShowAttachPanel] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  if (!open) return null;

  const scrollToBottom = () => {
    setTimeout(() => {
      scrollRef.current?.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: "smooth",
      });
    }, 60);
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const prompt = input.trim();
    if (!prompt || loading) return;

    setError(null);
    const userMsg: ChatMessageItem = {
      id: `u-${Date.now()}`,
      role: "user",
      content: prompt,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setLoading(true);
    scrollToBottom();

    try {
      const apiMessages = nextHistory
        .filter((m) => m.id !== "welcome")
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await fetch("/api/ai/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: apiMessages,
          attachments: attachments.map((att) => ({
            name: att.name,
            type: att.type,
            dataUrl: att.dataUrl,
            renderedPages: att.renderedPages?.map((p) => ({
              dataUrl: p.dataUrl,
            })),
          })),
          currentContext,
        }),
      });

      const data = (await res.json()) as {
        reply?: string;
        suggestion?: AiProcurementSuggestion;
        error?: string;
      };

      if (!res.ok) {
        setError(data.error || "Gagal memproses permintaan AI.");
        return;
      }

      const aiMsg: ChatMessageItem = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: data.reply || "Berikut hasil penyusunan pengajuan dari AI.",
        suggestion: data.suggestion,
      };
      setMessages((prev) => [...prev, aiMsg]);
      scrollToBottom();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat menghubungi AI Gateway."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleApply = (msgId: string, suggestion: AiProcurementSuggestion) => {
    onApplySuggestion(suggestion);
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, applied: true } : m))
    );
  };

  return (
    <div className="fixed inset-y-0 right-0 z-70 flex w-full max-w-md flex-col border-l border-[#d8cfc2] bg-white shadow-2xl">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#ebe3d9] bg-linear-to-r from-indigo-600 to-violet-600 px-4 py-3 text-white">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4" />
          <div>
            <h3 className="text-sm font-bold">Asisten Pengajuan AI</h3>
            <p className="text-[10.5px] text-indigo-100">
              Baca lampiran gambar/PDF &amp; isi surat otomatis
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-white/80 hover:bg-white/15 hover:text-white"
          aria-label="Tutup Asisten AI"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Attachment Context Bar */}
      <div className="border-b border-[#ebe3d9] bg-[#faf8f5] px-3.5 py-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-700">
            <Paperclip className="h-3.5 w-3.5 text-indigo-600" />
            <span>Lampiran Dibaca AI: {attachments.length} file</span>
          </div>
          <button
            type="button"
            onClick={() => setShowAttachPanel((v) => !v)}
            className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50"
          >
            {showAttachPanel ? "Sembunyikan Upload" : "+ Upload Lampiran"}
          </button>
        </div>

        {attachments.length > 0 && !showAttachPanel && (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {attachments.map((att) => (
              <span
                key={att.id}
                className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-white px-2 py-0.5 text-[10px] text-stone-600"
              >
                {att.type.startsWith("image/") ? (
                  <ImageIcon className="h-3 w-3 text-indigo-500" />
                ) : (
                  <FileText className="h-3 w-3 text-rose-500" />
                )}
                <span className="max-w-[140px] truncate">{att.name}</span>
              </span>
            ))}
          </div>
        )}

        {showAttachPanel && (
          <div className="mt-2 max-h-52 overflow-y-auto rounded-xl border border-[#e6ddd2] bg-white p-2.5">
            <AttachmentUploader
              attachments={attachments}
              onChange={onChangeAttachments}
            />
          </div>
        )}
      </div>

      {/* Messages Area */}
      <div
        ref={scrollRef}
        className="flex-1 space-y-3 overflow-y-auto bg-[#faf8f5]/60 p-3.5"
      >
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${
              msg.role === "user" ? "items-end" : "items-start"
            }`}
          >
            <div
              className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-2xs ${
                msg.role === "user"
                  ? "bg-[#7c5843] text-white"
                  : "border border-[#ebe3d9] bg-white text-stone-800"
              }`}
            >
              <p className="whitespace-pre-line">{msg.content}</p>

              {msg.suggestion && (
                <div className="mt-2.5 space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/60 p-2.5 text-[11px] text-stone-700">
                  <p className="font-bold text-indigo-900">
                    Draf Pengajuan dari AI:
                  </p>
                  {msg.suggestion.title && (
                    <p>
                      <span className="font-semibold">Perihal:</span>{" "}
                      {msg.suggestion.title}
                    </p>
                  )}
                  {msg.suggestion.items && msg.suggestion.items.length > 0 && (
                    <div>
                      <p className="font-semibold">
                        Rincian ({msg.suggestion.items.length} item):
                      </p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4">
                        {msg.suggestion.items.map((it, idx) => (
                          <li key={idx}>
                            {it.name} — {it.quantity} {it.unit} ×{" "}
                            {formatRupiah(it.estimatedPrice)}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => handleApply(msg.id, msg.suggestion!)}
                    className={`mt-1 inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      msg.applied
                        ? "bg-emerald-600 text-white"
                        : "bg-indigo-600 text-white hover:bg-indigo-700"
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" />
                    {msg.applied
                      ? "Sudah Diterapkan ke Pengajuan"
                      : "Terapkan ke Pengajuan"}
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex items-center gap-2 text-xs text-indigo-700">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>AI sedang membaca lampiran &amp; menyusun pengajuan...</span>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}
      </div>

      {/* Input Form */}
      <form
        onSubmit={handleSend}
        className="border-t border-[#ebe3d9] bg-white p-3"
      >
        <div className="flex items-end gap-2">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            placeholder="Ketik perintah ke AI... (Enter untuk kirim)"
            className="flex-1 resize-none rounded-xl border border-[#e6ddd2] bg-[#faf8f5] px-3 py-2 text-xs text-stone-800 outline-none focus:border-indigo-500 focus:bg-white"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white transition hover:bg-indigo-700 disabled:opacity-50"
            title="Kirim ke AI"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
