/** V4 resolveInteraction 的应答形状；permission 与 userInput 共用。 */
export interface InteractionAnswer {
  optionId?: string;
  freeText?: string;
  action?: "accept" | "decline" | "cancel";
  content?: Record<string, unknown>;
}
