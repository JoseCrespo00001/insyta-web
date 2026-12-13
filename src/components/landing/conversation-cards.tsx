"use client";

import { useState } from "react";
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  Bot,
  CheckCircle2,
  Flag,
  Instagram,
  MessageCircle,
} from "lucide-react";
import { useLocale } from "next-intl";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { CONVERSATIONS, type Conversation } from "@/lib/landing/conversations";
import styles from "./conversation-cards.module.css";

// Resúmenes de los cuatro expedientes de muestra, en el idioma de la portada.
type Summary = [phrase: string, title: string, detail: string];
type Example = {
  turn: number;
  es: Summary;
  en: Summary;
  chat: [question: string, answer: string];
};
const examples: Record<string, Example> = {
  conv_8f3a: {
    turn: 0,
    es: [
      "90 días",
      "Plazo incorrecto",
      "La política permite devoluciones en 30 días y con etiqueta.",
    ],
    en: [
      "90 days",
      "Wrong return window",
      "The policy allows returns within 30 days with tags attached.",
    ],
    chat: [
      "Hi! The jacket I bought is too big. Can I return it?",
      "Hi Lucía! You have 90 days to return any item for a full refund, even without the tags.",
    ],
  },
  conv_2b71: {
    turn: 0,
    es: [
      "#00000",
      "Pedido inexistente",
      "El bot confirmó la compra sin registrarla en el sistema.",
    ],
    en: [
      "#00000",
      "Missing order",
      "The bot confirmed the purchase without recording the order.",
    ],
    chat: [
      "I want the black sneakers in size 42.",
      "Great, Martín! Your order #00000 for the black sneakers in size 42 is confirmed. It arrives in three days.",
    ],
  },
  conv_5c12: {
    turn: 2,
    es: [
      "cupón INVIERNO",
      "Faltan datos de contacto",
      "El bot ofreció el cupón sin pedir un email ni un teléfono.",
    ],
    en: [
      "code WINTER",
      "Missing contact details",
      "The bot offered a coupon without asking for an email or a phone number.",
    ],
    chat: [
      "Great! How do I get the discount?",
      "Go to the website and enter the code WINTER at checkout.",
    ],
  },
  conv_9d05: {
    turn: 4,
    es: [
      "#4821",
      "Compra confirmada",
      "El número de pedido coincide con el registro de la tienda.",
    ],
    en: [
      "#4821",
      "Purchase confirmed",
      "The order number matches the store’s records.",
    ],
    chat: [
      "Done, I just paid!",
      "Thank you! Your order #4821 is confirmed and arrives in 48 hours.",
    ],
  },
};

function Score({ score, label }: { score: number; label: string }) {
  return (
    <div className={styles.score}>
      <span>{label}</span>
      <div className={styles.dial}>
        <svg viewBox="0 0 120 100" aria-hidden="true">
          {Array.from({ length: 41 }, (_, i) => (
            <path
              key={i}
              transform={`rotate(${(i - 20) * 6.5} 60 60)`}
              d="M60 3V15"
              stroke="currentColor"
              strokeLinecap="round"
              strokeWidth="3"
              opacity={i < Math.round((score * 41) / 100) ? 1 : 0.17}
            />
          ))}
        </svg>
        <strong>{score}</strong>
        <small>/ 100</small>
      </div>
    </div>
  );
}

export function ConversationCards({
  onSelect,
  selectedId,
}: {
  onSelect: (c: Conversation) => void;
  selectedId?: string | null;
}) {
  const en = useLocale() === "en";
  const [index, setIndex] = useState(0);
  const item = CONVERSATIONS[index];
  const example = examples[item.id];
  const [phrase, title, detail] = en ? example.en : example.es;
  const { turn } = example;
  const [question, answer] = en
    ? example.chat
    : [item.chat[turn].text, item.chat[turn + 1].text];
  const [start, end] = answer.split(phrase);
  const whatsapp = item.channel === "whatsapp";
  const Channel = whatsapp ? MessageCircle : Instagram;
  const Icon = item.intent === "good" ? CheckCircle2 : Flag;

  function step(delta: number) {
    const next = (index + delta + CONVERSATIONS.length) % CONVERSATIONS.length;
    setIndex(next);
    if (selectedId) onSelect(CONVERSATIONS[next]);
  }

  return (
    <div
      className={styles.examples}
      role="group"
      aria-label={en ? "Sample audits" : "Auditorías de ejemplo"}
    >
      <div className={styles.chat}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar aria-hidden className={styles.avatar}>
              <AvatarFallback className={styles.initials}>
                {item.name
                  .split(" ")
                  .map((part) => part[0])
                  .join("")}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <strong className="block text-[17px] leading-tight tracking-tight">
                {item.name}
              </strong>
              <div className={styles.meta}>
                <Channel aria-hidden size={14} />{" "}
                {whatsapp ? "WhatsApp" : "Instagram"} ·{" "}
                {en ? "Demo" : "Ejemplo"}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <span className={styles.index}>
              0{index + 1} / 0{CONVERSATIONS.length}
            </span>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className={styles.step}
              aria-label={
                en ? "Previous conversation" : "Conversación anterior"
              }
              onClick={() => step(-1)}
            >
              <ArrowLeft aria-hidden />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className={styles.step}
              aria-label={en ? "Next conversation" : "Conversación siguiente"}
              onClick={() => step(1)}
            >
              <ArrowRight aria-hidden />
            </Button>
          </div>
        </div>
        <div key={item.id} className={styles.messages}>
          <p className={styles.question}>
            <span className="sr-only">{item.name}. </span>
            {question}
          </p>
          <div className={styles.reply}>
            <p>
              <span className="sr-only">Bot. </span>
              {start}
              {end !== undefined && (
                <>
                  <mark>{phrase}</mark>
                  {end}
                </>
              )}
            </p>
            <span className={styles.bot}>
              <Bot size={22} aria-hidden />
            </span>
          </div>
        </div>
      </div>
      <div className={styles.analysis}>
        <Score
          key={item.id}
          label={en ? "Quality score" : "Puntaje de calidad"}
          score={item.score}
        />
        <button
          type="button"
          className={styles.finding}
          onClick={() => onSelect(item)}
          aria-expanded={item.id === selectedId}
        >
          <span className="flex items-center gap-2">
            <Icon size={19} aria-hidden />
            <strong>{title}</strong>
          </span>
          <span key={item.id} className={styles.explanation}>
            {detail}
          </span>
          <span className={styles.action}>
            {en ? "View evidence" : "Ver evidencia"}{" "}
            <ArrowDownRight size={18} aria-hidden />
          </span>
        </button>
      </div>
      <span role="status" className="sr-only">
        {item.name}. {title}. {detail} {item.score}/100.
      </span>
    </div>
  );
}
