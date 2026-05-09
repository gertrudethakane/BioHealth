import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

const FLASK = process.env.FLASK_URL ?? "http://localhost:5000";

export async function GET(req: NextRequest) {
  const token = (await cookies()).get("biohealth_token")?.value;
  if (!token) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });

  const { searchParams } = req.nextUrl;
  const qs = searchParams.toString();

  const upstream = await fetch(`${FLASK}/api/history${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });

  const data = await upstream.json();
  return NextResponse.json(data, { status: upstream.status });
}
