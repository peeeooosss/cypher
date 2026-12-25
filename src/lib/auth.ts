import { compare } from "bcryptjs";
import type { NextAuthOptions } from "next-auth";
import type { Session } from "next-auth";
import type { JWT } from "next-auth/jwt";
import CredentialsProvider from "next-auth/providers/credentials";
import { z } from "zod";
import { findAuthCandidates } from "@/lib/login-identifier";
import { authPrisma } from "@/lib/prisma";
import { isTransientPgError, withPgRetry } from "@/lib/db-retry";

const credentialsSchema = z.object({
  identifier: z.string().trim().min(3),
  password: z.string().min(8),
  profileId: z.string().optional(),
});

export const authOptions: NextAuthOptions = {
  session: {
    strategy: "jwt",
  },
  pages: {
    signIn: "/login",
  },
  providers: [
    CredentialsProvider({
      name: "Phone number or username and password",
      credentials: {
        identifier: { label: "Phone number or username", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const parsed = credentialsSchema.safeParse(credentials);

        if (!parsed.success) {
          return null;
        }

        const { identifier, password, profileId } = parsed.data;

        const candidates = await findAuthCandidates(identifier);

        if (candidates.length === 0) {
          return null;
        }

        let matched: typeof candidates;
        if (profileId) {
          const target = candidates.find((candidate) => candidate.id === profileId);
          if (!target?.passwordHash) {
            return null;
          }
          matched = (await compare(password, target.passwordHash)) ? [target] : [];
        } else {
          const selected: typeof candidates = [];
          for (const candidate of candidates) {
            if (candidate.passwordHash && (await compare(password, candidate.passwordHash))) {
              selected.push(candidate);
            }
          }
          matched = selected;
        }

        if (matched.length !== 1) {
          return null;
        }

        const user = matched[0];

        return {
          id: user.id,
          email: user.email,
          phone: user.phone,
          name: user.name,
          role: user.role,
          avatarUrl: user.avatarUrl,
          credentialsVersion: user.credentialsVersion,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.credentialsVersion = user.credentialsVersion;
        token.role = user.role;
        token.avatarUrl = user.avatarUrl;
        token.phone = user.phone;
        return token;
      }

      if (!token.id) return token;

      let current;
      try {
        current = await withPgRetry(() =>
          authPrisma.user.findUnique({
            where: { id: token.id },
            select: {
              role: true,
              avatarUrl: true,
              phone: true,
              isSuspended: true,
              credentialsVersion: true,
            },
          }),
        );
      } catch (error) {
        if (isTransientPgError(error)) return token;
        throw error;
      }

      if (
        !current ||
        current.isSuspended ||
        current.credentialsVersion !== token.credentialsVersion
      ) {
        return {} as JWT;
      }

      token.role = current.role;
      token.avatarUrl = current.avatarUrl;
      token.phone = current.phone;
      return token;
    },
    async session({ session, token }) {
      if (!token.id) {
        return {} as Session;
      }

      if (session.user) {
        if (token.id) {
          session.user.id = token.id;
        }

        if (token.role) {
          session.user.role = token.role;
        }

        if (token.avatarUrl) {
          session.user.avatarUrl = token.avatarUrl;
        }

        if (token.phone) {
          session.user.phone = token.phone;
        }
      }

      return session;
    },
  },
};