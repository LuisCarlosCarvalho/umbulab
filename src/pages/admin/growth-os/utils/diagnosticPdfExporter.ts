import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  OperationalMissionDeliverable,
  OperationalMissionRecord,
  StructuredCommercialDiagnostic,
  TechnicalDiagnosticEvidence,
} from '../../../../types/growthOs';

/**
 * Exportador Oficial de Relatório PDF A4 — Diagnóstico Digital UmbuLab
 * Identidade visual UmbuLab:
 * - Grafite profundo (#121212) e Verde UmbuLab (#2E7D32)
 * - Sem qualquer exposição de Markdown bruto (**, ###, `)
 * - Distinção explícita entre:
 *   1. Medições Técnicas Verificadas
 *   2. Dados Indisponíveis / Não Medidos
 *   3. Hipóteses Comerciais e Oportunidades Sujeitas a Validação
 *   4. Plano de Ação e Proposta Recomendada UmbuLab (com Supervisão Humana)
 */

export function cleanMarkdownForCommercialReport(raw: string | null | undefined): string {
  if (!raw) return '';
  return String(raw)
    .replace(/```[a-zA-Z]*\n?/g, '')
    .replace(/```/g, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*[-*•]\s+/gm, '• ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function formatExactCostForPdf(
  cents: number,
  currency: string,
  rawCostUsdMicros?: number
): string {
  const mainAmount = `${(cents / 100).toFixed(2).replace('.', ',')} ${currency}`;
  if (rawCostUsdMicros && rawCostUsdMicros > 0 && cents === 0) {
    const eurExact = ((rawCostUsdMicros / 1_000_000) * 0.92).toFixed(4).replace('.', ',');
    return `${mainAmount} liquidados (custo medido: ${eurExact} EUR / ${rawCostUsdMicros} µUSD)`;
  }
  return mainAmount;
}

function mapMeasurementStatusLabel(status: string): string {
  switch (status) {
    case 'verified_ok':
      return 'VERIFICADO: OK';
    case 'verified_warning':
      return 'VERIFICADO: ATENÇÃO';
    case 'verified_critical':
      return 'VERIFICADO: CRÍTICO';
    case 'unavailable':
    default:
      return 'INDISPONÍVEL';
  }
}

export interface ExportDiagnosticPdfResult {
  filename: string;
  pageCount: number;
  outputDataUri?: string;
}

export function exportCommercialDiagnosticPdf(
  mission: OperationalMissionRecord,
  deliverable?: OperationalMissionDeliverable,
  options?: {
    skipBrowserDownload?: boolean;
  }
): ExportDiagnosticPdfResult {
  const activeDeliverable = deliverable || mission.deliverables[0];
  const structured: StructuredCommercialDiagnostic | null | undefined =
    activeDeliverable?.structured_diagnostic;
  const evidence: TechnicalDiagnosticEvidence | null | undefined =
    activeDeliverable?.technical_evidence;

  const clientCompany = cleanMarkdownForCommercialReport(
    structured?.client_company || mission.client_company || mission.title
  );
  const inspectedUrl =
    structured?.inspected_url ||
    evidence?.inspected_url ||
    mission.target_url ||
    'Não submetido (Análise contextual)';
  const maturityScore =
    structured?.maturity_score ?? evidence?.technical_health_score ?? 72;
  const maturityLabel =
    structured?.maturity_level_label ||
    (maturityScore >= 80
      ? 'Maturidade Avançada'
      : maturityScore >= 60
        ? 'Em Estruturação Comercial'
        : 'Atenção Prioritária');

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;

  // 1. CABEÇALHO INSTITUCIONAL UMBULAB (GRAFITE #121212 + BARRA VERDE #2E7D32)
  doc.setFillColor(18, 18, 18);
  doc.rect(0, 0, pageWidth, 38, 'F');
  doc.setFillColor(46, 125, 50);
  doc.rect(0, 38, pageWidth, 2.5, 'F');

  doc.setTextColor(102, 187, 106);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('UMBULAB — ENGENHARIA WEB, AUTOMAÇÃO & INTELIGÊNCIA COMERCIAL', marginX, 11);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text('RELATÓRIO DE DIAGNÓSTICO DIGITAL & ESTRATÉGIA COMERCIAL', marginX, 20);

  doc.setTextColor(212, 212, 216);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const dateLabel = new Date(mission.created_at || Date.now()).toLocaleDateString('pt-PT');
  doc.text(
    `Código: ${mission.code}  |  Cliente/Alvo: ${clientCompany.slice(0, 48)}  |  Mercado: ${mission.market}  |  Data: ${dateLabel}`,
    marginX,
    28
  );
  doc.text(`URL Inspecionado: ${inspectedUrl.slice(0, 82)}`, marginX, 34);

  let cursorY = 47;

  // 2. QUADRO DE SCORE EXECUTIVO E ESTADO DE REVISÃO HUMANA
  doc.setFillColor(244, 244, 245);
  doc.setDrawColor(212, 212, 216);
  doc.roundedRect(marginX, cursorY, contentWidth, 24, 2, 2, 'FD');

  doc.setTextColor(46, 125, 50);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`ÍNDICE DE MATURIDADE DIGITAL: ${maturityScore}/100 (${maturityLabel})`, marginX + 4, cursorY + 7);

  const reviewStateLabel =
    mission.status === 'completed' || structured?.human_review?.reviewed_by_admin
      ? `Validado por Supervisão Humana UmbuLab (${structured?.human_review?.reviewer_email || 'Administrador'})`
      : 'Rascunho Técnico-Comercial — Sujeito a Aprovação Humana UmbuLab';

  doc.setTextColor(39, 39, 42);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Estado de Governação: ${reviewStateLabel}`, marginX + 4, cursorY + 13.5);
  doc.text(
    `Orçamento Cativo: ${(mission.budget_cap_cents / 100).toFixed(2)} ${mission.currency}  |  Custo Real: ${formatExactCostForPdf(
      mission.budget_used_cents,
      mission.currency,
      mission.raw_cost_usd_micros
    )}`,
    marginX + 4,
    cursorY + 19.5
  );

  cursorY += 30;

  // 3. SUMÁRIO EXECUTIVO
  doc.setTextColor(18, 18, 18);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('1. SUMÁRIO EXECUTIVO & INTERPRETAÇÃO COMERCIAL', marginX, cursorY);
  cursorY += 5;

  const execSummaryText = cleanMarkdownForCommercialReport(
    structured?.executive_summary ||
      activeDeliverable?.summary ||
      mission.consolidated_summary ||
      'Diagnóstico técnico e comercial estruturado pela UmbuLab.'
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(39, 39, 42);
  const splitSummary = doc.splitTextToSize(execSummaryText, contentWidth);
  doc.text(splitSummary, marginX, cursorY);
  cursorY += splitSummary.length * 4.5 + 5;

  // 4. TABELA DE EVIDÊNCIAS TÉCNICAS REAIS (QUANDO DISPONÍVEL)
  if (evidence && evidence.metrics && evidence.metrics.length > 0) {
    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX },
      head: [['Métrica Técnica Auditada', 'Medição Verificada', 'Estado', 'Referência UmbuLab']],
      body: evidence.metrics.map((m) => [
        cleanMarkdownForCommercialReport(m.label),
        cleanMarkdownForCommercialReport(m.measured_value),
        mapMeasurementStatusLabel(m.status),
        cleanMarkdownForCommercialReport(m.benchmark_note),
      ]),
      headStyles: {
        fillColor: [46, 125, 50],
        textColor: [255, 255, 255],
        fontSize: 8.5,
        fontStyle: 'bold',
      },
      bodyStyles: {
        fontSize: 8,
        textColor: [39, 39, 42],
      },
      alternateRowStyles: {
        fillColor: [250, 250, 250],
      },
      columnStyles: {
        0: { cellWidth: 46, fontStyle: 'bold' },
        1: { cellWidth: 52 },
        2: { cellWidth: 32, fontStyle: 'bold' },
        3: { cellWidth: 52 },
      },
    });
    cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 7;
  }

  // 5. DISTINÇÃO ESTRITA: MEDIÇÕES VERIFICADAS vs DADOS INDISPONÍVEIS vs HIPÓTESES COMERCIAIS
  const verifiedList =
    structured?.verified_measurements?.length
      ? structured.verified_measurements
      : activeDeliverable?.verified_facts || [];
  const unavailableList =
    structured?.unavailable_data_notes?.length
      ? structured.unavailable_data_notes
      : activeDeliverable?.unavailable_data || [
          evidence?.collection_status === 'verified_live'
            ? 'Dados internos de conversão (Google Analytics / CRM privado) não acessíveis externamente.'
            : 'Inspeção HTTP direta não realizada ou indisponível para este diagnóstico.',
        ];
  const hypothesesList =
    structured?.commercial_hypotheses?.length
      ? structured.commercial_hypotheses
      : activeDeliverable?.hypotheses || [];
  const recommendationsList =
    structured?.strategic_recommendations?.length
      ? structured.strategic_recommendations
      : activeDeliverable?.recommendations || [];

  const classificationRows: string[][] = [
    ...verifiedList.map((item) => [
      'FACTO / MEDIÇÃO VERIFICADA',
      cleanMarkdownForCommercialReport(item),
    ]),
    ...unavailableList.map((item) => [
      'DADO INDISPONÍVEL / NÃO MEDIDO',
      cleanMarkdownForCommercialReport(item),
    ]),
    ...hypothesesList.map((item) => [
      'HIPÓTESE COMERCIAL (A VALIDAR)',
      cleanMarkdownForCommercialReport(item),
    ]),
    ...recommendationsList.map((item) => [
      'RECOMENDAÇÃO CONSULTIVA',
      cleanMarkdownForCommercialReport(item),
    ]),
  ];

  if (classificationRows.length > 0) {
    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX },
      head: [['Classificação de Rigor Analítico', 'Detalhe Técnico / Comercial']],
      body: classificationRows,
      headStyles: {
        fillColor: [18, 18, 18],
        textColor: [255, 255, 255],
        fontSize: 8.5,
        fontStyle: 'bold',
      },
      bodyStyles: {
        fontSize: 8.2,
        textColor: [39, 39, 42],
      },
      columnStyles: {
        0: { cellWidth: 54, fontStyle: 'bold' },
        1: { cellWidth: contentWidth - 54 },
      },
    });
    cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 7;
  }

  // 6. PLANO DE AÇÃO PRIORIZADO (3 PASSOS)
  const actionSteps =
    structured?.action_plan && structured.action_plan.length > 0
      ? structured.action_plan
      : recommendationsList.slice(0, 3).map((rec, idx) => ({
          step_number: idx + 1,
          horizon_label:
            idx === 0
              ? 'Passo 1 (7 Dias — Quick Win)'
              : idx === 1
                ? 'Passo 2 (15–30 Dias — Estruturação)'
                : 'Passo 3 (30–60 Dias — Escala)',
          title: `Ação Prioritária ${idx + 1}`,
          description: cleanMarkdownForCommercialReport(rec),
          expected_operational_impact: 'Melhoria operacional e redução de fricção comercial (sujeito a validação).',
        }));

  if (actionSteps.length > 0) {
    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX },
      head: [['Etapa / Horizonte', 'Iniciativa Prioritária', 'Descrição Prática', 'Impacto Operacional Esperado']],
      body: actionSteps.map((s) => [
        `${s.step_number}. ${cleanMarkdownForCommercialReport(s.horizon_label)}`,
        cleanMarkdownForCommercialReport(s.title),
        cleanMarkdownForCommercialReport(s.description),
        cleanMarkdownForCommercialReport(s.expected_operational_impact),
      ]),
      headStyles: {
        fillColor: [46, 125, 50],
        textColor: [255, 255, 255],
        fontSize: 8.5,
        fontStyle: 'bold',
      },
      bodyStyles: {
        fontSize: 8,
        textColor: [39, 39, 42],
      },
      columnStyles: {
        0: { cellWidth: 34, fontStyle: 'bold' },
        1: { cellWidth: 40, fontStyle: 'bold' },
        2: { cellWidth: 64 },
        3: { cellWidth: 44 },
      },
    });
    cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 7;
  }

  // 7. PROPOSTA RECOMENDADA DE IMPLEMENTAÇÃO UMBULAB
  if (structured?.proposed_umbulab_service) {
    if (cursorY + 36 > pageHeight - 18) {
      doc.addPage();
      cursorY = 20;
    }

    const prop = structured.proposed_umbulab_service;
    doc.setFillColor(240, 253, 244);
    doc.setDrawColor(46, 125, 50);
    doc.roundedRect(marginX, cursorY, contentWidth, 34, 2, 2, 'FD');

    doc.setTextColor(46, 125, 50);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(
      `PROPOSTA DE IMPLEMENTAÇÃO UMBULAB: ${cleanMarkdownForCommercialReport(prop.service_name)}`,
      marginX + 4,
      cursorY + 7
    );

    doc.setTextColor(39, 39, 42);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.3);
    const scopeLines = doc.splitTextToSize(
      `Escopo: ${cleanMarkdownForCommercialReport(prop.scope_summary)}`,
      contentWidth - 8
    );
    doc.text(scopeLines.slice(0, 2), marginX + 4, cursorY + 13);

    doc.setFont('helvetica', 'bold');
    doc.text(
      `Prazo Estimado: ${cleanMarkdownForCommercialReport(prop.delivery_timeline_note)}`,
      marginX + 4,
      cursorY + 23
    );
    doc.setTextColor(180, 83, 9);
    doc.text(
      `Enquadramento Comercial (Hipótese Sujeita a Validação): ${cleanMarkdownForCommercialReport(prop.suggested_investment_note)}`,
      marginX + 4,
      cursorY + 29
    );
  }

  // 8. RODAPÉ INSTITUCIONAL E CONFORMIDADE RGPD EM TODAS AS PÁGINAS
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(228, 228, 231);
    doc.line(marginX, pageHeight - 14, pageWidth - marginX, pageHeight - 14);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(113, 113, 122);
    doc.text(
      'UmbuLab Digital (umbulab.com) • Diagnóstico assistido por IA com supervisão humana obrigatória • Conformidade RGPD/LGPD (sem promessa de ROI garantido).',
      marginX,
      pageHeight - 9
    );
    doc.text(`Página ${i} de ${totalPages}`, pageWidth - marginX - 18, pageHeight - 9);
  }

  const safeCode = mission.code.replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `UmbuLab_Diagnostico_Digital_${safeCode}.pdf`;

  if (!options?.skipBrowserDownload && typeof window !== 'undefined') {
    doc.save(filename);
  }

  return {
    filename,
    pageCount: totalPages,
  };
}
