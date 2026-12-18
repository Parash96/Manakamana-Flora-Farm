export function waUrl(number: string, text: string): string {
  // encodeURIComponent throws URIError on lone surrogates; replace them with U+FFFD first.
  const safe = text.toWellFormed?.() ?? text;
  return `https://wa.me/${number}?text=${encodeURIComponent(safe)}`;
}

export function leadMessage(lead: { name: string; productName?: string; question: string }): string {
  const product = lead.productName?.trim();
  const question = lead.question?.trim();
  const topic = product && question ? `${product} — ${question}` : product || question || "";
  return `Hello Plant House Manakamana Nursery, I'm ${lead.name}. I'd like to inquire about: ${topic}.`;
}
