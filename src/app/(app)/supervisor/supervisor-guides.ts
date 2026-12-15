import {
  CalendarCheck,
  ShoppingBag,
  CalendarDays,
  Headset,
  Shirt,
  Utensils,
} from "lucide-react";

export const guides = [
  {
    title: "Reservas",
    steps:
      "Confirmar día, hora y cantidad de personas\nConsultar disponibilidad antes de reservar",
    icon: CalendarCheck,
    name: "Reservas pendientes",
    objective: "agendar",
    emphasis: ["resolucion", "politica", "upsell"],
    source: "Agenda vigente, capacidad y condiciones de confirmación.",
    question: "Resérvame una mesa para dos",
    criterion:
      "Tratá «Reservame» y «Resérvame» como el mismo pedido. Citá el turno del cliente y señalá el paso pendiente. Una pregunta de disponibilidad o un pedido condicional no bastan. Si la reserva ya se confirmó o el cliente la canceló, cerrá la oportunidad.",
    example:
      "Si el agente pregunta la hora, queda una reserva pendiente. Si confirma las 21 y la agenda solo permite las 20, revisá la promesa. Sin agenda, dejá el horario por verificar.",
    json: '{"mesas": [{"hora": "20:00", "personas": 2}]}',
    file: "agenda.json",
  },
  {
    title: "Seguimiento comercial",
    steps:
      "Confirmar el total\nSi elige transferencia, informar el CBU autorizado",
    icon: ShoppingBag,
    name: "Compras sin concretar",
    objective: "leads",
    emphasis: ["upsell", "resolucion", "tiempo"],
    source: "Catálogo, medios de pago, CBU de cobro y plazos de seguimiento.",
    question: "Quiero comprar el combo. ¿Cómo te pago?",
    criterion:
      "Buscá una decisión de compra del cliente y revisá si el agente facilitó el siguiente paso. Si el pedido quedó abierto, indicá qué faltó y proponé una acción de seguimiento. Descartá consultas de precio, desistimientos y pedidos ya pagados.",
    example:
      "Si el agente responde solo con el precio, queda pendiente indicar cómo pagar. Sin una política de cobro, no infieras qué medio corresponde.",
    json: '{"medios_de_pago": ["tarjeta", "transferencia"]}',
    file: "cobros.json",
  },
  {
    title: "Gastronomía",
    steps: "Consultar la zona de entrega\nConfirmar el total con envío",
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
    steps: "Consultar modelo, talle y color\nVerificar stock antes de reservar",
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
    steps:
      "Identificar el motivo del reclamo\nDerivar si pide hablar con una persona",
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
    steps:
      "Identificar el servicio solicitado\nVerificar el horario antes de confirmar",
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
    `Mensaje de ejemplo para evaluar cuando corresponda: ${guide.question}`,
    guide.criterion,
    ...(guide.objective === "ventas" && guide.emphasis.includes("upsell")
      ? [
          "Si el cliente expresa intención de comprar y queda un paso abierto, identificá su mensaje y qué falta confirmar. Separá una consulta de precio de una decisión de compra.",
        ]
      : []),
    "Buscá señales de insatisfacción en la reacción del cliente a la respuesta. El silencio o un saludo aislado no alcanzan.",
    "Si queda un pedido explícito abierto, indicá quién debería retomarlo y cuándo según lo acordado o el manual. Sin plazo, dejalo por definir. Descartá oportunidades ya resueltas, canceladas o con rechazo de contacto.",
    "Indicá el mensaje del agente y el dato de la fuente que justifican el hallazgo. Si falta evidencia, señalá qué dato hace falta para verificarlo.",
  ].join("\n");
}
