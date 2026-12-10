import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Ingredient, IngredientUnit, Product, Recipe, RecipeIngredient } from '../types';
import Button from './common/Button';
import SaveSuccessPopup from './common/SaveSuccessPopup';
import {
  areUnitsCompatible,
  calculateIngredientUsageCost,
  calculateRecipeCost,
  findCatalogIngredient,
  formatCurrencyBRL,
  formatSmartUnitCost,
  getCompatibleUnits,
  normalizeTextKey,
} from '../src/lib/ingredientCosting';
import {
  BookOpenIcon,
  MagnifyingGlassIcon,
  PencilIcon,
  PlusIcon,
  TrashIcon,
  XMarkIcon,
} from './Icons';

const formatIngredientQty = (qty: number, unit: IngredientUnit): string => {
  if (!Number.isFinite(qty)) return `0 ${unit}`;
  const rounded = Math.round(qty * 1000) / 1000;
  const formatted = rounded.toLocaleString('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  });
  return `${formatted} ${unit}`;
};

const parseDecimalInput = (raw: string): number => {
  const cleaned = raw.trim().replace(/\s+/g, '').replace(',', '.');
  if (!cleaned) return NaN;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : NaN;
};

interface IngredientFormRow {
  id: string;
  ingredientId: string;
  quantity: string;
  unit: IngredientUnit;
}

const createEmptyIngredientRow = (): IngredientFormRow => ({
  id: `ing-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  ingredientId: '',
  quantity: '',
  unit: 'kg',
});

const RecipeModal: React.FC<{
  recipe: Partial<Recipe>;
  products: Product[];
  existingRecipes: Recipe[];
  catalogIngredients: Ingredient[];
  onSave: (recipe: Omit<Recipe, 'id'> | Recipe) => void;
  onClose: () => void;
}> = ({ recipe, products, existingRecipes, catalogIngredients, onSave, onClose }) => {
  const isEditing = Boolean(recipe.id);

  const [productId, setProductId] = useState<string>(() => recipe.productId || '');
  const [yieldInput, setYieldInput] = useState<string>(() =>
    recipe.yieldQuantity ? String(recipe.yieldQuantity) : ''
  );
  const [ingredients, setIngredients] = useState<IngredientFormRow[]>(() => {
    if (recipe.ingredients && recipe.ingredients.length > 0) {
      return recipe.ingredients.map((ing) => {
        const matched = findCatalogIngredient(ing, catalogIngredients);
        const unit =
          matched && !areUnitsCompatible(ing.unit, matched.defaultUnit)
            ? matched.defaultUnit
            : ing.unit;
        return {
          id: ing.id,
          ingredientId: matched?.id || '',
          quantity: String(ing.quantity).replace('.', ','),
          unit,
        };
      });
    }
    return [createEmptyIngredientRow()];
  });
  const [notes, setNotes] = useState<string>(() => recipe.notes || '');
  const [modalError, setModalError] = useState<string | null>(null);

  const usedProductIds = new Set(
    existingRecipes
      .filter((r) => !isEditing || r.id !== recipe.id)
      .map((r) => r.productId)
  );
  const availableProducts = products.filter((p) => !usedProductIds.has(p.id));
  const noAvailableProductsForNew =
    !isEditing && products.length > 0 && availableProducts.length === 0;
  const noCatalogIngredients = catalogIngredients.length === 0;

  const handleAddIngredient = () => {
    setIngredients((prev) => [...prev, createEmptyIngredientRow()]);
  };

  const handleRemoveIngredient = (id: string) => {
    setIngredients((prev) => {
      if (prev.length <= 1) return [createEmptyIngredientRow()];
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleIngredientSelect = (rowId: string, selectedIngredientId: string) => {
    const selected = catalogIngredients.find((ci) => ci.id === selectedIngredientId);
    setIngredients((prev) =>
      prev.map((item) => {
        if (item.id !== rowId) return item;
        if (!selected) {
          return { ...item, ingredientId: '' };
        }
        const nextUnit = areUnitsCompatible(item.unit, selected.defaultUnit)
          ? item.unit
          : selected.defaultUnit;
        return {
          ...item,
          ingredientId: selected.id,
          unit: nextUnit,
        };
      })
    );
  };

  const handleIngredientChange = (
    id: string,
    field: 'quantity' | 'unit',
    value: string
  ) => {
    setIngredients((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  // Live cost calculation inside modal
  const liveYield = Math.floor(Number(yieldInput));
  const liveRowCosts = ingredients.map((row) => {
    const catalog = catalogIngredients.find((ci) => ci.id === row.ingredientId);
    const qty = parseDecimalInput(row.quantity);
    if (!catalog || !Number.isFinite(qty) || qty <= 0) return null;
    return calculateIngredientUsageCost(catalog, qty, row.unit);
  });
  const liveBatchCost = liveRowCosts.reduce<number>(
    (acc, val) => (val !== null && Number.isFinite(val) ? acc + val : acc),
    0
  );
  const liveUnitCost = liveYield > 0 ? liveBatchCost / liveYield : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const selectedProduct = availableProducts.find((p) => p.id === productId);
    if (!selectedProduct) {
      setModalError('Selecione um produto disponível para esta receita.');
      return;
    }

    const parsedYield = Math.floor(Number(yieldInput));
    if (!Number.isFinite(parsedYield) || parsedYield <= 0) {
      setModalError('Informe quantos pães/unidades são feitos com esta receita (mínimo 1).');
      return;
    }

    const validIngredients: RecipeIngredient[] = [];
    const seenIngredientIds = new Set<string>();

    for (const row of ingredients) {
      const parsedQty = parseDecimalInput(row.quantity);
      const isRowCompletelyEmpty = !row.ingredientId && !row.quantity.trim();
      if (isRowCompletelyEmpty) continue;

      const selectedCatalog = catalogIngredients.find((ci) => ci.id === row.ingredientId);
      if (!selectedCatalog) {
        setModalError('Selecione apenas ingredientes cadastrados na aba Ingredientes.');
        return;
      }

      if (seenIngredientIds.has(selectedCatalog.id)) {
        setModalError(`O ingrediente "${selectedCatalog.name}" foi adicionado mais de uma vez.`);
        return;
      }

      if (isNaN(parsedQty) || parsedQty <= 0) {
        setModalError(`Informe uma quantidade válida para "${selectedCatalog.name}".`);
        return;
      }

      if (!areUnitsCompatible(row.unit, selectedCatalog.defaultUnit)) {
        setModalError(
          `A medida "${row.unit}" não é compatível com "${selectedCatalog.name}" (${selectedCatalog.defaultUnit}).`
        );
        return;
      }

      seenIngredientIds.add(selectedCatalog.id);
      validIngredients.push({
        id: row.id,
        ingredientId: selectedCatalog.id,
        name: selectedCatalog.name,
        quantity: parsedQty,
        unit: row.unit,
      });
    }

    if (validIngredients.length === 0) {
      setModalError('Adicione pelo menos um ingrediente cadastrado com quantidade válida.');
      return;
    }

    const payload: Omit<Recipe, 'id'> = {
      productId: selectedProduct.id,
      productName: selectedProduct.name,
      yieldQuantity: parsedYield,
      ingredients: validIngredients,
      notes: notes.trim() || undefined,
      updatedAt: new Date().toISOString(),
    };

    if (isEditing && recipe.id) {
      onSave({ ...payload, id: recipe.id });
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
        className="w-full max-w-2xl max-h-[92dvh] flex flex-col bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-base font-display font-semibold text-slate-900">
              {isEditing ? 'Editar Receita' : 'Nova Receita'}
            </h3>
            <p className="text-xs text-slate-500">
              Selecione apenas ingredientes cadastrados com conversão inteligente de medidas e custo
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

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1">
            {products.length === 0 ? (
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-center">
                <p className="text-xs font-medium text-amber-800">
                  Cadastre pelo menos um produto na aba Produtos antes de criar uma receita.
                </p>
              </div>
            ) : noAvailableProductsForNew ? (
              <div className="p-5 bg-amber-50 border border-amber-200 rounded-xl text-center space-y-1">
                <p className="text-sm font-semibold text-amber-900">
                  Todos os produtos cadastrados já possuem receita
                </p>
                <p className="text-xs text-amber-800">
                  Para alterar uma receita existente, selecione-a diretamente na aba Receitas.
                </p>
              </div>
            ) : noCatalogIngredients ? (
              <div className="p-5 bg-amber-50 border border-amber-200 rounded-xl text-center space-y-1">
                <p className="text-sm font-semibold text-amber-900">
                  Nenhum ingrediente cadastrado
                </p>
                <p className="text-xs text-amber-800">
                  Cadastre seus insumos na aba Ingredientes primeiro para poder montar as receitas.
                </p>
              </div>
            ) : (
              <>
                {/* Product & Yield Row */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                  <div className="sm:col-span-7">
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      Produto
                    </label>
                    <select
                      value={productId}
                      onChange={(e) => setProductId(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 cursor-pointer"
                      required
                    >
                      <option value="">Selecione o produto...</option>
                      {availableProducts.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-5">
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      Rendimento (quantos pães faz)
                    </label>
                    <div className="flex items-center bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 focus-within:border-orange-500 focus-within:ring-2 focus-within:ring-orange-500/15 transition-colors">
                      <input
                        type="number"
                        min={1}
                        step="1"
                        value={yieldInput}
                        onChange={(e) => setYieldInput(e.target.value)}
                        placeholder="Ex: 160"
                        required
                        className="w-full bg-transparent text-sm font-mono tabular-nums font-semibold text-slate-900 outline-none placeholder:text-slate-400"
                      />
                      <span className="text-xs text-slate-400 ml-2 select-none shrink-0">
                        pães / un
                      </span>
                    </div>
                  </div>
                </div>

                {/* Ingredients Section */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-medium text-slate-600">
                      Ingredientes da Receita (somente cadastrados)
                    </label>
                  </div>

                  <div className="space-y-2">
                    {ingredients.map((row, idx) => {
                      const selectedCatalog = catalogIngredients.find(
                        (ci) => ci.id === row.ingredientId
                      );
                      const compatibleUnits = selectedCatalog
                        ? getCompatibleUnits(selectedCatalog.defaultUnit)
                        : (['kg', 'g', 'L', 'ml', 'un'] as IngredientUnit[]);
                      const rowCost = liveRowCosts[idx];

                      return (
                        <div
                          key={row.id}
                          className="flex flex-col sm:flex-row gap-2 sm:items-center bg-slate-50 p-2.5 rounded-xl border border-slate-200/70"
                        >
                          <select
                            value={row.ingredientId}
                            onChange={(e) => handleIngredientSelect(row.id, e.target.value)}
                            className="flex-1 bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 outline-none focus:border-orange-500 cursor-pointer"
                          >
                            <option value="">Selecione o ingrediente...</option>
                            {catalogIngredients.map((ci) => (
                              <option key={ci.id} value={ci.id}>
                                {ci.name} ({ci.defaultUnit})
                              </option>
                            ))}
                          </select>

                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={row.quantity}
                              onChange={(e) =>
                                handleIngredientChange(row.id, 'quantity', e.target.value)
                              }
                              placeholder="Qtd"
                              className="w-24 bg-white border border-slate-200 rounded-lg px-2.5 py-2 text-sm font-mono tabular-nums text-right text-slate-900 placeholder:text-slate-400 outline-none focus:border-orange-500"
                            />

                            <select
                              value={row.unit}
                              disabled={!selectedCatalog}
                              onChange={(e) =>
                                handleIngredientChange(
                                  row.id,
                                  'unit',
                                  e.target.value as IngredientUnit
                                )
                              }
                              className="w-16 bg-white border border-slate-200 rounded-lg px-2 py-2 text-sm font-mono text-slate-800 outline-none focus:border-orange-500 cursor-pointer disabled:bg-slate-100 disabled:text-slate-400"
                              title="Unidades compatíveis com a medida do ingrediente"
                            >
                              {compatibleUnits.map((u) => (
                                <option key={u} value={u}>
                                  {u}
                                </option>
                              ))}
                            </select>

                            <div className="w-20 text-right font-mono tabular-nums text-xs font-semibold text-slate-700 shrink-0">
                              {rowCost !== null ? formatCurrencyBRL(rowCost) : '—'}
                            </div>

                            <button
                              type="button"
                              onClick={() => handleRemoveIngredient(row.id)}
                              className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer shrink-0"
                              title="Remover ingrediente"
                            >
                              <TrashIcon className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={handleAddIngredient}
                    className="w-full py-2.5 border border-dashed border-slate-300 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-orange-600 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <PlusIcon className="h-4 w-4" />
                    Adicionar Ingrediente
                  </button>
                </div>

                {/* Live Cost Preview Strip */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] text-slate-500">Custo Total da Receita</p>
                    <p className="text-sm font-mono tabular-nums font-bold text-slate-900">
                      {formatCurrencyBRL(liveBatchCost)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-slate-500">Custo por Unidade / Pão</p>
                    <p className="text-sm font-mono tabular-nums font-bold text-orange-700">
                      {liveYield > 0 ? `${formatSmartUnitCost(liveUnitCost)} / un` : 'Informe o rendimento'}
                    </p>
                  </div>
                </div>

                {/* Notes */}
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Observações / Modo de Preparo (opcional)
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Ex: Descanso de 20 min, assar a 200°C com vapor por 15 min..."
                    className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 resize-none"
                  />
                </div>
              </>
            )}
          </div>

          <div className="px-5 sm:px-6 py-4 border-t border-slate-100 flex justify-end gap-3 shrink-0">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            {products.length > 0 && !noAvailableProductsForNew && !noCatalogIngredients && (
              <Button type="submit">{isEditing ? 'Salvar Alterações' : 'Cadastrar Receita'}</Button>
            )}
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

interface RecipeManagementProps {
  recipes: Recipe[];
  products: Product[];
  catalogIngredients?: Ingredient[];
  onAdd: (recipe: Omit<Recipe, 'id'>) => void;
  onUpdate: (recipe: Recipe) => void;
  onDelete: (recipeId: string) => void;
}

const RecipeManagement: React.FC<RecipeManagementProps> = ({
  recipes,
  products,
  catalogIngredients = [],
  onAdd,
  onUpdate,
  onDelete,
}) => {
  const [modalRecipe, setModalRecipe] = useState<Partial<Recipe> | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedRecipeId, setExpandedRecipeId] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const normalizedQuery = normalizeTextKey(searchQuery);

  const filteredRecipes = recipes.filter((recipe) => {
    if (!normalizedQuery) return true;
    const product = products.find((p) => p.id === recipe.productId);
    const displayName = product?.name || recipe.productName;
    return (
      normalizeTextKey(displayName).includes(normalizedQuery) ||
      recipe.ingredients.some((ing) => normalizeTextKey(ing.name).includes(normalizedQuery))
    );
  });

  const handleSave = (recipeData: Omit<Recipe, 'id'> | Recipe) => {
    if ('id' in recipeData && recipeData.id) {
      onUpdate(recipeData as Recipe);
      setSuccessMessage('Receita atualizada com sucesso.');
    } else {
      onAdd(recipeData as Omit<Recipe, 'id'>);
      setSuccessMessage('Receita cadastrada com sucesso.');
    }
    setModalRecipe(null);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="relative flex-1 sm:w-72">
            <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por produto ou ingrediente..."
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

        <Button onClick={() => setModalRecipe({})}>
          <PlusIcon className="h-4 w-4" />
          Nova Receita
        </Button>
      </div>

      <SaveSuccessPopup message={successMessage} onClose={() => setSuccessMessage(null)} />

      {/* Recipes List */}
      {recipes.length > 0 ? (
        filteredRecipes.length > 0 ? (
          <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden divide-y divide-slate-100">
            {filteredRecipes.map((recipe) => {
              const linkedProduct = products.find((p) => p.id === recipe.productId);
              const displayName = linkedProduct?.name || recipe.productName;
              const isExpanded = expandedRecipeId === recipe.id;
              const costInfo = calculateRecipeCost(recipe, catalogIngredients);

              return (
                <div key={recipe.id}>
                  <div
                    onClick={() => setExpandedRecipeId(isExpanded ? null : recipe.id)}
                    className={`px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer hover:bg-slate-50/80 transition-colors ${
                      isExpanded ? 'bg-slate-50/60' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                      <div className="h-9 w-9 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
                        <BookOpenIcon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                          <h3 className="text-sm font-semibold text-slate-900 truncate">
                            {displayName}
                          </h3>
                          <span className="text-xs font-mono tabular-nums font-semibold text-orange-700">
                            Rende {recipe.yieldQuantity.toLocaleString('pt-BR')} un
                          </span>
                          <span className="text-xs font-mono tabular-nums font-semibold text-slate-700">
                            Custo: {formatSmartUnitCost(costInfo.unitCost)} / un
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 truncate mt-0.5">
                          {costInfo.items
                            .map(
                              (ing) =>
                                `${ing.name} (${formatIngredientQty(ing.quantity, ing.unit)})`
                            )
                            .join(' · ')}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 ml-12 sm:ml-0 shrink-0">
                      <span className="text-xs font-mono tabular-nums text-slate-500 mr-2 hidden md:inline">
                        Receita: {formatCurrencyBRL(costInfo.totalBatchCost)}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setModalRecipe(recipe);
                        }}
                        className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                        title="Editar receita"
                      >
                        <PencilIcon className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDelete(recipe.id);
                        }}
                        className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                        title="Excluir receita"
                      >
                        <TrashIcon className="h-4 w-4" />
                      </button>
                      <svg
                        className={`w-4 h-4 text-slate-400 transition-transform duration-150 ml-1 ${
                          isExpanded ? 'rotate-180' : ''
                        }`}
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M19 9l-7 7-7-7"
                        />
                      </svg>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="px-5 py-4 bg-slate-50/50 border-t border-slate-100 space-y-3">
                      <div className="bg-white rounded-lg border border-slate-200/80 overflow-hidden">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-slate-100 bg-slate-50/70">
                              <th className="py-2.5 px-4 text-xs font-medium text-slate-500">
                                Ingrediente
                              </th>
                              <th className="py-2.5 px-4 text-xs font-medium text-slate-500 text-right">
                                Quantidade
                              </th>
                              <th className="py-2.5 px-4 text-xs font-medium text-slate-500 text-right">
                                Custo
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {costInfo.items.map((ing) => (
                              <tr key={ing.id}>
                                <td className="py-2.5 px-4 text-sm font-medium text-slate-800">
                                  {ing.name}
                                </td>
                                <td className="py-2.5 px-4 text-sm font-mono tabular-nums text-slate-700 text-right">
                                  {formatIngredientQty(ing.quantity, ing.unit)}
                                </td>
                                <td className="py-2.5 px-4 text-sm font-mono tabular-nums font-semibold text-slate-900 text-right">
                                  {ing.cost !== null ? formatCurrencyBRL(ing.cost) : '—'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr className="border-t border-slate-200 bg-slate-50/80">
                              <td className="py-2.5 px-4 text-xs font-semibold text-slate-700">
                                Total da Receita ({recipe.yieldQuantity.toLocaleString('pt-BR')} un)
                              </td>
                              <td className="py-2.5 px-4 text-xs font-mono tabular-nums font-semibold text-orange-700 text-right">
                                {formatSmartUnitCost(costInfo.unitCost)} / un
                              </td>
                              <td className="py-2.5 px-4 text-sm font-mono tabular-nums font-bold text-slate-900 text-right">
                                {formatCurrencyBRL(costInfo.totalBatchCost)}
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>

                      {recipe.notes && (
                        <div className="text-xs text-slate-600 bg-white border border-slate-200/80 rounded-lg px-4 py-3">
                          <span className="font-semibold text-slate-700">Observações: </span>
                          {recipe.notes}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-14 bg-white rounded-xl border border-dashed border-slate-200">
            <MagnifyingGlassIcon className="mx-auto h-8 w-8 text-slate-300 mb-2" />
            <p className="text-sm font-medium text-slate-600">
              Nenhuma receita encontrada para &quot;{searchQuery}&quot;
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
          <BookOpenIcon className="mx-auto h-9 w-9 text-slate-300 mb-3" />
          <h3 className="text-sm font-semibold text-slate-900">Nenhuma receita cadastrada</h3>
          <p className="mt-1 text-xs text-slate-500">
            Cadastre os ingredientes de cada produto e informe quantos pães rendem por receita.
          </p>
          <div className="mt-4">
            <Button onClick={() => setModalRecipe({})}>
              <PlusIcon className="h-4 w-4" />
              Cadastrar Primeira Receita
            </Button>
          </div>
        </div>
      )}

      {modalRecipe && (
        <RecipeModal
          recipe={modalRecipe}
          products={products}
          existingRecipes={recipes}
          catalogIngredients={catalogIngredients}
          onSave={handleSave}
          onClose={() => setModalRecipe(null)}
        />
      )}
    </div>
  );
};

export default RecipeManagement;
