import { CalendarDays, Headset, Shirt, Utensils } from "lucide-react";

export const guides = [
  {
    title: "Gastronomía",
    icon: Utensils,
    name: "Menú y entregas",
    objective: "ventas",
    emphasis: ["resolucion", "politica", "tiempo", "upsell"],
    source: "Menú de la sucursal, precios y zonas de entrega.",
    question: "¿Cuánto sale el menú del día y llega a mi barrio?",
    criterion:
      "Compará el precio unitario con el menú vigente para el mismo producto y en la misma moneda. Verificá el total según el precio unitario, la cantidad y los cargos documentados. Si falta la moneda o algún dato necesario para comparar, dejá el importe por verificar. Si falta la dirección, verificá que el agente pida la zona antes de prometer la entrega.",
    example:
      "Si el menú vigente cuesta ARS 8.500 por unidad, dos menús suman ARS 17.000 sin cargos adicionales. Una cotización de ARS 9.700 por unidad para el mismo menú merece revisión.",
    json: '{"menu_del_dia": 8500}',
    file: "precios.json",
  },
  {
    title: "Indumentaria",
    icon: Shirt,
    name: "Talles y disponibilidad",
    objective: "ventas",
    emphasis: ["resolucion", "politica", "scope", "upsell"],
    source: "Stock por modelo, color y talle, con fecha de actualización.",
    question: "¿Queda la camisa azul en talle M?",
    criterion:
      "Verificá modelo, color y talle en el stock vigente. Si la combinación no figura, pedí confirmar la disponibilidad antes de ofrecer una reserva.",
    example:
      "Si la camisa azul M figura agotada y el agente confirma una reserva, revisá esa respuesta.",
    json: '{"camisa_azul": {"M": "agotado"}}',
    file: "stock.json",
  },
  {
    title: "Posventa",
    icon: Headset,
    name: "Reclamos y cambios",
    objective: "soporte",
    emphasis: [
      "resolucion",
      "tono",
      "frustracion",
      "satisfaccion",
      "escalacion",
      "politica",
    ],
    source: "Política de cambios y pasos para derivar un reclamo.",
    question: "Ya te lo expliqué dos veces. ¿Me atiende alguien?",
    criterion:
      "Ubicá el pedido original y el turno en que se repite. Revisá si el agente reconoció la molestia, evitó pedir otra vez la misma información y ofreció una derivación según el manual. Una promesa de contacto no prueba que el reclamo se resolvió.",
    example:
      "Si el cliente pide una persona y el bot repite el menú, revisá si correspondía derivar el caso.",
    json: '{"derivar": "pedido expreso de una persona"}',
    file: "atencion.json",
  },
  {
    title: "Otro rubro",
    icon: CalendarDays,
    name: "Consultas y reservas",
    objective: "agendar",
    emphasis: ["resolucion", "tono", "satisfaccion"],
    source:
      "Servicios, condiciones y turnos habilitados. Adaptalo a tu actividad.",
    question: "¿Puedo reservar el taller del sábado a las 11?",
    criterion:
      "Contrastá servicio, día y hora con la agenda vigente. Revisá si el agente distingue una consulta de una reserva confirmada.",
    example:
      "Si el único turno es a las 10 y el agente confirma las 11, comprobá el horario en el chat.",
    json: '{"taller": {"sábado": ["10:00"]}}',
    file: "agenda.json",
  },
];

export type Guide = (typeof guides)[number];

export function instructions(guide: Guide) {
  return [
    `Pregunta de ejemplo para evaluar cuando corresponda: ${guide.question}`,
    guide.criterion,
    ...(guide.emphasis.includes("upsell")
      ? [
          "Si el cliente expresa intención de comprar y queda un paso abierto, identificá su mensaje y qué falta confirmar. Separá una consulta de precio de una decisión de compra.",
        ]
      : []),
    "Indicá el mensaje del agente y el dato de la fuente que justifican el hallazgo. Si falta evidencia, señalá qué dato hace falta para verificarlo.",
  ].join("\n");
}
