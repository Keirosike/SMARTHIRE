import "server-only";

type MeasuredOperation = "resume.analysis" | "resume.upload" | "company.logo.upload";

export function measureRequest(operation: MeasuredOperation, handler: (request: Request) => Promise<Response>) {
  return async (request: Request) => {
    const started = performance.now();
    let status = 500;
    try {
      const response = await handler(request);
      status = response.status;
      return response;
    } finally {
      console.info(JSON.stringify({ event: "request.complete", operation, status, durationMs: Math.round(performance.now() - started) }));
    }
  };
}
