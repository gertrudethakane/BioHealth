import { NextRequest } from "next/server";

export const PYTHON_SERVER = process.env.PYTHON_SERVER_URL || "http://localhost:5000";

const ROLE_RANK: Record<string, number> = {
  first_responder: 0,
  nurse:           1,
  admin:           2,
};

/** Extract the JWT from the incoming request's httpOnly cookie and return it as a Bearer header. */
export function authHeaders(request: NextRequest): HeadersInit {
  const token = request.cookies.get("biohealth_token")?.value;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** Return true if the caller's role meets the minimum required role. */
export function hasRole(request: NextRequest, minRole: string): boolean {
  const role = request.cookies.get("biohealth_role")?.value ?? "";
  return (ROLE_RANK[role] ?? -1) >= (ROLE_RANK[minRole] ?? 0);
}
