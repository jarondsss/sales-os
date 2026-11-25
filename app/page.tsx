import { auth, signIn, signOut } from "../auth";

export default async function Home() {
  const session = await auth();

  return (
    <main>
      <h1>Sales OS</h1>
      {session?.user?.email ? (
        <>
          <p>Login berhasil sebagai {session.user.email}.</p>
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
