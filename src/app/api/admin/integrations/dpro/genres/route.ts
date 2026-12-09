import { z } from "zod";
import { handler, ok } from "@/server/http";
import { requireUser } from "@/server/auth";
import { connectDproMcp } from "@/server/integrations/dpro-mcp";

const resultSchema = z.object({ results: z.array(z.object({ id: z.union([z.string(), z.number()]), name: z.string() })) });

/** Genre lookup for the A-04 form: DPro genre ids are opaque, so admins search by name. */
export const GET = handler(async (req: Request) => {
  await requireUser("admin");
  const name = (new URL(req.url).searchParams.get("name") ?? "").trim().slice(0, 50);
  const client = await connectDproMcp();
  const parsed = resultSchema.parse(await client.callTool("search_genres_api_v1_genres_get", { limit: 20, ...(name ? { genre_name: name } : {}) }));
  return ok({ genres: parsed.results.map((g) => ({ id: String(g.id), name: g.name })) });
});
