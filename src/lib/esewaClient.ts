/** Browser side of the eSewa hand-off. No secrets here: the fields arrive already signed by the server. */

export const ESEWA_ACTIONS = ["https://rc-epay.esewa.com.np/api/epay/main/v2/form", "https://epay.esewa.com.np/api/epay/main/v2/form"];

/** Top-level POST to eSewa's payment page with the server-signed fields. Only the two known eSewa URLs are accepted. */
export function submitToEsewa(esewa: unknown): boolean {
  if (!esewa || typeof esewa !== "object") return false;
  const { action, fields } = esewa as { action?: unknown; fields?: unknown };
  if (typeof action !== "string" || !ESEWA_ACTIONS.includes(action)) return false;
  if (!fields || typeof fields !== "object") return false;
  const form = document.createElement("form");
  form.method = "POST";
  form.action = action;
  form.style.display = "none";
  for (const [name, value] of Object.entries(fields as Record<string, unknown>)) {
    if (typeof value !== "string") continue;
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = name;
    input.value = value;
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
  return true;
}
