import { NextResponse } from "next/server";
import { errorResponse } from "@/server/http/errors";
import { listMatches } from "@/server/matches/service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ matches: await listMatches() });
  } catch (err) {
    return errorResponse(err);
  }
}

// route public, with no token needed. Fans should see matches before they log in