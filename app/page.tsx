import { auth, isAllowedEmail, signIn, signOut } from "../auth";
import { IconLogout } from "@tabler/icons-react";
import CrmWorkspace from "./crm-workspace";

export default async function Home() {
  const session = await auth();
  const email = session?.user?.email;

  if (email && isAllowedEmail(email)) {
    return <CrmWorkspace email={email} signOutControl={<form action={async () => {
      "use server";
      await signOut({ redirectTo: "/" });
    }}><button type="submit" aria-label="Keluar" title="Keluar"><IconLogout size={16} aria-hidden="true" /><span>Keluar</span></button></form>} />;
  }

  return <main className="login-page">
    <div className="surface">
      <h1>Sales OS</h1>
      <form action={async () => {
        "use server";
        await signIn("google", { redirectTo: "/" });
      }}><button className="button" type="submit">Masuk dengan Google</button></form>
    </div>
  </main>;
}
