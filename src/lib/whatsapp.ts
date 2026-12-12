export function waUrl(number: string, text: string): string {
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

export function leadMessage(lead: { name: string; productName?: string; question: string }): string {
  const product = lead.productName?.trim();
  const question = lead.question?.trim();
  const topic = product && question ? `${product} — ${question}` : product || question || "";
  return `Hello Manakamana Flora Farm, I'm ${lead.name}. I'd like to inquire about: ${topic}.`;
}
