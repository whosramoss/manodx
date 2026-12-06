const GEMINI_MODEL = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const CONTROL_CHAR = /[\u0000-\u001F\u007F]/;
const MAX_MODEL_LENGTH = 128;

export function assertGeminiModel(model: string): void {
  if (!GEMINI_MODEL.test(model)) {
    throw new Error('Invalid Gemini model name');
  }
}

export function assertModelName(model: string): void {
  if (model.length > MAX_MODEL_LENGTH || CONTROL_CHAR.test(model)) {
    throw new Error('Invalid model name');
  }
}
