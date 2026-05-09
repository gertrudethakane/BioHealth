import { NextResponse } from "next/server";

export async function POST() {
  const res = NextResponse.json({ success: true });
  res.cookies.delete("biohealth_token");
  res.cookies.delete("biohealth_role");
  res.cookies.delete("biohealth_user");
  return res;
}
