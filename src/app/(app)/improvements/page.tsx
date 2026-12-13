import { Suspense } from "react";
import type { Metadata } from "next";

import { ImprovementsView } from "./improvements-view";

export const metadata: Metadata = {
  title: "Mejoras",
};

export default function ImprovementsPage() {
  return (
    <Suspense fallback={<p role="status">Cargando mejoras…</p>}>
      <ImprovementsView />
    </Suspense>
  );
}
