import { CalendarDays, Shirt, Utensils } from "lucide-react";

export const guides = [
  {
    title: "Gastronomía",
    icon: Utensils,
    name: "Menú y entregas",
    objective: "ventas",
    emphasis: ["resolucion", "tiempo"],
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
    emphasis: ["resolucion", "scope"],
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
    title: "Otro rubro",
    icon: CalendarDays,
    name: "Consultas y reservas",
    objective: "agendar",
    emphasis: ["resolucion", "tono"],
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
    guide.question,
    guide.criterion,
    "Indicá el mensaje del agente y el dato de la fuente que justifican el hallazgo. Si falta evidencia, señalá qué dato hace falta para verificarlo.",
  ].join("\n");
}
