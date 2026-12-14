// Modelos prontos de e-mail marketing (formato texto, no visual UmbuLab).
// Sem métricas inventadas nem promessas de resultados: só a oferta e um convite para responder.

export type EmailLanguage = 'pt-PT' | 'pt-BR';

export interface EmailTemplate {
  key: string;
  label: string;
  description: string;
  content: Record<EmailLanguage, { subject: string; body: string }>;
}

const SIGNATURE: Record<EmailLanguage, string> = {
  'pt-PT': 'Com os melhores cumprimentos,\nLuis\nUmbuLab · SEO & Performance\nhttps://www.umbulab.com',
  'pt-BR': 'Um abraço,\nLuis\nUmbuLab · SEO & Performance\nhttps://www.umbulab.com',
};

export const EMAIL_TEMPLATES: EmailTemplate[] = [
  {
    key: 'website',
    label: 'Website profissional',
    description: 'Para empresas sem site ou com um site antigo.',
    content: {
      'pt-PT': {
        subject: 'Um website profissional para a sua empresa',
        body: `Olá,

Sou o Luis, da UmbuLab. Ajudamos pequenas e médias empresas a ter um website moderno, rápido e fácil de encontrar no Google.

Hoje, a maioria dos clientes pesquisa online antes de visitar ou contactar uma empresa. Um website bem feito transmite confiança e facilita esse primeiro contacto.

O que incluímos:
• Design profissional, adaptado a telemóvel e computador
• Textos e estrutura pensados para o Google (SEO)
• Botões de contacto direto: telefone, WhatsApp e formulário
• Alojamento, domínio e certificado de segurança tratados por nós

Se fizer sentido, posso preparar uma proposta sem compromisso para a sua empresa. Basta responder a este e-mail.

${SIGNATURE['pt-PT']}`,
      },
      'pt-BR': {
        subject: 'Um site profissional para a sua empresa',
        body: `Olá,

Sou o Luis, da UmbuLab. Ajudamos pequenas e médias empresas a ter um site moderno, rápido e fácil de encontrar no Google.

Hoje, a maioria dos clientes pesquisa na internet antes de visitar ou entrar em contato com uma empresa. Um site bem feito passa confiança e facilita esse primeiro contato.

O que está incluído:
• Design profissional, adaptado para celular e computador
• Textos e estrutura pensados para o Google (SEO)
• Botões de contato direto: telefone, WhatsApp e formulário
• Hospedagem, domínio e certificado de segurança por nossa conta

Se fizer sentido, posso preparar uma proposta sem compromisso para a sua empresa. É só responder a este e-mail.

${SIGNATURE['pt-BR']}`,
      },
    },
  },
  {
    key: 'diagnostico',
    label: 'Diagnóstico digital gratuito',
    description: 'Oferta de uma análise gratuita da presença online.',
    content: {
      'pt-PT': {
        subject: 'Diagnóstico digital gratuito da sua empresa',
        body: `Olá,

Sou o Luis, da UmbuLab. Estamos a oferecer a empresas da sua zona um diagnóstico digital gratuito, sem qualquer compromisso.

Analisamos:
• Como a empresa aparece no Google e no Google Maps
• A velocidade e a segurança do website, se existir
• Se os clientes encontram facilmente o telefone, a morada e o horário
• Pontos simples a melhorar para receber mais contactos

Enviamos o resultado num relatório em PDF, com linguagem clara e sugestões práticas.

Se quiser receber o seu, basta responder a este e-mail com "Quero o diagnóstico".

${SIGNATURE['pt-PT']}`,
      },
      'pt-BR': {
        subject: 'Diagnóstico digital gratuito da sua empresa',
        body: `Olá,

Sou o Luis, da UmbuLab. Estamos oferecendo para empresas da sua região um diagnóstico digital gratuito, sem nenhum compromisso.

Analisamos:
• Como a empresa aparece no Google e no Google Maps
• A velocidade e a segurança do site, se houver
• Se os clientes encontram fácil o telefone, o endereço e o horário
• Pontos simples para melhorar e receber mais contatos

Enviamos o resultado em um relatório em PDF, com linguagem clara e sugestões práticas.

Se quiser receber o seu, é só responder a este e-mail com "Quero o diagnóstico".

${SIGNATURE['pt-BR']}`,
      },
    },
  },
  {
    key: 'marketing',
    label: 'Marketing digital e redes sociais',
    description: 'Gestão de redes sociais, Google e anúncios.',
    content: {
      'pt-PT': {
        subject: 'Mais clientes através do Google e das redes sociais',
        body: `Olá,

Sou o Luis, da UmbuLab. Ajudamos empresas locais a atrair mais clientes através da internet, com um trabalho acompanhado de perto e sem complicações.

Podemos tratar de:
• Perfil no Google (Google Meu Negócio) completo e atualizado
• Publicações regulares no Instagram e no Facebook
• Campanhas de anúncios com orçamento definido por si
• Relatório mensal simples, com o que foi feito e os resultados

Gostaria de conhecer melhor o seu negócio e sugerir um plano à medida. Se tiver interesse, responda a este e-mail e combinamos uma conversa rápida.

${SIGNATURE['pt-PT']}`,
      },
      'pt-BR': {
        subject: 'Mais clientes pelo Google e pelas redes sociais',
        body: `Olá,

Sou o Luis, da UmbuLab. Ajudamos empresas locais a atrair mais clientes pela internet, com um trabalho acompanhado de perto e sem complicação.

Podemos cuidar de:
• Perfil no Google (Google Meu Negócio) completo e atualizado
• Posts frequentes no Instagram e no Facebook
• Campanhas de anúncios com orçamento definido por você
• Relatório mensal simples, com o que foi feito e os resultados

Gostaria de conhecer melhor o seu negócio e sugerir um plano sob medida. Se tiver interesse, responda a este e-mail e marcamos uma conversa rápida.

${SIGNATURE['pt-BR']}`,
      },
    },
  },
];
