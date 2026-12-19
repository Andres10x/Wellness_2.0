// The browser Prompt API is optional. Never substitute a remote service.
type Availability =
  "available" | "downloadable" | "downloading" | "unavailable";
const options = {
  expectedInputs: [{ type: "text", languages: ["en"] }],
  expectedOutputs: [{ type: "text", languages: ["en"] }],
};
type DeviceModel = {
  availability(config: typeof options): Promise<Availability>;
  create(
    config: typeof options & {
      initialPrompts: { role: "system"; content: string }[];
      signal: AbortSignal;
    },
  ): Promise<{
    prompt(
      input: string,
      options: { signal: AbortSignal; responseConstraint: object },
    ): Promise<string>;
    destroy(): void;
  }>;
};
function model() {
  return (window as Window & { LanguageModel?: DeviceModel }).LanguageModel;
}

export async function deviceAvailability(): Promise<Availability> {
  try {
    return (await model()?.availability(options)) ?? "unavailable";
  } catch {
    return "unavailable";
  }
}

export async function createDeviceSession(
  instructions: string,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  // Isolate every request, including across users and features.
  return model()?.create({
    ...options,
    signal,
    initialPrompts: [{ role: "system", content: instructions }],
  });
}
