"use client";

import { Printer } from "lucide-react";
import { adminButton } from "@/components/admin/ui/Button";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className={adminButton({ variant: "primary" })}>
      <Printer aria-hidden="true" className="h-4 w-4" />
      Yazdır / PDF
    </button>
  );
}
