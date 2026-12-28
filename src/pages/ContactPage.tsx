import { useState, useEffect } from 'react';
import { Mail, MessageCircle, ShieldCheck } from 'lucide-react';
import { BrandPageHero } from '../components/brand/BrandPageHero';
import { supabase, Service } from '../lib/supabase';
import VisitCounter from '../components/VisitCounter';
import { getErrorMessage } from '../lib/errors';
import { showToast } from '../components/ui/Toast';

const fieldClass =
  'w-full bg-transparent border-0 border-b border-[#002776]/40 px-0 py-3 text-[17px] !text-[#0A1F44] placeholder:text-[#0A1F44]/35 outline-none focus:border-[#009C3B] focus:ring-0 transition-colors';
const labelClass = 'block text-[13px] text-[#0A1F44]/80';



const countryCodes = [
  { code: '+55', country: 'Brasil', flag: '🇧🇷' },
  { code: '+351', country: 'Portugal', flag: '🇵🇹' },
  { code: '+1', country: 'EUA/Canadá', flag: '🇺🇸' },
  { code: '+44', country: 'Reino Unido', flag: '🇬🇧' },
  { code: '+34', country: 'Espanha', flag: '🇪🇸' },
  { code: '+33', country: 'França', flag: '🇫🇷' },
  { code: '+49', country: 'Alemanha', flag: '🇩🇪' },
  { code: '+39', country: 'Itália', flag: '🇮🇹' },
];

export function ContactPage() {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    countryCode: '+351',
    phone: '',
    region: 'Portugal',
    service_type: '',
    message: '',
    service_details: {} as any,
    attachments: [] as string[],
  });
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [submitType, setSubmitType] = useState<'whatsapp' | 'email'>('whatsapp');
  const [gdprConsent, setGdprConsent] = useState(false);

  useEffect(() => {
    loadServices();
    const params = new URLSearchParams(window.location.search);
    const serviceParam = params.get('service');
    if (serviceParam) {
      setFormData(prev => ({ ...prev, service_type: serviceParam }));
    }
    // Pedido vindo do portfólio (?modelo=...): identifica a demonstração escolhida na mensagem.
    const modeloParam = (params.get('modelo') || '').trim().slice(0, 160);
    if (modeloParam) {
      setFormData(prev => ({
        ...prev,
        message: prev.message || `Gostaria de um projeto semelhante ao modelo do portfólio: ${modeloParam}.\n\nSobre o meu negócio: `,
      }));
    }
    // Pedido de análise vindo da página inicial (?site=...): pré-preenche a mensagem.
    const siteParam = (params.get('site') || '').trim().slice(0, 200);
    if (siteParam) {
      setFormData(prev => ({
        ...prev,
        message: prev.message || `Gostaria de uma análise do meu site: ${siteParam}`,
      }));
    }
  }, []);

  const loadServices = async () => {
    const { data } = await supabase
      .from('services')
      .select('*')
      .order('name');
    if (data) {
      setServices(data);
      const params = new URLSearchParams(window.location.search);
      if (!params.get('service') && data.length > 0) {
        setFormData(prev => ({ ...prev, service_type: data[0].name }));
      }
    }
  };



  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.name || !formData.email || !formData.region || !formData.service_type) {
      showToast('Por favor, preencha os campos obrigatórios (Nome, E-mail, Região, Serviço).', 'error');
      return;
    }
    if (!gdprConsent) {
      showToast('Por favor, marque a caixa autorizando o tratamento de dados (LGPD/RGPD) para enviar.', 'error');
      return;
    }

    setLoading(true);
    setSubmitSuccess(false);

    try {
      const fullPhone = `${formData.countryCode}${formData.phone}`;
      const selectedService = services.find(s => s.name === formData.service_type || s.id === formData.service_type);
      const serviceName = selectedService ? selectedService.name : formData.service_type || 'Outro';

      const { error } = await supabase.from('quote_requests').insert([{
        name: formData.name,
        email: formData.email,
        phone: fullPhone,
        service_type: serviceName,
        message: `Via ${submitType}. ` + (formData.message || 'Sem mensagem adicional'),
      }]);

      if (error) throw error;

      // Disparo de Eventos Google Analytics 4 (DataLayer)
      if (typeof window !== 'undefined') {
        (window as any).dataLayer = (window as any).dataLayer || [];
        (window as any).dataLayer.push({
          event: 'generate_lead',
          service: serviceName,
          leadType: submitType
        });
      }

      // Registro Nativo de Evento no Supabase (Retenção / Analytics)
      try {
        await supabase.from('analytics_events').insert([{
          event_type: 'generate_lead',
          page_url: window.location.pathname,
          metadata: { service: serviceName, type: submitType },
          session_id: 'contact_wizard'
        }]);
      } catch (analyticsErr) {
        console.warn('Analytics logging failed silently:', analyticsErr);
      }

      if (submitType === 'whatsapp') {
        const whatsappMessage = `*Nova Solicitação de Orçamento*%0A%0A` +
          `*Nome:* ${formData.name}%0A` +
          `*Email:* ${formData.email}%0A` +
          `*Telefone:* ${fullPhone}%0A` +
          `*Serviço:* ${serviceName}%0A%0A` +
          `*Mensagem:*%0A${formData.message}%0A%0A` +
          `_Detalhes técnicos enviados para o sistema._`;

        const whatsappNumber = '351928485483';
        window.open(`https://wa.me/${whatsappNumber}?text=${whatsappMessage}`, '_blank');
      } else {
        setSubmitSuccess(true);
        showToast('Solicitação enviada com sucesso!', 'success');
      }

      setFormData({
        name: '',
        email: '',
        countryCode: '+351',
        phone: '',
        region: 'Portugal',
        service_type: services.length > 0 ? services[0].name : '',
        message: '',
        service_details: {} as any,
        attachments: [],
      });
      setGdprConsent(false);
    } catch (err: unknown) {
      console.error('Erro ao processar solicitação:', getErrorMessage(err));
      showToast('Erro ao enviar solicitação.', 'error');
    } finally {
      setLoading(false);
    }
  };



  return (
    <div className="font-tight bg-white text-[#0A1F44] overflow-hidden">
      <BrandPageHero
        labels={['(Contato)', 'Brasil ↔ Portugal', <>Orçamento<br />personalizado</>, <>(Consultoria gratuita<br />no primeiro contacto)</>]}
        title="Vamos"
        highlight="conversar."
        subtitle="Personalizado, profissional e direto. Transformamos a sua visão em realidade digital com as melhores tecnologias."
      />

      <section className="px-5 sm:px-7 pt-16 pb-24 grid grid-cols-1 lg:grid-cols-12 gap-12">
        {/* Informações de contacto */}
        <aside className="lg:col-span-4 flex flex-col gap-8">
          <p className="text-[13px]">(01) Fale connosco</p>
          <div className="border-t border-[#002776]">
            <div className="py-5 border-b border-[#002776]/20 flex flex-col gap-1">
              <p className="text-[13px] text-[#0A1F44]/70">E-mail</p>
              <a href="mailto:info@umbulab.com" className="font-display text-3xl text-[#002776] hover:text-[#009C3B] transition-colors">info@umbulab.com</a>
            </div>
            <div className="py-5 border-b border-[#002776]/20 flex flex-col gap-1">
              <p className="text-[13px] text-[#0A1F44]/70">Portugal</p>
              <p className="font-display text-3xl text-[#002776]">+351 928 485 483</p>
            </div>
            <div className="py-5 border-b border-[#002776]/20 flex flex-col gap-1">
              <p className="text-[13px] text-[#0A1F44]/70">Brasil</p>
              <p className="font-display text-3xl text-[#002776]">+55 77 99809-2910</p>
            </div>
          </div>
          <div className="bg-[#FFDF00]/35 border-l-4 border-[#009C3B] p-5 flex flex-col gap-2">
            <p className="inline-flex items-center gap-2 font-semibold text-[#002776]">
              <ShieldCheck size={18} className="text-[#009C3B]" /> Privacidade garantida
            </p>
            <p className="text-[14px] leading-relaxed text-[#3A4A66]">
              Os seus dados estão seguros e serão usados exclusivamente para a elaboração do orçamento pedido.
            </p>
          </div>
          <img
            src="https://i.imgur.com/fpsWjKl.png"
            alt="Mascote UmbuLab"
            className="w-20 h-auto object-contain animate-mascot-float select-none pointer-events-none"
          />
        </aside>

        {/* Formulário */}
        <div className="lg:col-span-8">
          <p className="text-[13px] mb-5">(02) Pedir orçamento</p>
          <div className="border-t border-[#002776] pt-8">
            {submitSuccess ? (
              <div className="py-12 flex flex-col items-start gap-6">
                <span aria-hidden="true" className="font-display text-6xl text-[#009C3B]">✺</span>
                <h2 className="font-display !font-normal !text-[#002776] text-[clamp(2.6rem,5vw,4.5rem)] leading-[0.95] tracking-[-0.02em]">
                  Pedido <em className="text-[#009C3B]">recebido!</em>
                </h2>
                <p className="text-lg text-[#3A4A66] max-w-lg leading-relaxed">
                  O seu pedido ficou registado em segurança. A nossa equipa vai rever o âmbito e entrar em contacto em breve.
                </p>
                <button
                  type="button"
                  onClick={() => setSubmitSuccess(false)}
                  className="px-6 py-3.5 bg-[#002776] text-white font-semibold text-[15px] hover:bg-[#001E5C] transition-colors"
                >
                  Novo pedido
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="flex flex-col gap-8">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div>
                    <label htmlFor="contact_name" className={labelClass}>Nome completo *</label>
                    <input
                      id="contact_name"
                      type="text"
                      required
                      className={fieldClass}
                      placeholder="Ex: João Silva"
                      value={formData.name}
                      onChange={(e) => setFormData({...formData, name: e.target.value})}
                    />
                  </div>
                  <div>
                    <label htmlFor="contact_email" className={labelClass}>E-mail de contacto *</label>
                    <input
                      id="contact_email"
                      type="email"
                      required
                      className={fieldClass}
                      placeholder="seu@empresa.com"
                      value={formData.email}
                      onChange={(e) => setFormData({...formData, email: e.target.value})}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div>
                    <label htmlFor="contact_region" className={labelClass}>Região de atendimento *</label>
                    <select
                      id="contact_region"
                      required
                      className={`${fieldClass} cursor-pointer`}
                      value={formData.region}
                      onChange={(e) => {
                        const selected = countryCodes.find(c => c.country === e.target.value);
                        setFormData(prev => ({
                          ...prev,
                          region: e.target.value,
                          countryCode: selected ? selected.code : prev.countryCode,
                          service_details: { ...prev.service_details, budget_range: '' }
                        }));
                      }}
                    >
                      <option value="Brasil">Brasil</option>
                      <option value="Portugal">Portugal</option>
                      <option value="Internacional">Outros (Internacional)</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="contact_phone" className={labelClass}>WhatsApp / Telemóvel</label>
                    <div className="flex gap-3">
                      <select
                        aria-label="Indicativo do país"
                        className={`${fieldClass} !w-auto cursor-pointer`}
                        value={formData.countryCode}
                        onChange={(e) => {
                          const selected = countryCodes.find(c => c.code === e.target.value);
                          setFormData(prev => ({
                            ...prev,
                            countryCode: e.target.value,
                            region: selected ? selected.country : prev.region,
                            service_details: { ...prev.service_details, budget_range: '' }
                          }));
                        }}
                      >
                        {countryCodes.map(c => <option key={c.code} value={c.code}>{c.flag} {c.code}</option>)}
                      </select>
                      <input
                        id="contact_phone"
                        type="tel"
                        className={`${fieldClass} flex-1`}
                        placeholder="99999-9999"
                        value={formData.phone}
                        onChange={(e) => setFormData({...formData, phone: e.target.value.replace(/\D/g, '')})}
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label htmlFor="contact_service" className={labelClass}>Que serviço precisa? *</label>
                  <select
                    id="contact_service"
                    required
                    className={`${fieldClass} cursor-pointer`}
                    value={formData.service_type}
                    onChange={(e) => setFormData({...formData, service_type: e.target.value})}
                  >
                    {services.map(s => <option key={s.id} value={s.name}>{s.name}</option>)}
                    <option value="other">Projeto Especial / Outro</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="contact_message" className={labelClass}>Mensagem</label>
                  <textarea
                    id="contact_message"
                    rows={4}
                    className={`${fieldClass} resize-y`}
                    placeholder="Conte-nos um pouco sobre o seu negócio e o que pretende."
                    value={formData.message}
                    onChange={(e) => setFormData({...formData, message: e.target.value})}
                  />
                </div>

                {/* Consentimento LGPD/RGPD */}
                <div className="flex items-start gap-3 select-none">
                  <input
                    id="gdpr_consent"
                    type="checkbox"
                    required
                    className="mt-1 h-4 w-4 border-[#002776] accent-[#009C3B] cursor-pointer"
                    checked={gdprConsent}
                    onChange={(e) => setGdprConsent(e.target.checked)}
                  />
                  <label htmlFor="gdpr_consent" className="text-[13px] text-[#3A4A66] cursor-pointer leading-relaxed">
                    Autorizo o tratamento dos meus dados pessoais para contacto e elaboração de proposta comercial, em conformidade com as leis de proteção de dados (LGPD/RGPD). *
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="submit"
                    disabled={loading}
                    onClick={() => setSubmitType('whatsapp')}
                    className="inline-flex items-center justify-center gap-3 px-6 py-4 bg-[#009C3B] text-white font-semibold text-[16px] hover:bg-[#00822F] transition-colors disabled:opacity-50"
                  >
                    {loading && submitType === 'whatsapp' ? 'A abrir o WhatsApp...' : (
                      <>
                        <MessageCircle size={20} />
                        Pedir via WhatsApp
                      </>
                    )}
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    onClick={() => setSubmitType('email')}
                    className="inline-flex items-center justify-center gap-3 px-6 py-4 bg-[#002776] text-white font-semibold text-[16px] hover:bg-[#001E5C] transition-colors disabled:opacity-50"
                  >
                    {loading && submitType === 'email' ? 'A registar o pedido...' : (
                      <>
                        <Mail size={20} />
                        Enviar por e-mail
                      </>
                    )}
                  </button>
                </div>
                <p className="text-[13px] text-[#3A4A66]">
                  Cada orçamento é revisto individualmente pela nossa equipa. Resposta em até 24h.
                </p>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* Suporte estratégico — verde */}
      <section className="bg-[#009C3B] text-white px-5 sm:px-7 py-14 grid grid-cols-1 lg:grid-cols-3 gap-8 items-end">
        <div className="flex flex-col gap-2">
          <p className="text-[13px]">(03) Suporte estratégico</p>
          <h2 className="font-display !font-normal !text-white text-5xl leading-none tracking-normal">
            Sem <em className="text-[#FFDF00]">compromisso.</em>
          </h2>
          <div className="[&_*]:!text-white/80">
            <VisitCounter />
          </div>
        </div>
        <p className="border-t border-white/50 pt-4 text-lg">✺ Análise técnica detalhada do projeto</p>
        <p className="border-t border-white/50 pt-4 text-lg">✺ Consultoria gratuita no primeiro contacto</p>
      </section>
    </div>
  );
}
