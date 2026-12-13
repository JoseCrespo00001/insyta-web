import type { EmphasisOption } from "./types";

export const OBJECTIVES = [
  { key: "todos", label: "Todos los objetivos" },
  { key: "leads", label: "Captar posibles clientes" },
  { key: "ventas", label: "Cerrar ventas" },
  { key: "awareness", label: "Dar a conocer la marca" },
  { key: "soporte", label: "Resolver consultas" },
  { key: "agendar", label: "Confirmar reservas" },
];

export const EMPHASIS_OPTIONS: (EmphasisOption & { question: string })[] = [
  {
    key: "resolucion",
    label: "Resolución",
    question: "¿Resolvió el pedido o quedó un paso pendiente?",
  },
  {
    key: "politica",
    label: "Políticas del negocio",
    question: "¿Respetó las condiciones y los datos vigentes?",
  },
  {
    key: "tono",
    label: "Tono",
    question: "¿El agente adaptó su respuesta al cliente?",
  },
  {
    key: "satisfaccion",
    label: "Satisfacción estimada",
    question: "¿Cómo terminó la charla para el cliente?",
  },
  {
    key: "frustracion",
    label: "Frustración",
    question: "¿El cliente tuvo que repetir su pedido?",
  },
  {
    key: "escalacion",
    label: "Derivación a una persona",
    question: "¿Pidió ayuda cuando correspondía?",
  },
  {
    key: "tiempo",
    label: "Tiempo de respuesta",
    question:
      "¿Hubo demoras o pasos innecesarios? Revisá los horarios antes de afirmar un atraso.",
  },
  {
    key: "scope",
    label: "Límites del agente",
    question: "¿Prometió algo fuera de sus atribuciones?",
  },
  {
    key: "upsell",
    label: "Oportunidades de venta",
    question: "¿Quedó una intención de compra sin concretar?",
  },
];
