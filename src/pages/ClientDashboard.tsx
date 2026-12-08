import { useState, useEffect, useCallback, type ReactNode } from 'react';
import { showToast } from '../components/ui/Toast';
import { useAuth } from '../contexts/AuthContext';
import { supabase, Project, Service, Message, ProjectStep, QuoteRequest } from '../lib/supabase';
import { getErrorMessage } from '../lib/errors';
import { 
  FolderOpen, MessageSquare, Send, Clock, 
  Calendar, Paperclip, File, Download, Plus, 
  LayoutDashboard, CheckSquare, FileText, DollarSign, 
  ArrowLeft, CheckCircle2, Circle, History as HistoryIcon
} from 'lucide-react';

type ProjectWithService = Project & {
  service: Service;
  messages: (Message & { sender_name: string })[];
  steps: ProjectStep[];
};

export function ClientDashboard() {
  const { user, profile } = useAuth();
  const [projects, setProjects] = useState<ProjectWithService[]>([]);
  const [selectedProject, setSelectedProject] = useState<ProjectWithService | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'progress' | 'messages' | 'files' | 'finance'>('overview');
  const [newMessage, setNewMessage] = useState('');
  const [quotes, setQuotes] = useState<QuoteRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [clientDiagnostics, setClientDiagnostics] = useState<
    Array<{
      order_id: string;
      order_code: string;
      company: string;
      payment_status: string;
      delivery_status: string;
      approved_summary: string | null;
      created_at: string;
    }>
  >([]);

  const loadProjects = useCallback(async () => {
    if (!user?.id) return;
    
    // Auth Guard
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return;

    const controller = new AbortController();
    const signal = controller.signal;

    try {
      const { data: projectsData, error: projectsError } = await supabase
        .from('projects')
        .select(`
          *,
          service:services(*)
        `)
        .eq('client_id', user?.id)
        .order('created_at', { ascending: false })
        .abortSignal(signal);

      if (projectsError) throw projectsError;

      const projectsFull = await Promise.all(
        (projectsData || []).map(async (project) => {
          // Fetch messages
          const { data: messagesData } = await supabase
            .from('messages')
            .select(`
              *,
              sender:profiles!sender_id(full_name)
            `)
            .eq('project_id', project.id)
            .order('created_at', { ascending: true });

          // Fetch steps
          const { data: stepsData } = await supabase
            .from('project_steps')
            .select('*')
            .eq('project_id', project.id)
            .order('order_index', { ascending: true });

          return {
            ...project,
            messages: (messagesData || []).map((msg) => ({
              ...msg,
              sender_name: msg.sender?.full_name || 'Usuário',
            })),
            steps: stepsData || [],
          };
        })
      );

      setProjects(projectsFull);
      
      // Load quotes if no projects or just to have them
      if (user?.email) {
        const { data: quotesData } = await supabase
          .from('quote_requests')
          .select('*')
          .eq('email', user.email)
          .order('created_at', { ascending: false });
        
        if (quotesData && quotesData.length > 0) {
          const quoteIds = quotesData.map(q => q.id);
          const { data: messagesData } = await supabase
            .from('quote_messages')
            .select('*')
            .in('quote_id', quoteIds)
            .order('created_at', { ascending: true });
          
          if (messagesData) {
            quotesData.forEach(q => {
              q.messages = messagesData.filter(m => m.quote_id === q.id);
            });
          }
        }
        
        setQuotes(quotesData || []);
      }

      // Carregar Diagnósticos Digitais UmbuLab do cliente autenticado (se existirem)
      try {
        const diagResp = await fetch('/api/growth-os?action=get_client_diagnostics', {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (diagResp.ok) {
          const diagJson = await diagResp.json();
          if (diagJson?.ok && Array.isArray(diagJson.diagnostics)) {
            setClientDiagnostics(diagJson.diagnostics);
          }
        }
      } catch {
        // Ignora silenciosamente se endpoint serverless não estiver ativo no dev local
      }

      // Auto-select if only one project exists and none is selected
      if (projectsFull.length === 1 && !selectedProject) {
        setSelectedProject(projectsFull[0]);
      }
    } catch (error: any) {
      if (error.name === 'AbortError') return;
      console.error('Error loading projects:', getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [user, selectedProject]);

  useEffect(() => {
    if (user) {
      loadProjects();
    }
  }, [user, loadProjects]);

  const sendMessage = async () => {
    if (!newMessage.trim() || !selectedProject) return;

    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return;

    setSendingMessage(true);
    try {
      const { error } = await supabase.from('messages').insert({
        project_id: selectedProject.id,
        sender_id: user?.id,
        message: newMessage.trim(),
      });

      if (error) throw error;

      setNewMessage('');
      await loadProjects();
    } catch (error) {
      console.error('Error sending message:', getErrorMessage(error));
    } finally {
      setSendingMessage(false);
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !selectedProject) return;

    // Check size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      showToast('Arquivo muito grande! O limite é 5MB.', 'error');
      return;
    }

    setUploadingFile(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error('Sessão inválida');

      const fileName = `${selectedProject.id}/${Date.now()}-${file.name}`;
      const { error: uploadError } = await supabase.storage
        .from('project-attachments')
        .upload(fileName, file);

      if (uploadError) throw uploadError;

      // Add a message with the attachment info
      const { error: msgError } = await supabase.from('messages').insert({
        project_id: selectedProject.id,
        sender_id: user?.id,
        message: `[Anexo: ${file.name}]`,
        payload: { file_url: fileName, type: 'attachment' }
      });

      if (msgError) throw msgError;
      
      await loadProjects();
      showToast('Arquivo enviado com sucesso!', 'success');
    } catch (error) {
      console.error('Error uploading file:', error);
      showToast('Erro ao enviar arquivo.', 'error');
    } finally {
      setUploadingFile(false);
    }
  };

  const handleAvatarUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !user) return;

    if (file.size > 2 * 1024 * 1024) {
      showToast('Imagem muito grande! O limite é 2MB.', 'error');
      return;
    }

    setUploadingFile(true);
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${user.id}/${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(fileName, file);

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('avatars')
        .getPublicUrl(fileName);

      const { error: updateError } = await supabase
        .from('profiles')
        .update({ avatar_url: publicUrl })
        .eq('id', user.id);

      if (updateError) throw updateError;

      showToast('Foto de perfil atualizada!', 'success');
      window.location.reload(); // Refresh to update all instances of the profile
    } catch (error) {
      console.error('Error uploading avatar:', error);
      showToast('Erro ao atualizar foto de perfil.', 'error');
    } finally {
      setUploadingFile(false);
    }
  };

  // Cores da marca (hex explícito porque `blue-*` foi remapeado para verdes no tailwind.config).
  // Sem vermelho nem laranja em destaque: pendente usa amarelo, cancelado usa cinzento.
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return 'bg-[#FFDF00] text-[#0A1F44]';
      case 'in_progress': return 'bg-[#E6F5EC] text-[#006B29]';
      case 'completed': return 'bg-[#009C3B] text-white';
      case 'cancelled': return 'bg-[#E4E8F0] text-[#3A4A66]';
      default: return 'bg-[#E4E8F0] text-[#3A4A66]';
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'pending': return 'Pendente';
      case 'in_progress': return 'Em Andamento';
      case 'completed': return 'Concluído';
      case 'cancelled': return 'Cancelado';
      default: return status;
    }
  };

  const firstName = profile?.full_name?.split(' ')[0] || '';

  const renderAvatar = (sizeClass: string) => (
    <label className="relative cursor-pointer group shrink-0" title="Alterar foto de perfil">
      <div className={`${sizeClass} rounded-full bg-[#FFDF00] text-[#002776] font-semibold flex items-center justify-center overflow-hidden ring-2 ring-white/70 group-hover:ring-[#FFDF00] transition-all`}>
        {profile?.avatar_url ? (
          <img
            src={profile.avatar_url}
            alt={profile.full_name}
            className="w-full h-full object-cover"
            loading="lazy"
            onError={(e) => { e.currentTarget.src = 'https://ui-avatars.com/api/?name=User&background=random'; e.currentTarget.onerror = null; }}
          />
        ) : (
          <span className="font-display text-2xl">{profile?.full_name?.charAt(0) || '✺'}</span>
        )}
        <div className="absolute inset-0 rounded-full bg-[#002776]/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
          {uploadingFile ? <Clock size={16} className="text-white animate-spin" /> : <Plus size={16} className="text-white" />}
        </div>
      </div>
      <input type="file" className="hidden" accept="image/*" onChange={handleAvatarUpload} disabled={uploadingFile} />
    </label>
  );

  const renderHeader = (
    labels: ReactNode[],
    title: ReactNode,
    highlight: ReactNode,
    subtitle: ReactNode,
    leading?: ReactNode,
  ) => (
    <section className="font-tight relative -mt-16 bg-[#002776] text-white overflow-hidden px-5 sm:px-7 pt-28 pb-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 top-10 w-[380px] h-[380px] rotate-45 border-2 border-[#FFDF00]/55"
        style={{ background: 'linear-gradient(135deg, rgba(0,156,59,0.35), rgba(0,156,59,0) 70%)' }}
      />
      <div className="relative max-w-7xl mx-auto flex flex-col gap-8">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px] text-white/85">
          {labels.map((label, i) => (
            <span key={i}>{label}</span>
          ))}
        </div>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-white/40 pb-6">
          <div className="flex items-end gap-5">
            {leading}
            <h1 className="font-display !font-normal !text-white text-[clamp(2.6rem,6vw,5.2rem)] leading-[0.92] tracking-[-0.03em]">
              {title}
              {highlight ? (
                <>
                  {' '}
                  <em className="text-[#FFDF00]">{highlight}</em>
                </>
              ) : null}
            </h1>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right text-[13px] leading-tight">
              <p className="text-white/70">Área do cliente</p>
              <p className="font-semibold">Nº {profile?.os_number || 'S/ID'}</p>
            </div>
            {renderAvatar('w-14 h-14')}
          </div>
        </div>
        {subtitle ? <p className="text-lg leading-relaxed max-w-2xl text-white/90">{subtitle}</p> : null}
      </div>
    </section>
  );

  const sectionTitle = 'font-display !font-normal !text-[#002776] tracking-normal';
  const eyebrow = 'text-[12px] uppercase tracking-[0.14em] text-[#5A6A86]';
  const panel = 'border border-[#D6DCE8] bg-white';

  const fileUrl = (path: string) =>
    `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/project-attachments/${path}`;

  if (loading) {
    return (
      <div className="font-tight min-h-screen flex items-center justify-center bg-white">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-4 border-[#002776] border-t-[#FFDF00]"></div>
          <p className="mt-4 text-[#3A4A66]">A carregar a sua área…</p>
        </div>
      </div>
    );
  }

  // MULTI-PROJECT LIST VIEW
  if (!selectedProject && projects.length > 0) {
    return (
      <div className="font-tight min-h-screen bg-white text-[#0A1F44]">
        {renderHeader(
          ['UmbuLab', 'Os seus projetos', `${projects.length} ${projects.length === 1 ? 'projeto' : 'projetos'}`],
          `Olá${firstName ? `, ${firstName}` : ''}.`,
          'Aqui está o seu trabalho.',
          'Acompanhe cada projeto, as etapas, as mensagens com a equipa e os ficheiros entregues.',
        )}

        <div className="max-w-7xl mx-auto px-5 sm:px-7 py-14">
          <div className="flex items-baseline justify-between border-b border-[#002776] pb-3 mb-2">
            <h2 className={`${sectionTitle} text-3xl`}>Meus projetos</h2>
            <span className={eyebrow}>Toque para abrir</span>
          </div>

          <div className="divide-y divide-[#D6DCE8]">
            {projects.map((project, idx) => (
              <button
                key={project.id}
                type="button"
                onClick={() => {
                  setSelectedProject(project);
                  setActiveTab('overview');
                }}
                className="group w-full text-left grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-6 items-center py-8 hover:bg-[#F3F6FB] transition-colors px-2 -mx-2"
              >
                <span className="md:col-span-1 font-display text-3xl text-[#009C3B]">{String(idx + 1).padStart(2, '0')}</span>
                <div className="md:col-span-5">
                  <h3 className="font-display !font-normal !text-[#002776] text-3xl tracking-normal group-hover:underline decoration-[#FFDF00] decoration-4 underline-offset-4">
                    {project.project_name}
                  </h3>
                  <p className="text-[#5A6A86] mt-1">{project.service?.name}</p>
                </div>
                <div className="md:col-span-4">
                  <div className="flex justify-between text-[13px] mb-2">
                    <span className="text-[#5A6A86]">Progresso</span>
                    <span className="font-semibold">{project.progress_percentage}%</span>
                  </div>
                  <div className="w-full bg-[#E4E8F0] h-2 overflow-hidden">
                    <div
                      className="h-full bg-[#009C3B] transition-all duration-1000"
                      style={{ width: `${project.progress_percentage}%` }}
                    />
                  </div>
                  <p className="text-[12px] text-[#5A6A86] mt-2">
                    Início: {project.start_date ? new Date(project.start_date).toLocaleDateString() : 'a decidir'}
                  </p>
                </div>
                <div className="md:col-span-2 flex md:justify-end items-center gap-3">
                  <span className={`px-3 py-1 text-[12px] font-semibold ${getStatusColor(project.status)}`}>
                    {getStatusLabel(project.status)}
                  </span>
                  <span aria-hidden="true" className="text-2xl text-[#002776] group-hover:translate-x-1 transition-transform">→</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // NO PROJECTS VIEW
  if (projects.length === 0) {
    return (
      <div className="font-tight min-h-screen bg-white text-[#0A1F44]">
        {renderHeader(
          ['UmbuLab', 'Área do cliente', 'Bem-vindo'],
          `Olá${firstName ? `, ${firstName}` : ''}.`,
          'Bem-vindo à UmbuLab.',
          'Assim que o seu projeto for iniciado, ele aparece aqui para acompanhar as etapas, as mensagens e os ficheiros.',
        )}

        <div className="max-w-7xl mx-auto px-5 sm:px-7 py-16 grid grid-cols-1 lg:grid-cols-2 gap-10">
          <div className="border-t border-[#002776] pt-6">
            <p className={eyebrow}>Ainda sem projetos</p>
            <h2 className={`${sectionTitle} text-4xl mt-3`}>Vamos começar <em className="text-[#009C3B]">o seu?</em></h2>
            <p className="text-[#3A4A66] mt-4 max-w-md leading-relaxed">
              Conte-nos o que precisa. Fazemos uma análise sem compromisso e preparamos uma proposta.
            </p>
          </div>
          <a
            href="/contact"
            className="group bg-[#FFDF00] text-[#002776] p-8 flex flex-col justify-between min-h-[200px] hover:bg-[#F5D400] transition-colors"
          >
            <span className={eyebrow}>Contacto</span>
            <span className="font-display text-4xl leading-tight">
              Falar com a equipa <span className="inline-block group-hover:translate-x-1 transition-transform">→</span>
            </span>
          </a>
        </div>
      </div>
    );
  }

  const tabs: Array<{ id: typeof activeTab; label: string; icon: ReactNode }> = [
    { id: 'overview', label: 'Visão geral', icon: <LayoutDashboard size={16} /> },
    { id: 'progress', label: 'Andamento', icon: <CheckSquare size={16} /> },
    { id: 'messages', label: 'Mensagens', icon: <MessageSquare size={16} /> },
    { id: 'files', label: 'Arquivos', icon: <FileText size={16} /> },
    { id: 'finance', label: 'Financeiro', icon: <DollarSign size={16} /> },
  ];

  const allFiles = [
    ...selectedProject!.messages.filter(m => (m as any).payload?.type === 'attachment').map(m => ({
      name: m.message.replace('[Anexo: ', '').replace(']', ''),
      url: (m as any).payload.file_url,
      date: m.created_at,
      source: 'Mensagem'
    })),
    ...selectedProject!.steps.filter(s => s.file_url).map(s => ({
      name: `Entrega: ${s.title}`,
      url: s.file_url!,
      date: s.completed_at || s.created_at,
      source: 'Andamento'
    }))
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const paymentStatus = selectedProject!.payment_status;
  const paymentChip =
    paymentStatus === 'paid' ? 'bg-[#009C3B] text-white' :
    paymentStatus === 'pending' ? 'bg-[#FFDF00] text-[#0A1F44]' : 'bg-[#002776] text-white';
  const paymentLabel =
    paymentStatus === 'paid' ? 'Quitado' :
    paymentStatus === 'pending' ? 'Aguardando' : 'Em dia';

  // DETAILED PROJECT VIEW
  return (
    <div className="font-tight min-h-screen bg-white text-[#0A1F44]">
      {renderHeader(
        [
          'Projeto',
          <span key="status" className={`px-2.5 py-0.5 text-[12px] font-semibold ${getStatusColor(selectedProject!.status)}`}>
            {getStatusLabel(selectedProject!.status)}
          </span>,
          selectedProject!.service?.name,
          `${selectedProject!.progress_percentage}% concluído`,
        ],
        selectedProject!.project_name,
        null,
        null,
        projects.length > 1 ? (
          <button
            type="button"
            onClick={() => setSelectedProject(null)}
            aria-label="Voltar aos projetos"
            className="mb-2 w-11 h-11 shrink-0 border border-white/60 flex items-center justify-center hover:bg-white hover:text-[#002776] transition-colors"
          >
            <ArrowLeft size={18} />
          </button>
        ) : null,
      )}

      {/* Separadores */}
      <div className="bg-white border-b border-[#D6DCE8]">
        <div className="max-w-7xl mx-auto px-5 sm:px-7 flex gap-1 overflow-x-auto">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-4 text-[15px] whitespace-nowrap border-b-[3px] transition-colors ${
                activeTab === tab.id
                  ? 'border-[#FFDF00] text-[#002776] font-semibold'
                  : 'border-transparent text-[#5A6A86] hover:text-[#002776]'
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-5 sm:px-7 py-12 grid grid-cols-1 lg:grid-cols-4 gap-10">
        {/* Main Content Area */}
        <div className="lg:col-span-3">
          {activeTab === 'overview' && (
            <div className="space-y-10 animate-in fade-in duration-500">
              <div className="border-t border-[#002776] pt-6">
                <p className={eyebrow}>Bem-vindo</p>
                <h2 className={`${sectionTitle} text-4xl mt-2`}>O seu projeto, <em className="text-[#009C3B]">passo a passo.</em></h2>
                <p className="text-[#3A4A66] leading-relaxed text-lg mt-4 max-w-3xl">
                  Aqui acompanha o andamento de <strong className="text-[#002776]">{selectedProject?.project_name}</strong>, vê as atualizações e fala com a nossa equipa sempre que precisar.
                </p>
              </div>

              <div className={`${panel} grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#D6DCE8]`}>
                <div className="p-7 space-y-2">
                  <p className={eyebrow}>Responsável UmbuLab</p>
                  <p className="text-lg font-semibold">Equipa de desenvolvimento</p>
                  <p className="flex items-center gap-2 text-sm text-[#006B29]">
                    <CheckCircle2 size={14} /> Ativa no projeto
                  </p>
                </div>
                <div className="p-7 space-y-2">
                  <p className={eyebrow}>Última atividade</p>
                  <p className="text-lg font-semibold">
                    {selectedProject!.updated_at ? new Date(selectedProject!.updated_at).toLocaleDateString() : 'Não registada'}
                  </p>
                </div>
                <div className="p-7 space-y-3">
                  <div className="flex justify-between items-end">
                    <p className={eyebrow}>Conclusão</p>
                    <span className="font-display text-4xl text-[#002776] leading-none">{selectedProject!.progress_percentage}%</span>
                  </div>
                  <div className="w-full bg-[#E4E8F0] h-2 overflow-hidden">
                    <div
                      className="h-full bg-[#009C3B] transition-all duration-1000"
                      style={{ width: `${selectedProject!.progress_percentage}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className={`${panel} p-7`}>
                  <div className="flex items-center gap-3 mb-5">
                    <Calendar size={20} className="text-[#009C3B]" />
                    <h3 className={`${sectionTitle} text-2xl`}>Prazos e datas</h3>
                  </div>
                  <dl className="divide-y divide-[#D6DCE8]">
                    <div className="flex justify-between py-3">
                      <dt className="text-[#5A6A86]">Contratação</dt>
                      <dd className="font-semibold">{new Date(selectedProject!.created_at).toLocaleDateString()}</dd>
                    </div>
                    <div className="flex justify-between py-3">
                      <dt className="text-[#5A6A86]">Início de produção</dt>
                      <dd className="font-semibold">{selectedProject!.start_date ? new Date(selectedProject!.start_date).toLocaleDateString() : 'Pendente'}</dd>
                    </div>
                    <div className="flex justify-between items-center py-3">
                      <dt className="text-[#5A6A86]">Entrega estimada</dt>
                      <dd className="font-semibold bg-[#FFDF00] text-[#0A1F44] px-2.5 py-0.5">
                        {selectedProject!.end_date ? new Date(selectedProject!.end_date).toLocaleDateString() : 'A definir'}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className={`${panel} p-7`}>
                  <div className="flex items-center gap-3 mb-5">
                    <HistoryIcon size={20} className="text-[#009C3B]" />
                    <h3 className={`${sectionTitle} text-2xl`}>Histórico recente</h3>
                  </div>
                  <p className="text-[#5A6A86] py-8 text-center border border-dashed border-[#C2CADA]">
                    A linha do tempo aparece aqui à medida que o projeto avança.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'progress' && (
            <div className="animate-in fade-in duration-500">
              <div className="border-t border-[#002776] pt-6 mb-8">
                <p className={eyebrow}>Andamento</p>
                <h2 className={`${sectionTitle} text-4xl mt-2`}>Etapas do <em className="text-[#009C3B]">projeto.</em></h2>
                <p className="text-[#3A4A66] mt-2">Acompanhe cada etapa da entrega.</p>
              </div>

              {selectedProject!.steps.length === 0 ? (
                <div className="text-center py-16 border border-dashed border-[#C2CADA]">
                  <Clock className="mx-auto text-[#009C3B] mb-3" size={32} />
                  <p className="text-[#5A6A86]">A equipa ainda está a definir as etapas.</p>
                </div>
              ) : (
                <ol className="divide-y divide-[#D6DCE8] border-y border-[#D6DCE8]">
                  {selectedProject!.steps.map((step, index) => (
                    <li key={step.id} className="grid grid-cols-[auto_1fr] gap-5 py-7">
                      <div className={`w-11 h-11 flex items-center justify-center ${step.is_completed ? 'bg-[#009C3B] text-white' : 'border border-[#C2CADA] text-[#5A6A86]'}`}>
                        {step.is_completed ? <CheckCircle2 size={20} /> : <span className="font-display text-xl">{index + 1}</span>}
                      </div>
                      <div>
                        <div className="flex flex-wrap justify-between items-start gap-2 mb-1">
                          <h3 className={`font-display !font-normal text-2xl tracking-normal ${step.is_completed ? '!text-[#5A6A86]' : '!text-[#002776]'}`}>
                            {step.title}
                          </h3>
                          {step.completed_at && (
                            <span className="text-[12px] font-semibold text-[#006B29] bg-[#E6F5EC] px-2 py-0.5">
                              Concluída em {new Date(step.completed_at).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                        <p className="text-[#3A4A66] leading-relaxed">{step.description || 'Sem descrição detalhada para esta etapa.'}</p>

                        {step.file_url && (
                          <a
                            href={fileUrl(step.file_url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-4 inline-flex items-center gap-3 border border-[#002776] px-4 py-2.5 text-[#002776] hover:bg-[#002776] hover:text-white transition-colors"
                          >
                            <Download size={16} />
                            <span className="text-sm font-semibold">Entregável da etapa</span>
                          </a>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}

          {activeTab === 'messages' && (
            <div className={`${panel} flex flex-col h-[70vh] animate-in fade-in duration-500 overflow-hidden`}>
              <div className="px-6 py-5 border-b border-[#D6DCE8] flex items-center justify-between bg-[#F3F6FB]">
                <div className="flex items-center gap-3">
                  <MessageSquare size={20} className="text-[#009C3B]" />
                  <div>
                    <h3 className={`${sectionTitle} text-2xl`}>Mensagens</h3>
                    <p className="text-[13px] text-[#5A6A86]">Conversa com a equipa UmbuLab sobre este projeto</p>
                  </div>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6 scrollbar-hide">
                {selectedProject!.messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center text-[#5A6A86]">
                    <span aria-hidden="true" className="font-display text-5xl text-[#009C3B] mb-3">✺</span>
                    <p>Ainda não há mensagens. Escreva a primeira abaixo.</p>
                  </div>
                ) : (
                  selectedProject!.messages.map((message) => {
                    const isMe = message.sender_id === user?.id;
                    return (
                      <div key={message.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[80%] ${isMe ? 'items-end' : 'items-start'} flex flex-col gap-1.5`}>
                          <div className={`px-5 py-4 ${isMe ? 'bg-[#002776] text-white' : 'bg-[#F3F6FB] text-[#0A1F44] border-l-[3px] border-[#009C3B]'}`}>
                            <p className="text-[15px] leading-relaxed">{message.message}</p>
                            {(message as any).payload?.type === 'attachment' && (
                              <a
                                href={fileUrl((message as any).payload.file_url)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`mt-3 inline-flex items-center gap-2 text-sm font-semibold underline underline-offset-4 ${isMe ? 'text-[#FFDF00]' : 'text-[#002776]'}`}
                              >
                                <File size={14} />
                                Abrir anexo
                              </a>
                            )}
                          </div>
                          <div className="flex items-center gap-2 px-1 text-[12px]">
                            {!isMe && <span className="font-semibold text-[#006B29]">{message.sender_name}</span>}
                            <span className="text-[#5A6A86]">{new Date(message.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="p-4 sm:p-5 border-t border-[#D6DCE8] bg-white">
                <div className="flex gap-2 items-center border-b-2 border-[#002776] focus-within:border-[#009C3B] transition-colors">
                  <label className="p-3 text-[#5A6A86] hover:text-[#002776] cursor-pointer transition-colors" title="Anexar ficheiro">
                    {uploadingFile ? <Clock size={20} className="animate-spin" /> : <Paperclip size={20} />}
                    <input type="file" className="hidden" onChange={handleFileUpload} disabled={uploadingFile} />
                  </label>
                  <input
                    type="text"
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && sendMessage()}
                    placeholder="Escreva a sua mensagem…"
                    className="flex-1 bg-transparent border-none focus:ring-0 focus:outline-none text-[15px] !text-[#0A1F44] placeholder-[#8A97AE] py-3"
                  />
                  <button
                    type="button"
                    onClick={sendMessage}
                    disabled={sendingMessage || !newMessage.trim()}
                    aria-label="Enviar mensagem"
                    className="w-11 h-11 mb-1 bg-[#002776] text-white flex items-center justify-center hover:bg-[#009C3B] transition-colors disabled:opacity-30"
                  >
                    <Send size={16} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'files' && (
            <div className="animate-in fade-in duration-500">
              <div className="border-t border-[#002776] pt-6 mb-8 flex flex-wrap justify-between items-end gap-4">
                <div>
                  <p className={eyebrow}>Arquivos</p>
                  <h2 className={`${sectionTitle} text-4xl mt-2`}>Documentos <em className="text-[#009C3B]">do projeto.</em></h2>
                  <p className="text-[#3A4A66] mt-2">Todos os ficheiros partilhados no projeto.</p>
                </div>
                <span className="text-[13px] text-[#5A6A86] flex items-center gap-2">
                  <FolderOpen size={15} /> {allFiles.length} {allFiles.length === 1 ? 'ficheiro' : 'ficheiros'}
                </span>
              </div>

              {allFiles.length === 0 ? (
                <div className="py-16 border border-dashed border-[#C2CADA] text-center">
                  <FileText className="mx-auto text-[#009C3B] mb-3" size={32} />
                  <p className="text-[#5A6A86]">Ainda não há documentos arquivados.</p>
                </div>
              ) : (
                <ul className="divide-y divide-[#D6DCE8] border-y border-[#D6DCE8]">
                  {allFiles.map((file, idx) => (
                    <li key={idx} className="flex items-center justify-between gap-4 py-5 group">
                      <div className="flex items-center gap-4 min-w-0">
                        <FileText size={22} className="text-[#002776] shrink-0" />
                        <div className="min-w-0">
                          <p className="font-semibold truncate">{file.name}</p>
                          <div className="flex items-center gap-2 mt-0.5 text-[12px]">
                            <span className="text-[#5A6A86]">{new Date(file.date).toLocaleDateString()}</span>
                            <span className="px-1.5 py-0.5 bg-[#FFDF00] text-[#0A1F44] font-semibold">{file.source}</span>
                          </div>
                        </div>
                      </div>
                      <a
                        href={fileUrl(file.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Descarregar ${file.name}`}
                        className="w-11 h-11 shrink-0 border border-[#002776] text-[#002776] flex items-center justify-center hover:bg-[#002776] hover:text-white transition-colors"
                      >
                        <Download size={18} />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {activeTab === 'finance' && (
            <div className="animate-in fade-in duration-500">
              <div className="border-t border-[#002776] pt-6 mb-8 flex flex-wrap justify-between items-end gap-4">
                <div>
                  <p className={eyebrow}>Financeiro</p>
                  <h2 className={`${sectionTitle} text-4xl mt-2`}>Resumo <em className="text-[#009C3B]">financeiro.</em></h2>
                  <p className="text-[#3A4A66] mt-2">Valores e estado de pagamento do projeto.</p>
                </div>
                <span className={`px-3 py-1 text-[13px] font-semibold uppercase tracking-wide ${paymentChip}`}>
                  {paymentLabel}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                <div className="bg-[#002776] text-white p-8 relative overflow-hidden">
                  <div aria-hidden="true" className="absolute -right-24 -bottom-24 w-48 h-48 rotate-45 border-2 border-[#FFDF00]/35" />
                  <p className="text-[12px] uppercase tracking-[0.14em] text-white/70 mb-3">Valor total contratado</p>
                  <p className="font-display text-5xl leading-none">
                    {selectedProject!.total_value ? `R$ ${selectedProject!.total_value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : 'R$ —'}
                  </p>
                  <p className="mt-6 text-sm text-white/80">Este valor engloba todos os serviços acordados.</p>
                </div>
                <div className="bg-[#E6F5EC] p-8 flex flex-col justify-between">
                  <p className="text-[12px] uppercase tracking-[0.14em] text-[#006B29]">Estado do pagamento</p>
                  <p className="font-display text-4xl text-[#002776] mt-3">{paymentLabel}</p>
                  <p className="mt-6 text-sm text-[#3A4A66]">Faturas e recibos: peça pela aba Mensagens.</p>
                </div>
              </div>

              <div className="border-l-[3px] border-[#FFDF00] bg-[#FFFBE0] p-6">
                <div className="flex items-center gap-2 mb-2">
                  <HistoryIcon size={16} className="text-[#002776]" />
                  <h3 className="!text-[#002776] text-sm !font-semibold uppercase tracking-wide">Notas do consultor</h3>
                </div>
                <p className="text-[#3A4A66] text-sm leading-relaxed">
                  Os dados financeiros são informativos e refletem o estado atual do seu contrato. Para emissão de notas fiscais ou boletos, peça através da aba Mensagens.
                </p>
              </div>
            </div>
          )}
        </div>

        <aside className="lg:col-span-1 space-y-6">
          <div className="border-t border-[#002776] pt-5">
            <h3 className="!text-[#002776] text-[12px] !font-semibold uppercase tracking-[0.14em] mb-4">Informações rápidas</h3>
            <div className="space-y-4">
              <div className="flex gap-3">
                <span className="w-2 h-2 bg-[#009C3B] mt-2 shrink-0" />
                <div>
                  <p className="text-sm font-semibold">Ficheiros do projeto</p>
                  <p className="text-[13px] text-[#5A6A86]">Os anexos ficam guardados no espaço do seu projeto, junto às mensagens.</p>
                </div>
              </div>
              <div className="flex gap-3">
                <span className="w-2 h-2 bg-[#FFDF00] mt-2 shrink-0" />
                <div>
                  <p className="text-sm font-semibold">Suporte</p>
                  <p className="text-[13px] text-[#5A6A86]">Respondemos pela aba Mensagens em horário comercial.</p>
                </div>
              </div>
            </div>
          </div>

          <a href="/contact" className="group block bg-[#009C3B] text-white p-7 hover:bg-[#008A34] transition-colors">
            <p className="text-[12px] uppercase tracking-[0.14em] text-white/80">Novo serviço?</p>
            <p className="font-display text-3xl leading-tight mt-3">
              Precisa de <em className="text-[#FFDF00]">algo mais?</em>
            </p>
            <p className="text-sm text-white/85 mt-3">Peça um novo orçamento para o seu projeto.</p>
            <span className="mt-5 inline-flex items-center gap-2 font-semibold">
              Pedir orçamento <span className="group-hover:translate-x-1 transition-transform">→</span>
            </span>
          </a>

          {clientDiagnostics.length > 0 && (
            <div className="border-t border-[#002776] pt-5 space-y-4">
              <h3 className="!text-[#002776] text-[12px] !font-semibold uppercase tracking-[0.14em]">
                Diagnósticos Digitais UmbuLab
              </h3>
              <div className="space-y-3">
                {clientDiagnostics.map((d) => (
                  <div key={d.order_id} className="border border-[#D6DCE8] p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-sm font-semibold">
                      <span className="truncate">{d.order_code || d.company}</span>
                      <span className={`px-2 py-0.5 text-[11px] shrink-0 ${d.delivery_status === 'approved_and_delivered' ? 'bg-[#009C3B] text-white' : 'bg-[#FFDF00] text-[#0A1F44]'}`}>
                        {d.delivery_status === 'approved_and_delivered'
                          ? 'Entregue'
                          : 'Em revisão humana'}
                      </span>
                    </div>
                    {d.approved_summary ? (
                      <p className="text-[13px] text-[#3A4A66] whitespace-pre-line">
                        {d.approved_summary}
                      </p>
                    ) : (
                      <p className="text-[13px] text-[#5A6A86]">
                        O diagnóstico está em preparação/revisão pela equipa UmbuLab.
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
