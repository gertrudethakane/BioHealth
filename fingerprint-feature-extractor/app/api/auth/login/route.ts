import { NextRequest, NextResponse } from "next/server";
import { PYTHON_SERVER } from "@/lib/flask";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const response = await fetch(`${PYTHON_SERVER}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    const data = await response.json();

    if (!response.ok) {
      return NextResponse.json(data, { status: response.status });
    }

    const res = NextResponse.json({ success: true, username: data.username, role: data.role });

    // httpOnly cookie carries the JWT (not readable by JS — XSS-safe)
    res.cookies.set("biohealth_token", data.token, {
      httpOnly: true,
      sameSite: "lax",
      maxAge: data.expires_in,
      path: "/",
    });
    // Readable cookies for client-side UI (role display, nav)
    res.cookies.set("biohealth_role", data.role, {
      httpOnly: false,
      sameSite: "lax",
      maxAge: data.expires_in,
      path: "/",
    });
    res.cookies.set("biohealth_user", data.username, {
      httpOnly: false,
      sameSite: "lax",
      maxAge: data.expires_in,
      path: "/",
    });

    return res;
  } catch {
    return NextResponse.json(
      { error: "Could not connect to the server. Make sure the Python server is running." },
      { status: 502 }
    );
  }
}
