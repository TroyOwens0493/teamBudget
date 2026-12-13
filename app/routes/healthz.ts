/**
 * GET /healthz: lets the host and the deploy workflow check that the server is
 * up and which commit it runs. APP_VERSION is set when the Docker image is built.
 */
export function loader() {
  return Response.json(
    { status: "ok", version: process.env.APP_VERSION ?? "dev" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
