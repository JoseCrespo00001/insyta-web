import { Download, FileJson, Sheet as SheetIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";

import { downloadAuditCsv, downloadAuditJson } from "@/lib/projects/export";
import type { Audit } from "@/lib/projects/types";

export function ReportActions({ audit }: { audit: Audit }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm">
            <Download className="h-4 w-4" />
            Descargar
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            onClick={() => {
              downloadAuditJson(audit);
              toast.success("Descargando reporte (JSON)");
            }}
          >
            <FileJson className="h-4 w-4" />
            Reporte (JSON)
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              downloadAuditCsv(audit);
              toast.success("Descargando conversaciones (CSV)");
            }}
          >
            <SheetIcon className="h-4 w-4" />
            Conversaciones (CSV)
          </DropdownMenuItem>
          <DropdownMenuItem disabled>
            Archivar y eliminar aún no están disponibles
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
