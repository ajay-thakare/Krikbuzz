import { NextResponse } from "next/server";
import { errorResponse, readJson } from "@/server/http/errors";
import { login, loginSchema } from "@/server/auth/service";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const input = loginSchema.parse(await readJson(req));
    return NextResponse.json(await login(input));
  } catch (err) {
    return errorResponse(err);
  }
}