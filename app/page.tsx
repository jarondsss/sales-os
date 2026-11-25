import { auth, isAllowedEmail, signIn, signOut } from "../auth";
import SpkTargetForm from "./spk-target-form";
import LeadImportForm from "./lead-import-form";
import LeadIntentForm from "./lead-intent-form";

export default async function Home() {
  const session = await auth();

  return (
    <main>
      <h1>Sales OS</h1>
      {isAllowedEmail(session?.user?.email) ? (
        <>
          <p>Login berhasil sebagai {session?.user?.email}.</p>
          <SpkTargetForm />
          <LeadImportForm />
          <LeadIntentForm />
          <form action={async () => {
            "use server";
            await signOut({ redirectTo: "/" });
          }}>
            <button type="submit">Keluar</button>
          </form>
        </>
      ) : (
        <form action={async () => {
          "use server";
          await signIn("google", { redirectTo: "/" });
        }}>
          <button type="submit">Masuk dengan Google</button>
        </form>
      )}
    </main>
  );
}
