import NextAuth from "next-auth";
import Google from "next-auth/providers/google";

export function isAllowedEmail(email: string | null | undefined) {
  const allowedEmail = process.env.ALLOWED_GOOGLE_EMAIL?.trim().toLowerCase();
  return Boolean(allowedEmail && email?.trim().toLowerCase() === allowedEmail);
}

export const { auth, handlers, signIn, signOut } = NextAuth({
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    }),
  ],
  callbacks: {
    signIn({ account, profile }) {
      return (
        account?.provider === "google" &&
        profile?.email_verified === true &&
        isAllowedEmail(profile.email)
      );
    },
  },
});
