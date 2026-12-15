import Link from "next/link";
import { improvementsHref } from "../../../improvements/links";
import { BookOpen, Download, FileJson, Sheet as SheetIcon } from "lucide-react";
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

import { downloadGuide, guideChats } from "./coaching";

export function ReportActions({
  audit,
  projectId,
}: {
  audit: Audit;
  projectId: string;
}) {
  const suggestions = audit.report.suggestions ?? [];
  const chats = guideChats(audit.report.conversations ?? []);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button asChild variant="outline" size="sm">
        <Link href={improvementsHref(projectId, "", [audit.id])}>
          <BookOpen aria-hidden /> Ver prompts
        </Link>
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm">
            <Download className="h-4 w-4" />
            Descargar
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {(chats.length > 0 || suggestions.length > 0) && (
            <DropdownMenuItem
              onSelect={() =>
                downloadGuide(audit.id, chats, suggestions, audit.provider)
              }
            >
              <BookOpen aria-hidden className="h-4 w-4" />
              Guía para mejorar el agente (.txt)
            </DropdownMenuItem>
          )}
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
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
