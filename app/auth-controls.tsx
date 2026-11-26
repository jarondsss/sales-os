"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { IconLogout } from "@tabler/icons-react";

export function AuthSubmit({ logout = false }: { logout?: boolean }) {
  const { pending } = useFormStatus();
  return <button className="button" type="submit" disabled={pending} aria-busy={pending}>
    {pending ? (logout ? "Keluar…" : "Menghubungkan…") : (logout ? "Keluar" : "Masuk dengan Google")}
  </button>;
}

export function LogoutControl({ action }: { action: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  return <AlertDialog.Root open={open} onOpenChange={setOpen}>
    <AlertDialog.Trigger asChild><button type="button" aria-label="Keluar" title="Keluar"><IconLogout size={16} aria-hidden="true" /><span>Keluar</span></button></AlertDialog.Trigger>
    <AlertDialog.Portal>
      <AlertDialog.Overlay data-slot="alert-dialog-overlay" />
      <AlertDialog.Content data-slot="alert-dialog-content">
        <AlertDialog.Title data-slot="alert-dialog-title">Keluar dari Sales OS?</AlertDialog.Title>
        <AlertDialog.Description data-slot="alert-dialog-description">Sesi ini akan diakhiri. Masuk kembali dengan Google untuk membuka workspace.</AlertDialog.Description>
        <form action={action} className="alert-dialog-actions logout-actions">
          <AlertDialog.Cancel asChild><button type="button" autoFocus>Batal</button></AlertDialog.Cancel>
          <AuthSubmit logout />
        </form>
      </AlertDialog.Content>
    </AlertDialog.Portal>
  </AlertDialog.Root>;
}
