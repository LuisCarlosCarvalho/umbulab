import { Plus, Edit, Trash2, CheckSquare, X, Check, Rocket, ImagePlus, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { MarketingProduct } from '../../../types';
import { AffiliateAutopilotPanel } from './AffiliateAutopilotPanel';
import { callGrowthOsApi } from '../growth-os/services/growthOsRuntime';
import { showToast } from '../../../components/ui/Toast';

type MarketingTabProps = {
  products: MarketingProduct[];
  onNewProduct: () => void;
  onEditProduct: (product: MarketingProduct) => void;
  onDeleteProduct: (id: string) => void;
  onCopyLink: (code: string) => void;
  isSeoGestaoActive?: boolean;
  onToggleSeoGestaoActive?: () => void;
  onProductsChanged?: () => void;
};

export function MarketingTab({
  products,
  onNewProduct,
  onEditProduct,
  onDeleteProduct,
  onCopyLink,
  isSeoGestaoActive = true,
  onToggleSeoGestaoActive,
  onProductsChanged
}: MarketingTabProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [coverBusyId, setCoverBusyId] = useState<string | null>(null);

  // Capa gerada sem texto (Cloudflare) para páginas sem imagem; substitui a capa gerada anterior.
  const generateCover = async (id: string) => {
    setCoverBusyId(id);
    try {
      await callGrowthOsApi('affiliate_page_cover', { method: 'POST', body: { page_id: id } });
      showToast('Capa gerada e guardada na página.', 'success');
      onProductsChanged?.();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setCoverBusyId(null);
    }
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold text-gray-900 border-l-4 border-blue-600 pl-4">Produtos de Marketing (SEO de Gestão)</h2>
        <div className="flex items-center gap-3">
          <button
            onClick={onToggleSeoGestaoActive}
            className={`px-4 py-2 rounded-lg flex items-center gap-2 font-bold text-sm transition-all duration-300 ${
              isSeoGestaoActive 
                ? 'bg-green-50 text-green-700 border border-green-200 hover:bg-green-100/70' 
                : 'bg-gray-100 text-gray-500 border border-gray-200 hover:bg-gray-200/70'
            }`}
          >
            <span className={`w-2.5 h-2.5 rounded-full ${isSeoGestaoActive ? 'bg-green-500 animate-pulse' : 'bg-gray-400'}`} />
            {isSeoGestaoActive ? 'Página Ativa' : 'Página Inativa'}
          </button>
          
          <button
            onClick={onNewProduct}
            className="bg-blue-600 text-zinc-900 dark:text-white px-4 py-2 rounded-lg flex items-center gap-2 hover:bg-blue-700 transition-colors shadow-sm"
          >
            <Plus size={18} />
            Novo Produto
          </button>
        </div>
      </div>

      <AffiliateAutopilotPanel onCreated={() => onProductsChanged?.()} />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {products.map((product) => (
          <div key={product.id} className="border rounded-lg p-4 bg-white shadow-sm hover:shadow-md transition-all">
            <div className="flex justify-between items-start mb-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-mono text-xs bg-gray-100 px-2 py-0.5 rounded text-gray-600">
                    /{product.public_code}
                  </span>
                  <span className={`px-2 py-0.5 text-[10px] rounded-full font-bold uppercase ${
                    product.status === 'active' 
                      ? 'bg-green-100 text-green-800' 
                      : product.status === 'suspended'
                      ? 'bg-red-100 text-red-800'
                      : 'bg-yellow-100 text-yellow-800'
                  }`}>
                    {product.status === 'active' ? 'Ativo' : product.status === 'suspended' ? 'Suspenso' : 'Rascunho'}
                  </span>
                  {product.quality_score !== undefined && (
                    <span className={`px-2 py-0.5 text-[10px] rounded-full font-black border ${
                      product.quality_score >= 80 ? 'bg-green-50 text-green-600 border-green-200' : 
                      product.quality_score >= 50 ? 'bg-yellow-50 text-yellow-600 border-yellow-200' : 
                      'bg-red-50 text-red-600 border-red-200'
                    }`}>
                      Score: {product.quality_score}%
                    </span>
                  )}
                </div>
                <h3 className="font-bold text-lg text-gray-900">{product.title}</h3>
                {product.subtitle && (
                  <p className="text-xs text-blue-600 font-medium uppercase tracking-wider">{product.subtitle}</p>
                )}
              </div>
              
              <div className="flex gap-1">
                {confirmDeleteId === product.id ? (
                  <div className="flex items-center gap-1 bg-red-50 p-1 rounded-lg border border-red-100 animate-in fade-in zoom-in-95 duration-200">
                    <span className="text-[10px] font-bold text-red-600 px-1">Excluir?</span>
                    <button
                      onClick={() => {
                        onDeleteProduct(product.id);
                        setConfirmDeleteId(null);
                      }}
                      className="p-1.5 bg-red-600 text-zinc-900 dark:text-white rounded hover:bg-red-700 transition-colors"
                      title="Confirmar Exclusão"
                    >
                      <Check size={14} />
                    </button>
                    <button
                      onClick={() => setConfirmDeleteId(null)}
                      className="p-1.5 bg-gray-200 text-gray-600 rounded hover:bg-gray-300 transition-colors"
                      title="Cancelar"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      onClick={() => void generateCover(product.id)}
                      disabled={coverBusyId === product.id}
                      className={`p-2 rounded transition-colors ${(product.image_urls?.length || product.image_url) ? 'text-gray-400 hover:text-orange-600 hover:bg-orange-50' : 'text-orange-600 bg-orange-50 hover:bg-orange-100'}`}
                      title={(product.image_urls?.length || product.image_url) ? 'Gerar uma nova capa com IA (sem texto) e pô-la como imagem principal' : 'Esta página não tem imagem: clique para gerar uma capa com IA (sem texto)'}
                    >
                      {coverBusyId === product.id ? <Loader2 size={18} className="animate-spin" /> : <ImagePlus size={18} />}
                    </button>
                    <button
                      onClick={() => onCopyLink(product.public_code)}
                      className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
                      title="Copiar Link Público"
                    >
                      <CheckSquare size={18} />
                    </button>
                    <button
                      onClick={() => onEditProduct(product)}
                      className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
                      title="Editar"
                    >
                      <Edit size={18} />
                    </button>
                    <button
                      onClick={() => setConfirmDeleteId(product.id)}
                      className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                      title="Excluir"
                    >
                      <Trash2 size={18} />
                    </button>
                  </>
                )}
              </div>
            </div>
            
            <p className="text-sm text-gray-600 line-clamp-2 mb-4">
              {product.description}
            </p>

            <div className="flex items-center gap-2">
               {product.image_urls && product.image_urls.length > 0 && (
                  <div className="flex -space-x-2">
                    {product.image_urls.slice(0, 3).map((url, i) => (
                      <img key={i} src={url} className="w-6 h-6 rounded-full border-2 border-white object-cover shadow-sm" alt="" />
                    ))}
                    {product.image_urls.length > 3 && (
                      <div className="w-6 h-6 rounded-full border-2 border-white bg-gray-100 flex items-center justify-center text-[10px] font-bold text-gray-500">
                        +{product.image_urls.length - 3}
                      </div>
                    )}
                  </div>
               )}
               <span className="text-[10px] text-gray-400">
                 Categoria: {product.category}
               </span>
            </div>
          </div>
        ))}
        {products.length === 0 && (
          <div className="col-span-full border-2 border-dashed border-gray-200 rounded-3xl flex flex-col items-center justify-center py-24 bg-gray-50/50 shadow-sm animate-in fade-in zoom-in-95 duration-500">
            <div className="w-24 h-24 bg-blue-100/50 rounded-full flex items-center justify-center text-blue-600 mb-6 shadow-sm border border-blue-100">
              <Rocket size={48} className="animate-bounce mt-2" />
            </div>
            <h3 className="text-2xl font-black text-gray-900 mb-3 tracking-tight">Sua vitrine está vazia</h3>
            <p className="text-gray-500 mb-8 max-w-md text-center leading-relaxed">
              Crie produtos ou serviços de marketing, defina preços e gere links públicos para converter mais clientes.
            </p>
            <button
              onClick={onNewProduct}
              className="bg-gray-900 text-zinc-900 dark:text-white px-8 py-4 rounded-2xl font-bold flex items-center gap-3 hover:bg-blue-600 hover:-translate-y-1 hover:shadow-xl hover:shadow-blue-200 transition-all active:scale-95"
            >
              <Plus size={20} />
              Criar Primeiro Produto
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
