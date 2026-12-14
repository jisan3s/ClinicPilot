import Link from "next/link";
import { cookies } from "next/headers";
import { API_URL, COOKIE } from "@/lib/api";

export async function AuthAction() {
  const token = (await cookies()).get(COOKIE)?.value;
  let signedIn = false;
  if (token) {
    const response = await fetch(`${API_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    }).catch(() => null);
    signedIn = response?.ok ?? false;
  }
  return (
    <Link className="button" href={signedIn ? "/leads" : "/login"}>
      {signedIn ? "View Dashboard" : "Login"}
    </Link>
  );
}
