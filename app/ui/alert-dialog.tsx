"use client";

import type { ReactNode } from "react";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { Button } from "./dashboard";

// Adapted from shadcn/ui's Radix Alert Dialog. See LICENSE.shadcn.md.
export function ConfirmDialog({ open, onOpenChange, trigger, title, description, busy, children }: {
  open: boolean; onOpenChange: (open: boolean) => void; trigger: string; title: string; description: string; busy?: boolean; children: ReactNode;
}) {
  return <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
    <AlertDialog.Trigger asChild><Button type="button" variant="outline" className="danger-trigger" disabled={busy}>{trigger}</Button></AlertDialog.Trigger>
    <AlertDialog.Portal>
      <AlertDialog.Overlay data-slot="alert-dialog-overlay" />
      <AlertDialog.Content data-slot="alert-dialog-content" onEscapeKeyDown={(event) => { if (busy) event.preventDefault(); }}>
        <div className="alert-dialog-header">
          <AlertDialog.Title data-slot="alert-dialog-title">{title}</AlertDialog.Title>
          <AlertDialog.Description data-slot="alert-dialog-description">{description}</AlertDialog.Description>
        </div>
        {children}
      </AlertDialog.Content>
    </AlertDialog.Portal>
  </AlertDialog.Root>;
}

export function ConfirmCancel({ disabled }: { disabled?: boolean }) {
  return <AlertDialog.Cancel asChild><Button type="button" variant="outline" disabled={disabled}>Kembali</Button></AlertDialog.Cancel>;
}
