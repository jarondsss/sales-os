import { IconInnerShadowTop } from "@tabler/icons-react";

export type ChangeNotice = { text: string; failed?: boolean };

export function LoadingOverlay({ label = "Memuat halaman…" }: { label?: string } = {}) {
  return (
    <div className="page-loading" role="status">
      <IconInnerShadowTop size={44} aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

export default function Loading() {
  return <>
    <div className="workspace" aria-hidden="true" inert>
      <aside className="sidebar"><div className="brand"><IconInnerShadowTop size={23} /><span>Sales OS</span></div></aside>
      <header className="workspace-header">Sales OS</header>
      <main className="workspace-main"><div className="workspace-content"><div className="surface">Memuat halaman…</div></div></main>
    </div>
    <LoadingOverlay />
  </>;
}
