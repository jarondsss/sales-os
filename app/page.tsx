import { auth, isAllowedEmail, signIn, signOut } from "../auth";
import { IconInnerShadowTop } from "@tabler/icons-react";
import { AuthSubmit, LogoutControl } from "./auth-controls";
import CrmWorkspace from "./crm-workspace";

export default async function Home() {
  const session = await auth();
  const email = session?.user?.email;

  if (email && isAllowedEmail(email)) {
    return <CrmWorkspace email={email} signOutControl={<LogoutControl action={async () => {
      "use server";
      await signOut({ redirectTo: "/" });
    }} />} />;
  }

  return <main className="login-page">
    <section className="login-panel" aria-labelledby="login-title">
      <div className="login-brand"><IconInnerShadowTop size={28} aria-hidden="true" /><span>Sales OS</span></div>
      <h1 id="login-title">Siap lanjut<br />follow-up?</h1>
      <p className="login-description">Prospek, pipeline, dan tindak lanjut penjualan dalam satu workspace.</p>
      <form action={async () => {
        "use server";
        await signIn("google", { redirectTo: "/" });
      }}><AuthSubmit /></form>
      <p className="login-access">Gunakan akun Google yang sudah diberi akses.</p>
    </section>
  </main>;
}
