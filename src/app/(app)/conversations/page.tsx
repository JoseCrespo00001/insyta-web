import { Suspense } from "react";
import type { Metadata } from "next";

import { ConversationsView } from "./conversations-view";

export const metadata: Metadata = {
  title: "Conversaciones",
};

export default function ConversationsPage() {
  return (
    <Suspense fallback={<p role="status">Cargando conversaciones…</p>}>
      <ConversationsView />
    </Suspense>
  );
}
