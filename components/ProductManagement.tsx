import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Product } from '../types';
import Input from './common/Input';
import Button from './common/Button';
import SaveSuccessPopup from './common/SaveSuccessPopup';
import { TrashIcon, TagIcon, PencilIcon, PlusIcon, XMarkIcon, MagnifyingGlassIcon } from './Icons';

const ProductModal = ({
  product,
  onSave,
  onClose,
}: {
  product: Partial<Product> | null;
  onSave: (product: Omit<Product, 'id'> | Product) => void;
  onClose: () => void;
}) => {
  if (!product) return null;

  const isEditing = Boolean('id' in product && product.id);
  const [formData, setFormData] = useState({
    name: product.name || '',
    ncm: product.ncm || '19059090',
    cfop: product.cfop || '5102',
    gramsPerUnit:
      product.gramsPerUnit !== undefined ? String(product.gramsPerUnit) : '50',
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.ncm || !formData.cfop) return;
    const parsedGrams = Math.max(1, Number(formData.gramsPerUnit) || 50);
    onSave({
      ...product,
      name: formData.name,
      ncm: formData.ncm,
      cfop: formData.cfop,
      gramsPerUnit: parsedGrams,
    } as Product);
  };

  const gramsPreview = Number(formData.gramsPerUnit) || 0;

  return createPortal(
    <div
      className="fixed inset-0 bg-slate-900/40 z-50 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs animate-fade-in"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg max-h-[92dvh] flex flex-col bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-base font-display font-semibold text-slate-900">
              {isEditing ? 'Editar Produto' : 'Novo Produto'}
            </h3>
            <p className="text-xs text-slate-500">
              Informações do item, peso por unidade e dados fiscais
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Fechar"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 overflow-y-auto">
          <Input
            label="Nome do Produto"
            name="name"
            placeholder="Ex: Pão Francês"
            value={formData.name}
            onChange={handleChange}
            required
          />

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Peso da Unidade (gramas)
            </label>
            <div className="flex items-center bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 focus-within:border-orange-500 focus-within:ring-2 focus-within:ring-orange-500/15 transition-colors">
              <input
                type="number"
                name="gramsPerUnit"
                min={1}
                step="1"
                value={formData.gramsPerUnit}
                onChange={handleChange}
                placeholder="Ex: 50"
                required
                className="w-full bg-transparent text-sm font-mono tabular-nums text-slate-900 outline-none placeholder:text-slate-400"
              />
              <span className="text-xs font-mono text-slate-400 ml-2 select-none shrink-0">
                gramas
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Usado no cálculo por peso (Kg): 1 unidade ={' '}
              <span className="font-mono font-medium text-slate-700">
                {(gramsPreview / 1000).toLocaleString('pt-BR', {
                  minimumFractionDigits: 3,
                  maximumFractionDigits: 3,
                })}{' '}
                kg
              </span>
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Input
              label="NCM"
              name="ncm"
              value={formData.ncm}
              onChange={handleChange}
              placeholder="19059090"
              className="font-mono"
              required
            />
            <Input
              label="CFOP"
              name="cfop"
              value={formData.cfop}
              onChange={handleChange}
              placeholder="5102"
              className="font-mono"
              required
            />
          </div>

          <div className="pt-4 border-t border-slate-100 flex justify-end gap-3">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit">{isEditing ? 'Salvar Alterações' : 'Cadastrar Produto'}</Button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

interface ProductManagementProps {
  products: Product[];
  onAdd: (product: Omit<Product, 'id'>) => void;
  onUpdate: (product: Product) => void;
  onDelete: (productId: string) => void;
}

const ProductManagement: React.FC<ProductManagementProps> = ({
  products,
  onAdd,
  onUpdate,
  onDelete,
}) => {
  const [modalProduct, setModalProduct] = useState<Partial<Product> | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const showSuccess = (msg: string) => {
    setSuccessMessage(msg);
  };

  const handleSave = (productData: Omit<Product, 'id'> | Product) => {
    if ('id' in productData && productData.id) {
      onUpdate(productData as Product);
      showSuccess('Produto atualizado com sucesso.');
    } else {
      onAdd(productData as Omit<Product, 'id'>);
      showSuccess('Produto cadastrado com sucesso.');
    }
    setModalProduct(null);
  };

  const normalizeSearchText = (text: string) =>
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

  const normalizedQuery = normalizeSearchText(searchQuery.trim());

  const filteredProducts = products.filter((product) => {
    if (!normalizedQuery) return true;
    return (
      normalizeSearchText(product.name).includes(normalizedQuery) ||
      (product.ncm || '').includes(searchQuery.trim()) ||
      (product.cfop || '').includes(searchQuery.trim())
    );
  });

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="relative flex-1 sm:w-72">
            <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar produto ou NCM..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-8 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <XMarkIcon className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <Button onClick={() => setModalProduct({})}>
          <PlusIcon className="h-4 w-4" />
          Novo Produto
        </Button>
      </div>

      <SaveSuccessPopup
        message={successMessage}
        onClose={() => setSuccessMessage(null)}
      />

      {/* Data Table */}
      {products.length > 0 ? (
        filteredProducts.length > 0 ? (
          <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/70">
                    <th className="py-3 px-4 text-xs font-medium text-slate-500">Produto</th>
                    <th className="py-3 px-4 text-xs font-medium text-slate-500">Peso (g)</th>
                    <th className="py-3 px-4 text-xs font-medium text-slate-500">NCM</th>
                    <th className="py-3 px-4 text-xs font-medium text-slate-500">CFOP</th>
                    <th className="py-3 px-4 text-xs font-medium text-slate-500 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProducts.map((product) => (
                    <tr
                      key={product.id}
                      onClick={() => setModalProduct(product)}
                      className="hover:bg-slate-50/80 transition-colors cursor-pointer group"
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="h-8 w-8 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
                            <TagIcon className="h-4 w-4" />
                          </div>
                          <span className="text-sm font-medium text-slate-900">{product.name}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-slate-700">
                        {product.gramsPerUnit ? `${product.gramsPerUnit} g` : '50 g'}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-slate-600">{product.ncm}</td>
                      <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-slate-600">{product.cfop}</td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setModalProduct(product);
                            }}
                            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                            title="Editar produto"
                          >
                            <PencilIcon className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDelete(product.id);
                            }}
                            className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                            title="Excluir produto"
                          >
                            <TrashIcon className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="text-center py-14 bg-white rounded-xl border border-dashed border-slate-200">
            <MagnifyingGlassIcon className="mx-auto h-8 w-8 text-slate-300 mb-2" />
            <p className="text-sm font-medium text-slate-600">
              Nenhum produto encontrado para "{searchQuery}"
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="mt-2 text-xs font-medium text-orange-600 hover:text-orange-700 cursor-pointer"
            >
              Limpar busca
            </button>
          </div>
        )
      ) : (
        <div className="text-center py-16 bg-white rounded-xl border border-dashed border-slate-200">
          <TagIcon className="mx-auto h-9 w-9 text-slate-300 mb-3" />
          <h3 className="text-sm font-semibold text-slate-900">Nenhum produto cadastrado</h3>
          <p className="mt-1 text-xs text-slate-500">
            Adicione os itens da padaria para configurar preços por cliente e pedidos.
          </p>
          <div className="mt-4">
            <Button onClick={() => setModalProduct({})}>
              <PlusIcon className="h-4 w-4" />
              Cadastrar Primeiro Produto
            </Button>
          </div>
        </div>
      )}

      {modalProduct && (
        <ProductModal
          product={modalProduct}
          onSave={handleSave}
          onClose={() => setModalProduct(null)}
        />
      )}
    </div>
  );
};

export default ProductManagement;
