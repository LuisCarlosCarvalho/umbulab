/** Número só com dígitos e indicativo, para abrir o WhatsApp do próprio administrador (wa.me). */
export function whatsappNumber(phone: string | null | undefined, country: 'PT' | 'BR'): string | null {
  if (!phone) return null;
  const d = phone.replace(/\D/g, '');
  if (!d) return null;
  if (phone.trim().startsWith('+')) return d;
  if (d.startsWith('00')) return d.slice(2);
  if (country === 'PT' && d.length === 9) return `351${d}`;
  if (country === 'BR' && (d.length === 10 || d.length === 11)) return `55${d}`;
  return d;
}

export function mailtoLink(email: string, subject: string, body: string): string {
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function whatsappLink(number: string, text: string): string {
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}
