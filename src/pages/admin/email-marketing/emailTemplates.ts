// Modelos prontos de e-mail marketing, no visual UmbuLab (HTML compatível com Gmail, Outlook e telemóvel:
// tabelas, estilos inline, sem imagens externas). Sem métricas inventadas nem promessas de resultados.
// O rodapé legal com "Não quero receber mais e-mails" é acrescentado pelo servidor a cada envio.

export type EmailLanguage = 'pt-PT' | 'pt-BR';

export interface EmailTemplate {
  key: string;
  label: string;
  description: string;
  format: 'html';
  content: Record<EmailLanguage, { subject: string; body: string }>;
}

const CONTACTS = {
  phone: { 'pt-PT': { display: '+351 928 485 483', tel: '+351928485483' }, 'pt-BR': { display: '+55 77 99809-2910', tel: '+5577998092910' } },
  whatsappNumber: '351928485483',
  whatsappText: { 'pt-PT': 'Olá! Recebi o vosso e-mail da UmbuLab e gostaria de saber mais.', 'pt-BR': 'Olá! Recebi o e-mail da UmbuLab e gostaria de saber mais.' },
} as const;

const whatsappLink = (lang: EmailLanguage) => `https://wa.me/${CONTACTS.whatsappNumber}?text=${encodeURIComponent(CONTACTS.whatsappText[lang])}`;

interface RichEmail {
  lang: EmailLanguage;
  preheader: string;
  kicker: string;
  title: string;
  highlight: string;
  heroText: string;
  heroCta: string;
  greeting: string;
  intro: string[];
  sectionTitle: string;
  items: Array<{ title: string; text: string }>;
  ctaTitle: string;
  ctaText: string;
  signature: string;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Gera o HTML do e-mail no visual UmbuLab. */
export function buildRichEmail(e: RichEmail): string {
  const br = e.lang === 'pt-BR';
  const phone = CONTACTS.phone[e.lang];
  const items = e.items
    .map(
      (it, i) => `<tr><td style="padding:13px 15px;background:#f2f6f1;border-left:3px solid #548f4d;border-radius:5px;"><strong style="font-size:15px;color:#173f32;">${String(i + 1).padStart(2, '0')} &nbsp; ${esc(it.title)}</strong><p style="margin:5px 0 0;font-size:14px;line-height:1.5;color:#465b50;">${esc(it.text)}</p></td></tr><tr><td height="8"></td></tr>`
    )
    .join('\n');
  return `<!doctype html>
<html lang="${e.lang}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>UmbuLab</title>
</head>
<body style="margin:0;padding:0;background-color:#f0f3ef;font-family:Arial,Helvetica,sans-serif;color:#20352c;-webkit-text-size-adjust:100%;">
<div style="display:none;font-size:1px;color:#f0f3ef;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${esc(e.preheader)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f0f3ef;"><tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background-color:#ffffff;border-radius:16px;overflow:hidden;">
<tr><td style="padding:24px 32px;background-color:#ffffff;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td style="font-size:29px;font-weight:bold;letter-spacing:-1.4px;color:#134c38;">Umbu<span style="color:#478a42;">Lab</span><span style="color:#e4b83a;">.</span></td><td align="right" style="font-size:11px;letter-spacing:1px;font-weight:bold;color:#567062;">SOLUÇÕES DIGITAIS</td></tr></table></td></tr>
<tr><td style="background-color:#103d30;padding:36px 32px 38px;color:#ffffff;">
<p style="margin:0 0 16px;font-size:11px;font-weight:bold;letter-spacing:2px;color:#f4d36a;">${esc(e.kicker)}</p>
<h1 style="margin:0 0 16px;font-size:34px;line-height:1.15;letter-spacing:-1.2px;color:#ffffff;">${esc(e.title)} <span style="color:#f4d36a;">${esc(e.highlight)}</span></h1>
<p style="font-size:16px;line-height:1.65;color:#e2eee7;margin:0 0 26px;">${esc(e.heroText)}</p>
<table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td bgcolor="#f4d36a" style="border-radius:8px;"><a href="https://www.umbulab.com/" style="display:inline-block;padding:15px 23px;font-size:15px;font-weight:bold;color:#163d30;text-decoration:none;">${esc(e.heroCta)} &nbsp; &#8594;</a></td></tr></table>
</td></tr>
<tr><td style="padding:30px 32px 14px;">
<p style="margin:0 0 12px;font-size:16px;line-height:1.6;">${esc(e.greeting)}</p>
${e.intro.map((p) => `<p style="margin:0 0 15px;font-size:15px;line-height:1.7;color:#41554a;">${esc(p)}</p>`).join('\n')}
</td></tr>
<tr><td style="padding:14px 32px 4px;"><h2 style="font-size:21px;letter-spacing:-.4px;margin:0 0 14px;color:#163d30;">${esc(e.sectionTitle)}</h2>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
${items}
</table>
</td></tr>
<tr><td style="padding:26px 32px 32px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#e8f1e7;border-radius:10px;"><tr><td align="center" style="padding:25px 20px;">
<h2 style="font-size:23px;color:#173f32;margin:0 0 10px;">${esc(e.ctaTitle)}</h2><p style="font-size:15px;line-height:1.6;color:#41554a;margin:0 0 19px;">${esc(e.ctaText)}</p>
<table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td bgcolor="#25d366" style="border-radius:7px;"><a href="${esc(whatsappLink(e.lang))}" style="display:inline-block;padding:14px 23px;font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none;">Falar no WhatsApp &nbsp; &#8594;</a></td></tr></table>
<p style="margin:14px 0 0;font-size:14px;color:#41554a;">${br ? 'ou ligue' : 'ou ligue'} <a href="tel:${phone.tel}" style="color:#174f3a;font-weight:bold;text-decoration:none;">${phone.display}</a></p>
<p style="margin:6px 0 0;font-size:12px;color:#567062;">${br ? 'Ou responda diretamente a este e-mail.' : 'Ou responda diretamente a este e-mail.'}</p>
</td></tr></table></td></tr>
<tr><td style="padding:0 32px 26px;font-size:15px;line-height:1.6;color:#41554a;">${esc(e.signature).replace(/\n/g, '<br>')}</td></tr>
<tr><td align="center" style="background:#103d30;color:#d9e7dd;padding:24px 25px;">
<p style="margin:0 0 6px;font-size:21px;font-weight:bold;color:#ffffff;">UmbuLab<span style="color:#f4d36a;">.</span></p><p style="margin:0 0 10px;font-size:13px;line-height:1.5;">Tecnologia, criatividade e inteligência para o seu negócio.</p><a href="https://www.umbulab.com/" style="font-size:13px;color:#f4d36a;text-decoration:none;">umbulab.com</a>
</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

type Copy = Omit<RichEmail, 'lang'> & { subject: string };

function template(key: string, label: string, description: string, copy: Record<EmailLanguage, Copy>): EmailTemplate {
  const content = {} as EmailTemplate['content'];
  for (const lang of ['pt-PT', 'pt-BR'] as const) {
    const { subject, ...rest } = copy[lang];
    content[lang] = { subject, body: buildRichEmail({ ...rest, lang }) };
  }
  return { key, label, description, format: 'html', content };
}

const SIGN = { 'pt-PT': 'Com os melhores cumprimentos,\nLuis · UmbuLab', 'pt-BR': 'Um abraço,\nLuis · UmbuLab' };

export const EMAIL_TEMPLATES: EmailTemplate[] = [
  template('apresentacao', 'Apresentação UmbuLab', 'Todos os serviços: sites, marketing, IA e NFC.', {
    'pt-BR': {
      subject: 'Sua empresa merece ser encontrada',
      preheader: 'Sites profissionais, marketing digital e automação com IA para pequenos negócios.',
      kicker: 'TECNOLOGIA PARA PEQUENOS NEGÓCIOS',
      title: 'Sua empresa merece ser',
      highlight: 'encontrada.',
      heroText: 'Transforme sua presença digital em novas oportunidades de negócio com sites profissionais, marketing e automação inteligente.',
      heroCta: 'Conheça nossas soluções',
      greeting: 'Olá, tudo bem?',
      intro: [
        'Quando um cliente procura pelo seu produto ou serviço na internet, ele encontra a sua empresa ou acaba encontrando a concorrência?',
        'Na UmbuLab, ajudamos micro e pequenas empresas e profissionais autônomos a construir uma presença digital profissional, facilitar o contato com clientes e simplificar o dia a dia.',
      ],
      sectionTitle: 'O que podemos fazer pelo seu negócio',
      items: [
        { title: 'Sites e landing pages', text: 'Apresente seus serviços e facilite o contato de novos clientes.' },
        { title: 'Marketing digital e SEO', text: 'Melhore sua visibilidade, comunicação e presença nas redes sociais.' },
        { title: 'Automação com IA', text: 'Reduza tarefas repetitivas e otimize processos de atendimento e gestão.' },
        { title: 'Cartões digitais NFC e soluções personalizadas', text: 'Modernize seus contatos e encontre soluções ajustadas à sua realidade.' },
      ],
      ctaTitle: 'Vamos conversar sobre seu negócio?',
      ctaText: 'Conte o que você precisa. Podemos conversar sobre soluções digitais adequadas aos seus objetivos e ao seu orçamento.',
      signature: SIGN['pt-BR'],
    },
    'pt-PT': {
      subject: 'A sua empresa merece ser encontrada',
      preheader: 'Websites profissionais, marketing digital e automação com IA para pequenos negócios.',
      kicker: 'TECNOLOGIA PARA PEQUENOS NEGÓCIOS',
      title: 'A sua empresa merece ser',
      highlight: 'encontrada.',
      heroText: 'Transforme a sua presença digital em novas oportunidades de negócio com websites profissionais, marketing e automação inteligente.',
      heroCta: 'Conheça as nossas soluções',
      greeting: 'Olá, tudo bem?',
      intro: [
        'Quando um cliente procura o seu produto ou serviço na internet, encontra a sua empresa ou acaba por encontrar a concorrência?',
        'Na UmbuLab, ajudamos micro e pequenas empresas e profissionais independentes a construir uma presença digital profissional, facilitar o contacto com clientes e simplificar o dia a dia.',
      ],
      sectionTitle: 'O que podemos fazer pelo seu negócio',
      items: [
        { title: 'Websites e landing pages', text: 'Apresente os seus serviços e facilite o contacto de novos clientes.' },
        { title: 'Marketing digital e SEO', text: 'Melhore a sua visibilidade, comunicação e presença nas redes sociais.' },
        { title: 'Automação com IA', text: 'Reduza tarefas repetitivas e otimize processos de atendimento e gestão.' },
        { title: 'Cartões digitais NFC e soluções personalizadas', text: 'Modernize os seus contactos e encontre soluções ajustadas à sua realidade.' },
      ],
      ctaTitle: 'Vamos conversar sobre o seu negócio?',
      ctaText: 'Diga-nos do que precisa. Podemos conversar sobre soluções digitais adequadas aos seus objetivos e ao seu orçamento.',
      signature: SIGN['pt-PT'],
    },
  }),
  template('website', 'Website profissional', 'Para empresas sem site ou com um site antigo.', {
    'pt-BR': {
      subject: 'Um site profissional para a sua empresa',
      preheader: 'Site moderno, rápido e fácil de encontrar no Google.',
      kicker: 'SITES PROFISSIONAIS',
      title: 'Seu próximo cliente começa',
      highlight: 'pela internet.',
      heroText: 'Um site moderno, rápido e fácil de encontrar no Google, feito para transformar visitas em contatos.',
      heroCta: 'Ver como trabalhamos',
      greeting: 'Olá, tudo bem?',
      intro: [
        'Hoje, a maioria dos clientes pesquisa na internet antes de visitar ou entrar em contato com uma empresa. Um site bem feito passa confiança e facilita esse primeiro contato.',
        'Na UmbuLab, criamos sites para pequenas e médias empresas, cuidando de tudo para você.',
      ],
      sectionTitle: 'O que está incluído',
      items: [
        { title: 'Design profissional', text: 'Adaptado para celular e computador, com a identidade da sua marca.' },
        { title: 'Pensado para o Google', text: 'Textos e estrutura preparados para aparecer nas buscas (SEO).' },
        { title: 'Contato direto', text: 'Botões de telefone, WhatsApp e formulário em todas as páginas.' },
        { title: 'Tudo tratado por nós', text: 'Hospedagem, domínio e certificado de segurança por nossa conta.' },
      ],
      ctaTitle: 'Quer uma proposta sem compromisso?',
      ctaText: 'Fale com a gente e preparamos uma proposta adequada à sua empresa e ao seu orçamento.',
      signature: SIGN['pt-BR'],
    },
    'pt-PT': {
      subject: 'Um website profissional para a sua empresa',
      preheader: 'Website moderno, rápido e fácil de encontrar no Google.',
      kicker: 'WEBSITES PROFISSIONAIS',
      title: 'O seu próximo cliente começa',
      highlight: 'na internet.',
      heroText: 'Um website moderno, rápido e fácil de encontrar no Google, feito para transformar visitas em contactos.',
      heroCta: 'Ver como trabalhamos',
      greeting: 'Olá, tudo bem?',
      intro: [
        'Hoje, a maioria dos clientes pesquisa online antes de visitar ou contactar uma empresa. Um website bem feito transmite confiança e facilita esse primeiro contacto.',
        'Na UmbuLab, criamos websites para pequenas e médias empresas e tratamos de tudo por si.',
      ],
      sectionTitle: 'O que está incluído',
      items: [
        { title: 'Design profissional', text: 'Adaptado a telemóvel e computador, com a identidade da sua marca.' },
        { title: 'Pensado para o Google', text: 'Textos e estrutura preparados para aparecer nas pesquisas (SEO).' },
        { title: 'Contacto direto', text: 'Botões de telefone, WhatsApp e formulário em todas as páginas.' },
        { title: 'Tudo tratado por nós', text: 'Alojamento, domínio e certificado de segurança incluídos.' },
      ],
      ctaTitle: 'Quer uma proposta sem compromisso?',
      ctaText: 'Fale connosco e preparamos uma proposta adequada à sua empresa e ao seu orçamento.',
      signature: SIGN['pt-PT'],
    },
  }),
  template('diagnostico', 'Diagnóstico digital gratuito', 'Análise gratuita da presença online, em PDF.', {
    'pt-BR': {
      subject: 'Diagnóstico digital gratuito da sua empresa',
      preheader: 'Veja como a sua empresa aparece no Google, sem custo e sem compromisso.',
      kicker: 'DIAGNÓSTICO GRATUITO',
      title: 'Como os clientes veem',
      highlight: 'a sua empresa?',
      heroText: 'Fazemos uma análise gratuita da sua presença digital e enviamos um relatório em PDF com sugestões práticas.',
      heroCta: 'Conhecer a UmbuLab',
      greeting: 'Olá, tudo bem?',
      intro: [
        'Estamos oferecendo para empresas da sua região um diagnóstico digital gratuito, sem nenhum compromisso.',
        'O relatório usa linguagem clara e mostra o que já está bom e o que pode melhorar para receber mais contatos.',
      ],
      sectionTitle: 'O que analisamos',
      items: [
        { title: 'Google e Google Maps', text: 'Como a empresa aparece quando os clientes pesquisam.' },
        { title: 'Site', text: 'Velocidade, segurança e funcionamento no celular, se houver site.' },
        { title: 'Informações de contato', text: 'Se telefone, endereço e horário estão fáceis de encontrar.' },
        { title: 'Melhorias práticas', text: 'Pontos simples para atrair mais clientes, por ordem de prioridade.' },
      ],
      ctaTitle: 'Quer receber o seu diagnóstico?',
      ctaText: 'Mande uma mensagem ou responda a este e-mail com "Quero o diagnóstico".',
      signature: SIGN['pt-BR'],
    },
    'pt-PT': {
      subject: 'Diagnóstico digital gratuito da sua empresa',
      preheader: 'Veja como a sua empresa aparece no Google, sem custo e sem compromisso.',
      kicker: 'DIAGNÓSTICO GRATUITO',
      title: 'Como é que os clientes veem',
      highlight: 'a sua empresa?',
      heroText: 'Fazemos uma análise gratuita da sua presença digital e enviamos um relatório em PDF com sugestões práticas.',
      heroCta: 'Conhecer a UmbuLab',
      greeting: 'Olá, tudo bem?',
      intro: [
        'Estamos a oferecer a empresas da sua zona um diagnóstico digital gratuito, sem qualquer compromisso.',
        'O relatório usa linguagem clara e mostra o que já está bem e o que pode melhorar para receber mais contactos.',
      ],
      sectionTitle: 'O que analisamos',
      items: [
        { title: 'Google e Google Maps', text: 'Como a empresa aparece quando os clientes pesquisam.' },
        { title: 'Website', text: 'Velocidade, segurança e funcionamento no telemóvel, se existir website.' },
        { title: 'Informações de contacto', text: 'Se o telefone, a morada e o horário são fáceis de encontrar.' },
        { title: 'Melhorias práticas', text: 'Pontos simples para atrair mais clientes, por ordem de prioridade.' },
      ],
      ctaTitle: 'Quer receber o seu diagnóstico?',
      ctaText: 'Envie-nos uma mensagem ou responda a este e-mail com "Quero o diagnóstico".',
      signature: SIGN['pt-PT'],
    },
  }),
  template('marketing', 'Marketing digital e redes sociais', 'Perfil no Google, redes sociais e anúncios.', {
    'pt-BR': {
      subject: 'Mais clientes pelo Google e pelas redes sociais',
      preheader: 'Marketing digital acompanhado de perto, sem complicação.',
      kicker: 'MARKETING DIGITAL',
      title: 'Mais clientes pelo Google e',
      highlight: 'pelas redes sociais.',
      heroText: 'Cuidamos da presença online da sua empresa com um trabalho acompanhado de perto e sem complicação.',
      heroCta: 'Conheça nossas soluções',
      greeting: 'Olá, tudo bem?',
      intro: [
        'Ajudamos empresas locais a atrair mais clientes pela internet, com ações simples, constantes e com orçamento definido por você.',
      ],
      sectionTitle: 'Como podemos ajudar',
      items: [
        { title: 'Perfil no Google', text: 'Google Meu Negócio completo, atualizado e com boas fotos.' },
        { title: 'Redes sociais', text: 'Posts frequentes no Instagram e no Facebook com a sua identidade.' },
        { title: 'Anúncios', text: 'Campanhas no Google e no Meta com orçamento definido por você.' },
        { title: 'Relatório mensal', text: 'Um resumo simples do que foi feito e dos resultados.' },
      ],
      ctaTitle: 'Vamos montar um plano sob medida?',
      ctaText: 'Conte um pouco sobre o seu negócio e sugerimos um plano adequado aos seus objetivos.',
      signature: SIGN['pt-BR'],
    },
    'pt-PT': {
      subject: 'Mais clientes através do Google e das redes sociais',
      preheader: 'Marketing digital acompanhado de perto, sem complicações.',
      kicker: 'MARKETING DIGITAL',
      title: 'Mais clientes através do Google e',
      highlight: 'das redes sociais.',
      heroText: 'Tratamos da presença online da sua empresa com um trabalho acompanhado de perto e sem complicações.',
      heroCta: 'Conheça as nossas soluções',
      greeting: 'Olá, tudo bem?',
      intro: [
        'Ajudamos empresas locais a atrair mais clientes através da internet, com ações simples, regulares e com orçamento definido por si.',
      ],
      sectionTitle: 'Como podemos ajudar',
      items: [
        { title: 'Perfil no Google', text: 'Google Meu Negócio completo, atualizado e com boas fotografias.' },
        { title: 'Redes sociais', text: 'Publicações regulares no Instagram e no Facebook com a sua identidade.' },
        { title: 'Anúncios', text: 'Campanhas no Google e no Meta com orçamento definido por si.' },
        { title: 'Relatório mensal', text: 'Um resumo simples do que foi feito e dos resultados.' },
      ],
      ctaTitle: 'Vamos preparar um plano à medida?',
      ctaText: 'Fale-nos um pouco do seu negócio e sugerimos um plano adequado aos seus objetivos.',
      signature: SIGN['pt-PT'],
    },
  }),
];
