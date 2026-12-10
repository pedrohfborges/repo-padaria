import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Ingredient, IngredientPriceEntry, IngredientUnit } from '../types';
import Button from './common/Button';
import Input from './common/Input';
import SaveSuccessPopup from './common/SaveSuccessPopup';
import {
  formatCurrencyBRL,
  getCompatibleUnits,
  getLocalDateToday,
  getPricePerDisplayUnit,
  normalizeTextKey,
} from '../src/lib/ingredientCosting';
import {
  BeakerIcon,
  MagnifyingGlassIcon,
  PencilIcon,
  PlusIcon,
  TrashIcon,
  XMarkIcon,
} from './Icons';

const INGREDIENT_UNITS: { value: IngredientUnit; label: string; shortLabel: string }[] = [
  { value: 'kg', label: 'Quilograma (kg)', shortLabel: 'kg' },
  { value: 'g', label: 'Grama (g)', shortLabel: 'g' },
  { value: 'L', label: 'Litro (L)', shortLabel: 'L' },
  { value: 'ml', label: 'Mililitro (ml)', shortLabel: 'ml' },
  { value: 'un', label: 'Unidade (un)', shortLabel: 'un' },
];

const parseDecimalInput = (raw: string): number => {
  const cleaned = raw.trim().replace(/\s+/g, '').replace(',', '.');
  if (!cleaned) return NaN;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : NaN;
};

const formatQtyBr = (qty: number): string =>
  (Math.round(qty * 1000) / 1000).toLocaleString('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  });

const IngredientModal: React.FC<{
  ingredient: Partial<Ingredient>;
  existingIngredients: Ingredient[];
  onSave: (ingredient: Omit<Ingredient, 'id'> | Ingredient) => void;
  onClose: () => void;
}> = ({ ingredient, existingIngredients, onSave, onClose }) => {
  const isEditing = Boolean(ingredient.id);
  const [name, setName] = useState(ingredient.name || '');
  const [purchaseQtyInput, setPurchaseQtyInput] = useState(() =>
    ingredient.purchaseQuantity !== undefined
      ? String(ingredient.purchaseQuantity).replace('.', ',')
      : '1'
  );
  const [defaultUnit, setDefaultUnit] = useState<IngredientUnit>(ingredient.defaultUnit || 'kg');
  const [priceInput, setPriceInput] = useState(() =>
    ingredient.currentPrice !== undefined && ingredient.currentPrice > 0
      ? ingredient.currentPrice.toFixed(2).replace('.', ',')
      : ''
  );
  const [notes, setNotes] = useState(ingredient.notes || '');
  const [modalError, setModalError] = useState<string | null>(null);

  const parsedQty = parseDecimalInput(purchaseQtyInput);
  const parsedPrice = priceInput.trim() === '' ? 0 : parseDecimalInput(priceInput);
  const preview =
    Number.isFinite(parsedQty) && parsedQty > 0 && Number.isFinite(parsedPrice) && parsedPrice > 0
      ? getPricePerDisplayUnit(parsedPrice, parsedQty, defaultUnit)
      : null;

  const compatibleUnits = getCompatibleUnits(defaultUnit);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setModalError('Informe o nome do ingrediente.');
      return;
    }

    const duplicate = existingIngredients.some(
      (item) =>
        normalizeTextKey(item.name) === normalizeTextKey(trimmed) &&
        (!isEditing || item.id !== ingredient.id)
    );
    if (duplicate) {
      setModalError('Já existe um ingrediente cadastrado com este nome.');
      return;
    }

    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setModalError('Informe uma quantidade válida para a embalagem/medida de compra.');
      return;
    }

    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setModalError('Informe um preço válido (ou deixe 0 caso ainda não tenha o valor).');
      return;
    }

    const existingHistory = Array.isArray(ingredient.priceHistory)
      ? [...ingredient.priceHistory]
      : [];

    const priceChanged =
      !isEditing ||
      ingredient.currentPrice !== parsedPrice ||
      ingredient.purchaseQuantity !== parsedQty ||
      ingredient.defaultUnit !== defaultUnit;

    let nextHistory = existingHistory;
    if (parsedPrice > 0 && (existingHistory.length === 0 || priceChanged)) {
      const today = getLocalDateToday();
      const newEntry: IngredientPriceEntry = {
        id: `ph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date: today,
        price: parsedPrice,
        purchaseQuantity: parsedQty,
        unit: defaultUnit,
        notes: isEditing ? 'Atualização de preço' : 'Cadastro inicial',
      };
      nextHistory = [...existingHistory, newEntry].sort((a, b) => a.date.localeCompare(b.date));
    }

    const payload: Omit<Ingredient, 'id'> = {
      name: trimmed,
      defaultUnit,
      purchaseQuantity: parsedQty,
      currentPrice: parsedPrice,
      priceHistory: nextHistory,
      notes: notes.trim() || undefined,
    };

    if (isEditing && ingredient.id) {
      onSave({ ...payload, id: ingredient.id });
    } else {
      onSave(payload);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 bg-slate-900/50 z-[100] flex items-center justify-center p-3 sm:p-4 backdrop-blur-[2px] animate-fade-in no-print"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <SaveSuccessPopup
        variant="error"
        title="Verifique os dados"
        message={modalError}
        onClose={() => setModalError(null)}
      />

      <div
        className="w-full max-w-lg max-h-[92dvh] flex flex-col bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-base font-display font-semibold text-slate-900">
              {isEditing ? 'Editar Ingrediente' : 'Novo Ingrediente'}
            </h3>
            <p className="text-xs text-slate-500">
              Informe a medida de compra e o preço pago para cálculo automático de custo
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
            label="Nome do Ingrediente"
            name="name"
            placeholder="Ex: Farinha de Trigo"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Qtd. Embalagem
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={purchaseQtyInput}
                onChange={(e) => setPurchaseQtyInput(e.target.value)}
                placeholder="Ex: 25"
                required
                className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-lg text-sm font-mono tabular-nums text-slate-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Unidade</label>
              <select
                value={defaultUnit}
                onChange={(e) => setDefaultUnit(e.target.value as IngredientUnit)}
                className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 cursor-pointer"
              >
                {INGREDIENT_UNITS.map((u) => (
                  <option key={u.value} value={u.value}>
                    {u.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Preço Pago (R$)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={priceInput}
                onChange={(e) => setPriceInput(e.target.value)}
                placeholder="Ex: 95,00"
                className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-lg text-sm font-mono tabular-nums text-slate-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15"
              />
            </div>
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-xl space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">Custo calculado na base:</span>
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                {preview
                  ? `${formatCurrencyBRL(preview.unitPrice)} / ${preview.displayUnit}`
                  : 'Informe o preço pago'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              Nas receitas, este ingrediente aceitará automaticamente:{' '}
              <span className="font-mono font-semibold text-slate-700">
                {compatibleUnits.join(' ou ')}
              </span>
              {compatibleUnits.length > 1 ? ' (com conversão automática de medida).' : '.'}
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Observações / Fornecedor (opcional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Saco 25kg - Moinho X..."
              className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 resize-none"
            />
          </div>

          <div className="pt-4 border-t border-slate-100 flex justify-end gap-3">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit">
              {isEditing ? 'Salvar Alterações' : 'Cadastrar Ingrediente'}
            </Button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

interface IngredientManagementProps {
  ingredients: Ingredient[];
  onAdd: (ingredient: Omit<Ingredient, 'id'>) => void;
  onUpdate: (ingredient: Ingredient) => void;
  onDelete: (ingredientId: string) => void;
}

const IngredientManagement: React.FC<IngredientManagementProps> = ({
  ingredients,
  onAdd,
  onUpdate,
  onDelete,
}) => {
  const [modalIngredient, setModalIngredient] = useState<Partial<Ingredient> | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const normalizedQuery = normalizeTextKey(searchQuery);
  const filteredIngredients = ingredients.filter((item) => {
    if (!normalizedQuery) return true;
    return (
      normalizeTextKey(item.name).includes(normalizedQuery) ||
      normalizeTextKey(item.notes || '').includes(normalizedQuery)
    );
  });

  const handleSave = (data: Omit<Ingredient, 'id'> | Ingredient) => {
    if ('id' in data && data.id) {
      onUpdate(data as Ingredient);
      setSuccessMessage('Ingrediente atualizado com sucesso.');
    } else {
      onAdd(data as Omit<Ingredient, 'id'>);
      setSuccessMessage('Ingrediente cadastrado com sucesso.');
    }
    setModalIngredient(null);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
        <div className="relative flex-1 sm:max-w-xs">
          <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar ingrediente..."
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

        <Button onClick={() => setModalIngredient({})}>
          <PlusIcon className="h-4 w-4" />
          Novo Ingrediente
        </Button>
      </div>

      <SaveSuccessPopup message={successMessage} onClose={() => setSuccessMessage(null)} />

      {/* Ingredients Table */}
      {ingredients.length > 0 ? (
        filteredIngredients.length > 0 ? (
          <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/70">
                    <th className="py-3 px-4 text-xs font-medium text-slate-500">Ingrediente</th>
                    <th className="py-3 px-4 text-xs font-medium text-slate-500">Medida Compra</th>
                    <th className="py-3 px-4 text-xs font-medium text-slate-500 text-right">
                      Preço Pago
                    </th>
                    <th className="py-3 px-4 text-xs font-medium text-slate-500 text-right">
                      Custo Base
                    </th>
                    <th className="py-3 px-4 text-xs font-medium text-slate-500 text-right">
                      Ações
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredIngredients.map((item) => {
                    const { unitPrice, displayUnit } = getPricePerDisplayUnit(
                      item.currentPrice,
                      item.purchaseQuantity,
                      item.defaultUnit
                    );
                    return (
                      <tr
                        key={item.id}
                        onClick={() => setModalIngredient(item)}
                        className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                      >
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="h-8 w-8 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
                              <BeakerIcon className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900 truncate">
                                {item.name}
                              </div>
                              {item.notes && (
                                <div className="text-xs text-slate-400 truncate max-w-[220px]">
                                  {item.notes}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {formatQtyBr(item.purchaseQuantity)} {item.defaultUnit}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-slate-700 text-right whitespace-nowrap">
                          {item.currentPrice > 0 ? formatCurrencyBRL(item.currentPrice) : '—'}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-mono tabular-nums font-semibold text-slate-900 text-right whitespace-nowrap">
                          {unitPrice > 0
                            ? `${formatCurrencyBRL(unitPrice)} / ${displayUnit}`
                            : 'Sem preço'}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setModalIngredient(item);
                              }}
                              className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                              title="Editar ingrediente"
                            >
                              <PencilIcon className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDelete(item.id);
                              }}
                              className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                              title="Excluir ingrediente"
                            >
                              <TrashIcon className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="text-center py-14 bg-white rounded-xl border border-dashed border-slate-200">
            <MagnifyingGlassIcon className="mx-auto h-8 w-8 text-slate-300 mb-2" />
            <p className="text-sm font-medium text-slate-600">
              Nenhum ingrediente encontrado para &quot;{searchQuery}&quot;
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
          <BeakerIcon className="mx-auto h-9 w-9 text-slate-300 mb-3" />
          <h3 className="text-sm font-semibold text-slate-900">Nenhum ingrediente cadastrado</h3>
          <p className="mt-1 text-xs text-slate-500">
            Cadastre os ingredientes com medida de compra e preço pago para calcular custos das receitas.
          </p>
          <div className="mt-4">
            <Button onClick={() => setModalIngredient({})}>
              <PlusIcon className="h-4 w-4" />
              Cadastrar Primeiro Ingrediente
            </Button>
          </div>
        </div>
      )}

      {modalIngredient && (
        <IngredientModal
          ingredient={modalIngredient}
          existingIngredients={ingredients}
          onSave={handleSave}
          onClose={() => setModalIngredient(null)}
        />
      )}
    </div>
  );
};

export default IngredientManagement;
