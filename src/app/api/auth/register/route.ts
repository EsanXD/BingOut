import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword, sanitizeUser, setSessionCookie } from "@/lib/auth";
import { createEmailUser, getUserByEmail } from "@/lib/store";

const RegisterSchema = z.object({
  email: z.string().email("Please enter a valid email address."),
  displayName: z
    .string()
    .min(2, "Display name must be at least 2 characters.")
    .max(32, "Display name must be 32 characters or less."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = RegisterSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? "Invalid sign-up details.";
    return NextResponse.json({ error: firstIssue }, { status: 400 });
  }

  const { email, displayName, password } = parsed.data;
  if (getUserByEmail(email)) {
    return NextResponse.json(
      { error: "An account with that email already exists. Try signing in instead." },
      { status: 409 }
    );
  }

  const passwordHash = hashPassword(password);
  const user = createEmailUser({ email, displayName, passwordHash });
  await setSessionCookie(user.id);

  return NextResponse.json({ user: sanitizeUser(user) }, { status: 201 });
}
