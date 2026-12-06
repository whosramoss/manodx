export function redactSecrets(message: string): string {
  return message.replace(/key=[^&\s]+/g, 'key=***');
}
