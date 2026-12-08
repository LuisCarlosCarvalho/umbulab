import React, { useState, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { X, Loader2, Sparkles } from 'lucide-react';
import { supabase } from '../lib/supabase';
import emailjs from '@emailjs/browser';
import { externalSideEffectsAllowedInBrowser, getDeployEnvironment } from '../lib/environmentGuard';

export function NewsletterModal() {
  const [isOpen, setIsOpen] = useState(false);
  const [isExitIntent, setIsExitIntent] = useState(false);
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const location = useLocation();

  // Rotas restritas/administrativas onde o popup de newsletter NUNCA deve aparecer
  const isExcludedRoute = 
    location.pathname.startsWith('/admin') ||
    location.pathname.startsWith('/dashboard') ||
    location.pathname.startsWith('/login') ||
    location.pathname.startsWith('/register') ||
    location.pathname.startsWith('/approvals') ||
    location.pathname.startsWith('/ativar') ||
    location.pathname.startsWith('/proposta/');

  const checkIsSubscribed = useCallback(() => {
    try {
      return localStorage.getItem('umbulab_newsletter_subscribed') === 'true';
    } catch {
      return false;
    }
  }, []);

  const checkIsDismissedRecently = useCallback(() => {
    try {
      const isDismissed = localStorage.getItem('umbulab_newsletter_dismissed');
      if (!isDismissed) return false;
      const dismissedAt = new Date(isDismissed).getTime();
      const now = Date.now();
      const sevenDays = 7 * 24 * 60 * 60 * 1000;
      return (now - dismissedAt) < sevenDays;
    } catch {
      return false;
    }
  }, []);

  const checkHasShownInSession = useCallback(() => {
    try {
      return sessionStorage.getItem('umbulab_newsletter_shown_in_session') === 'true';
    } catch {
      return false;
    }
  }, []);

  const checkHasExitShown = useCallback(() => {
    try {
      return sessionStorage.getItem('umbulab_newsletter_exit_shown') === 'true';
    } catch {
      return false;
    }
  }, []);

  const dismissModal = useCallback(() => {
    setIsOpen(false);
    try {
      localStorage.setItem('umbulab_newsletter_dismissed', new Date().toISOString());
      sessionStorage.setItem('umbulab_newsletter_shown_in_session', 'true');
    } catch {
      // ignore
    }
  }, []);

  // 1. Disparo de primeiro acesso no site (apenas no primeiro acesso real da sessão)
  useEffect(() => {
    if (isExcludedRoute) return;
    if (checkIsSubscribed() || checkIsDismissedRecently() || checkHasShownInSession()) {
      return;
    }

    // Abre suavemente após 3 segundos no primeiro acesso do site
    const timer = setTimeout(() => {
      if (!checkIsSubscribed() && !checkHasShownInSession()) {
        setIsExitIntent(false);
        setIsOpen(true);
        try {
          sessionStorage.setItem('umbulab_newsletter_shown_in_session', 'true');
        } catch {
          // ignore
        }
      }
    }, 3000);

    return () => clearTimeout(timer);
  }, [isExcludedRoute, checkIsSubscribed, checkIsDismissedRecently, checkHasShownInSession]);

  // 2. Disparo por Exit-Intent (quando o visitante for fechar a página / sair pelo topo)
  useEffect(() => {
    if (isExcludedRoute) return;

    const handleMouseLeave = (e: MouseEvent) => {
      // Detecta quando o cursor se move para fora do topo da janela (área das abas/barra de navegação)
      if (e.clientY <= 0) {
        if (!checkIsSubscribed() && !checkHasExitShown() && !isOpen) {
          setIsExitIntent(true);
          setIsOpen(true);
          try {
            sessionStorage.setItem('umbulab_newsletter_exit_shown', 'true');
            sessionStorage.setItem('umbulab_newsletter_shown_in_session', 'true');
          } catch {
            // ignore
          }
        }
      }
    };

    document.addEventListener('mouseleave', handleMouseLeave);
    return () => document.removeEventListener('mouseleave', handleMouseLeave);
  }, [isExcludedRoute, checkIsSubscribed, checkHasExitShown, isOpen]);

  // Fechamento via tecla ESC
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) dismissModal();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, dismissModal]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setErrorMsg('Por favor, insira um e-mail válido.');
      setStatus('error');
      return;
    }

    setStatus('loading');

    const { error } = await supabase.from('newsletter_leads').insert([{ email }]);

    if (error) {
      // Se for violação unique (e-mail já cadastrado), confirma e encerra
      if (error.code === '23505') {
        try {
          localStorage.setItem('umbulab_newsletter_subscribed', 'true');
        } catch {
          // ignore
        }
        setStatus('success');
        setTimeout(dismissModal, 2500);
        return;
      }
      setErrorMsg('Falha ao processar. Tente novamente mais tarde.');
      setStatus('error');
      return;
    }

    try {
      localStorage.setItem('umbulab_newsletter_subscribed', 'true');
      localStorage.removeItem('umbulab_newsletter_dismissed');
    } catch {
      // ignore
    }

    try {
      // Fora de produção não se enviam e-mails reais (proteção entre ambientes).
      if (!externalSideEffectsAllowedInBrowser()) {
        console.info(`UmbuLab: envio EmailJS desativado no ambiente "${getDeployEnvironment()}".`);
      } else {
        await emailjs.send(
          import.meta.env.VITE_EMAILJS_SERVICE_ID || 'YOUR_SERVICE_ID',
          import.meta.env.VITE_EMAILJS_TEMPLATE_ID || 'YOUR_TEMPLATE_ID',
          {
            to_email: email,
            to_admin: 'info@umbulab.com',
            message: 'Nova inscrição na newsletter UmbuLab!'
          },
          import.meta.env.VITE_EMAILJS_PUBLIC_KEY || 'YOUR_PUBLIC_KEY'
        );
      }
    } catch (emailError) {
      console.error('UmbuLab: Erro no disparo do emailJS', emailError);
    }

    setStatus('success');
    setTimeout(dismissModal, 3000);
  };

  if (isExcludedRoute || !isOpen) return null;

  return (
    <div 
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#0A1F44]/55 backdrop-blur-sm transition-opacity animate-in fade-in duration-300" 
      onClick={dismissModal}
    >
      <div 
        className="font-tight relative w-full max-w-md overflow-hidden p-8 pt-9 bg-white border border-[#002776]/15 rounded-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Faixa com as cores do Brasil */}
        <div aria-hidden="true" className="absolute inset-x-0 top-0 flex h-1.5">
          <span className="flex-1 bg-[#009C3B]" />
          <span className="flex-1 bg-[#FFDF00]" />
          <span className="flex-1 bg-[#002776]" />
        </div>
        <button 
          onClick={dismissModal}
          className="absolute top-4 right-4 text-[#0A1F44]/50 hover:text-[#002776] transition-colors"
          aria-label="Fechar"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="text-center">
          {isExitIntent && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 mb-3 text-xs font-semibold bg-[#FFDF00] text-[#002776] rounded-full">
              <Sparkles className="w-3.5 h-3.5" />
              Antes de sair... Não perca seus insights exclusivos!
            </div>
          )}

          <h2 className="font-display !font-normal !text-[#002776] text-4xl leading-tight mb-2 tracking-normal">
            Acelere o seu <em className="text-[#009C3B]">crescimento</em>
          </h2>
          <p className="text-[#3A4A66] mb-6 text-sm">
            Receba insights exclusivos sobre marketing digital e tecnologia diretamente na sua caixa de entrada.
          </p>

          {status === 'success' ? (
            <div className="p-4 bg-[#009C3B]/10 border border-[#009C3B]/30 rounded-lg text-[#00702A] font-medium">
              Inscrição confirmada! Bem-vindo(a) a bordo.
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              <input
                type="email"
                placeholder="Seu melhor e-mail"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (status === 'error') setStatus('idle');
                }}
                className="w-full px-4 py-3 bg-white border border-[#002776]/25 rounded-lg !text-[#0A1F44] placeholder-[#0A1F44]/40 focus:outline-none focus:border-[#002776] focus:ring-1 focus:ring-[#002776] transition-all"
                disabled={status === 'loading'}
              />
              {status === 'error' && (
                <span className="text-[#8A5A00] text-xs text-left font-medium">{errorMsg}</span>
              )}
              <button
                type="submit"
                disabled={status === 'loading'}
                className="w-full px-4 py-3 bg-[#002776] text-white font-semibold rounded-lg hover:bg-[#001E5C] transition-colors disabled:opacity-70 flex items-center justify-center gap-2"
              >
                {status === 'loading' && <Loader2 className="w-4 h-4 animate-spin" />}
                {status === 'loading' ? 'Enviando...' : 'Quero receber as novidades'}
              </button>
            </form>
          )}
          <p className="mt-4 text-[10px] text-[#0A1F44]/50 uppercase tracking-wide">
            Sem spam. Preenchimento opcional.
          </p>
        </div>
      </div>
    </div>
  );
}
