import { glReportLine } from "@/features/marketing";

/** Takes the short note WebKit browsers send about the home page's black hole and writes it to the server log. */
export async function POST(request: Request) {
  const line = glReportLine(await request.text().catch(() => ""), request.headers.get("user-agent") ?? "");
  if (line) console.log(line);
  return new Response(null, { status: 204 });
}
