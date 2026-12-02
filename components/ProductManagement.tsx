import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Product } from '../types';
import Card from './common/Card';
import Button from './common/Button';
import Input from './common/Input';
import {
  PlusIcon,
  PencilIcon,
  TrashIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
  TagIcon,
} from './Icons';

interface ProductManagementProps {
  products: Product[];
  onAddProduct: (product: Omit<Product, 'id'>) => void;
  onUpdateProduct: (product: Product) => void;
  onDeleteProduct: (id: string) => void;
}

const ProductManagement: React.FC<ProductManagementProps> = ({
  products,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  const [name, setName] = useState('');
  const [gramsPerUnit, setGramsPerUnit] = useState('50');
  const [ncm, setNcm] = useState('19059090');
  const [cfop, setCfop] = useState('5102');

  const openAddModal = () => {
    setEditingProduct(null);
    setName('');
    setGramsPerUnit('50');
    setNcm('19059090');
    setCfop('5102');
    setIsModalOpen(true);
  };

  const openEditModal = (product: Product) => {
    setEditingProduct(product);
    setName(product.name);
    setGramsPerUnit(String(product.gramsPerUnit ?? 50));
    setNcm(product.ncm || '19059090');
    setCfop(product.cfop || '5102');
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) return;

    const parsedGrams = Math.max(1, Number(gramsPerUnit) || 50);
    const payload = {
      name: trimmedName,
      gramsPerUnit: parsedGrams,
      ncm: ncm.replace(/\D/g, '') || '19059090',
      cfop: cfop.replace(/\D/g, '') || '5102',
    };

    if (editingProduct) {
      onUpdateProduct({ ...editingProduct, ...payload });
    } else {
      onAddProduct(payload);
    }

    setIsModalOpen(false);
  };

  const filteredProducts = products.filter((p) =>
    p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (p.ncm || '').includes(searchTerm) ||
    (p.cfop || '').includes(searchTerm)
  );

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Catálogo de Produtos</h2>
          <p className="text-sm text-slate-500">
            Cadastre itens, gramatura unitária para conversão em KG e códigos fiscais (NCM/CFOP).
          </p>
        </div>
        <Button onClick={openAddModal}>
          <PlusIcon className="h-4 w-4" />
          Novo Produto
        </Button>
      </div>

      <Card className="p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="relative w-full sm:max-w-xs">
            <MagnifyingGlassIcon className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Buscar por nome ou NCM..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:bg-white focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15"
            />
          </div>
          <p className="text-xs text-slate-500 font-medium">
            {filteredProducts.length}{' '}
            {filteredProducts.length === 1 ? 'produto cadastrado' : 'produtos cadastrados'}
          </p>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                <th className="py-3 px-4">Produto</th>
                <th className="py-3 px-4 text-right">Peso (g)</th>
                <th className="py-3 px-4">NCM</th>
                <th className="py-3 px-4">CFOP</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredProducts.length > 0 ? (
                filteredProducts.map((product) => (
                  <tr
                    key={product.id}
                    className="hover:bg-slate-50/70 transition-colors"
                  >
                    <td className="py-3 px-4 font-medium text-slate-900">
                      <div className="flex items-center gap-2.5">
                        <TagIcon className="h-4 w-4 text-orange-500 shrink-0" />
                        <span>{product.name}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {product.gramsPerUnit ?? 50} g
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                      {product.ncm || '19059090'}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                      {product.cfop || '5102'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(product)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-orange-600 hover:bg-orange-50 transition-colors cursor-pointer"
                          title="Editar produto"
                        >
                          <PencilIcon className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteProduct(product.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                          title="Excluir produto"
                        >
                          <TrashIcon className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm text-slate-400">
                    Nenhum produto encontrado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {isModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4"
            onClick={() => setIsModalOpen(false)}
          >
            <div
              className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900">
                  {editingProduct ? 'Editar Produto' : 'Novo Produto'}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <XMarkIcon className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-6 space-y-4">
                <Input
                  label="Nome do Produto"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Pão Francês"
                  required
                />

                <Input
                  label="Peso da Unidade (gramas)"
                  type="number"
                  min={1}
                  step={1}
                  value={gramsPerUnit}
                  onChange={(e) => setGramsPerUnit(e.target.value)}
                  required
                />
                <p className="text-xs text-slate-500 -mt-2">
                  Usado para calcular o peso em KG nos pedidos, fechamento mensal e NF-e.
                </p>

                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="NCM"
                    value={ncm}
                    onChange={(e) => setNcm(e.target.value)}
                    placeholder="19059090"
                    maxLength={8}
                    required
                  />
                  <Input
                    label="CFOP"
                    value={cfop}
                    onChange={(e) => setCfop(e.target.value)}
                    placeholder="5102"
                    maxLength={4}
                    required
                  />
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setIsModalOpen(false)}
                  >
                    Cancelar
                  </Button>
                  <Button type="submit">
                    {editingProduct ? 'Salvar Alterações' : 'Cadastrar Produto'}
                  </Button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default ProductManagement;
